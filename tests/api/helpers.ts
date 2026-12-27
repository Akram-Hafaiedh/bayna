// tests/api/helpers.ts
// Small tools shared by the API tests.
import { randomUUID } from "node:crypto"
import { prisma } from "@/lib/prisma"
import { testEmail } from "@/prisma/seed/seeders/users"

export { prisma }

/** The demo account with this local part, for example asUser("admin") is admin@team.bayna.test. */
export const demo = testEmail

/** Sign in as this email (the user must exist). The next calls to auth() see them. */
export async function signInAs(email: string) {
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true, publicUserId: true, email: true, name: true, role: true } })
    if (!user) throw new Error(`No user ${email} in the test database. Did the seed run?`)
    globalThis.__testSession = { user }
    return user
}

export function signOut() {
    globalThis.__testSession = null
}

type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>

/**
 * Call a route handler the way Next.js does and return the status and the JSON body.
 *   const res = await call(POST, { body: { reason: "spam" }, params: { id } })
 */
export async function call(
    handler: (req: Request, ctx: never) => Promise<Response>,
    opts: { method?: string; url?: string; body?: unknown; params?: Record<string, string>; headers?: Record<string, string>; ip?: string } = {}
) {
    const headers: Record<string, string> = { "content-type": "application/json", ...opts.headers }
    if (opts.ip) headers["x-forwarded-for"] = opts.ip
    const req = new Request(opts.url ?? "http://localhost/api/test", {
        method: opts.method ?? "POST",
        headers,
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    })
    const res = await (handler as Handler)(req, { params: Promise.resolve(opts.params ?? {}) })
    const json = await res.json().catch(() => null)
    return { status: res.status, json: json as Record<string, unknown> | null }
}

export const TEST_MAIL_DOMAIN = "api-test.invalid"

/** A new address that cannot belong to a real person, so tests never collide and are easy to clean up. */
export const freshEmail = (label = "t") => `${label}-${randomUUID().slice(0, 8)}@${TEST_MAIL_DOMAIN}`

/** A new "client address", so a rate limit counted per address never leaks from one test to the next. */
export const freshIp = () => `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}`

/** A plain active account with one open login session, to act on. */
export async function createTarget(label = "target") {
    const user = await prisma.user.create({
        data: { email: freshEmail(label), name: "Test Target", password: "x", role: "CLIENT" },
        select: { id: true, publicUserId: true, email: true },
    })
    await prisma.loginSession.create({ data: { userId: user.id } })
    return user
}

/** A platform role made for a test (name starts with "api-test-"), removed by cleanUp. */
export async function createPlatformRole(name: string, permissions: string[]) {
    return prisma.accessRole.create({
        data: { name: `api-test-${name}-${randomUUID().slice(0, 6)}`, scope: "PLATFORM", permissions },
        select: { id: true, publicRoleId: true, name: true },
    })
}

/** A new staff member with the platform role of this name (for example "Admin", "Support agent"). */
export async function createStaff(roleName: string, label = "staff") {
    const role = await prisma.accessRole.findFirstOrThrow({ where: { scope: "PLATFORM", name: roleName }, select: { id: true } })
    return createStaffWithRole(role.id, label)
}

export async function createStaffWithRole(roleId: string, label = "staff") {
    const user = await prisma.user.create({
        data: { email: freshEmail(label), name: `Test ${label}`, password: "x", role: "ADMIN" },
        select: { id: true, publicUserId: true, email: true },
    })
    const assignment = await prisma.accessAssignment.create({
        data: { userId: user.id, roleId, scope: "PLATFORM", status: "ACTIVE" },
        select: { id: true, publicAssignmentId: true },
    })
    // `assignmentId` is the database id; routes take `publicAssignmentId`
    return { ...user, assignmentId: assignment.id, publicAssignmentId: assignment.publicAssignmentId }
}

/** The public id of a platform role by name: what requests name a role by. */
export async function platformRoleId(name: string) {
    return (await prisma.accessRole.findFirstOrThrow({ where: { scope: "PLATFORM", name }, select: { publicRoleId: true } })).publicRoleId
}

/** A product as one shop sells it: the company's product with that shop's offer over it. The only shop, when none is named. */
export async function sold(where: { id: string } | { publicProductId: string }, shopId?: string) {
    const row = await prisma.shopListing.findFirstOrThrow({ where: { product: where, ...(shopId ? { shopId } : {}) }, include: { product: { include: { taxes: true } }, packs: { include: { pack: true } } } })
    const { product, ...offer } = row
    return { ...product, ...offer, id: product.id, listingId: row.id }
}

/** A product made straight in the database, sold by one shop. */
export async function sellIn(shopId: string, shared: Record<string, unknown> = {}, offer: Record<string, unknown> = {}) {
    const { companyId } = await prisma.shop.findUniqueOrThrow({ where: { id: shopId }, select: { companyId: true } })
    const p = await prisma.product.create({
        data: { companyId, name: `api-test-${randomUUID().slice(0, 8)}`, unit: "PIECE", images: [], ...shared, listings: { create: { shopId, price: "10.000", priceTtc: "10.000", stock: 5, status: "ACTIVE", ...offer } } } as never,
        select: { id: true, publicProductId: true, name: true, companyId: true, listings: { select: { id: true, publicListingId: true } } },
    })
    return { ...p, listingId: p.listings[0].id, publicListingId: p.listings[0].publicListingId }
}

/**
 * Delete test products for good. Their stock history is append-only (a database trigger refuses to delete
 * it), so the guard is lifted for this one transaction, the way the account-erasure job does.
 */
export async function purgeTestProducts(where: Record<string, unknown> = { name: { startsWith: "api-test-" } }) {
    await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.audit_maintenance', 'on', true)`
        await tx.product.deleteMany({ where })
    })
}

/** Delete test warehouses (and the history in them) for good, with the same guard lifted. */
export async function purgeTestWarehouses(where: Record<string, unknown>) {
    await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.audit_maintenance', 'on', true)`
        await tx.stockMovement.deleteMany({ where: { warehouse: where } as never })
        await tx.warehouse.deleteMany({ where })
    })
}

/** Delete everything the tests created (all addresses ending in @api-test.invalid). */
export async function cleanUp() {
    await prisma.accessInvite.deleteMany({ where: { email: { endsWith: `@${TEST_MAIL_DOMAIN}` } } })
    await prisma.contactMessage.deleteMany({ where: { email: { endsWith: `@${TEST_MAIL_DOMAIN}` } } })
    await prisma.passwordResetToken.deleteMany({ where: { email: { endsWith: `@${TEST_MAIL_DOMAIN}` } } })
    await prisma.user.deleteMany({ where: { email: { endsWith: `@${TEST_MAIL_DOMAIN}` } } })
    await prisma.accessRole.deleteMany({ where: { scope: "PLATFORM", name: { startsWith: "api-test-" } } })
}

/** Quantities are decimals in the database; `expect(row).toMatchObject(...)` compares plain numbers. */
export const plainQty = <T extends object>(row: T) =>
    Object.fromEntries(Object.entries(row).map(([k, v]) => [k, ["stock", "quantity", "balanceAfter", "minOrderQty"].includes(k) && v !== null ? Number(v) : v]))

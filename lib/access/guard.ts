// lib/access/guard.ts
// One place that answers "may this person do this?" for API routes. Replaces isAdmin(),
// getVerifiedShop() and the inline `session.user.role !== ADMIN` checks.
//
//   const guard = await requirePlatform("catalog.item.create", req)
//   if (!guard.ok) return bad(guard.error, guard.status)
//   await withAudit(guard.actor, (tx) => tx.catalogItem.create({ ... }))
//
//   const guard = await requireShop("product.listing.edit", req)
//   if (!guard.ok) return bad(guard.error, guard.status)
//   guard.shop.id            // the shop the request is about
//   guard.can("product.price.edit")   // field-level checks inside the route
//
// 401 = not signed in (or login revoked). 403 = signed in but not allowed, or account not active.
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { impersonationActor, requestMeta, type AuditActor, type RequestMeta } from "@/lib/audit/actor"
import { READ_ONLY_MESSAGE, type ViewAs } from "@/lib/admin/impersonation"
import type { CompanyPermission, PlatformPermission, ShopPermission } from "./catalogue"
import { effective, has, roleNames } from "./evaluate"
import { loadAccess, type Access } from "./load"
import { pickActiveShop } from "./active-shop"
import { SHOP_HEADER } from "@/lib/shops/shop-paths"
import { reachableCompanyIds, reachableShopIds } from "./reach"
import { readActiveShopHint } from "./active-cookie"
import { pickActiveCompany } from "./active-company"
import { readActiveCompanyHint } from "./active-company-cookie"

export type GuardFail = { ok: false; error: string; status: 401 | 403 | 404 }

export type PlatformGuard = {
    ok: true
    userId: string
    access: Access
    actor: AuditActor
    can: (key: PlatformPermission) => boolean
}

export type ShopGuard = {
    ok: true
    userId: string
    access: Access
    shop: { id: string; companyId: string }
    actor: AuditActor
    can: (key: ShopPermission) => boolean
    /** The same key, but only from a role on the whole company: needed to change what all its shops share */
    canCompany: (key: ShopPermission) => boolean
}

export type CompanyGuard = {
    ok: true
    userId: string
    access: Access
    company: { id: string }
    actor: AuditActor
    can: (key: CompanyPermission | ShopPermission) => boolean
}

const fail = (error: string, status: GuardFail["status"]): GuardFail => ({ ok: false, error, status })

const STATUS_MESSAGE: Record<string, string> = {
    SUSPENDED: "Your account is suspended",
    BANNED: "Your account has been closed",
    PENDING_DELETION: "Your account is scheduled for deletion",
}

async function authenticate(req?: Request): Promise<{ ok: true; access: Access; meta: RequestMeta; view: ViewAs | null } | GuardFail> {
    const session = await auth()
    if (!session?.user?.id) return fail("Unauthorized", 401)

    const access = await loadAccess(session.user.id)
    if (!access) return fail("Unauthorized", 401)
    if (access.status !== "ACTIVE") return fail(STATUS_MESSAGE[access.status] ?? "Forbidden", 403)

    // "View as": the access above is the viewed person's. While the session is read-only nothing may change.
    const view = session.impersonation ?? null
    if (view && view.mode !== "WRITE" && req && !["GET", "HEAD", "OPTIONS"].includes(req.method.toUpperCase())) {
        return fail(READ_ONLY_MESSAGE, 403)
    }
    return { ok: true, access, meta: req ? requestMeta(req) : {}, view }
}

function actorFor(access: Access, meta: RequestMeta, roleLabel: string, view: ViewAs | null = null): AuditActor {
    if (view) return impersonationActor(access.userId, view, meta)
    return {
        actorId: access.userId,
        actorName: access.name || access.email,
        actorRole: roleLabel || null,
        source: "WEB",
        ...meta,
    }
}

/** Platform staff action (admin, support, moderation, catalogue, finance). */
export async function requirePlatform(key: PlatformPermission, req?: Request): Promise<PlatformGuard | GuardFail> {
    const a = await authenticate(req)
    if (!a.ok) return a

    const now = new Date()
    const eff = effective(a.access.assignments, {}, now)
    if (!has(eff, key)) return fail("Forbidden", 403)

    return {
        ok: true,
        userId: a.access.userId,
        access: a.access,
        actor: actorFor(a.access, a.meta, roleNames(a.access.assignments, {}, now).join(", "), a.view),
        can: (k) => has(eff, k),
    }
}

/**
 * Action inside a shop. The shop is the one the page names: the browser sends its public id in the
 * x-shop header (see lib/shops/shop-fetch.ts), so two tabs on two shops never mix. Without the header the
 * one they last switched to (a cookie that is checked every time, never trusted), else the first by
 * id. A caller may force a shop with `opts.shopId`. Whichever way, it has to be a shop they work in.
 */
export async function requireShop(
    key: ShopPermission,
    req?: Request,
    opts: { shopId?: string } = {}
): Promise<ShopGuard | GuardFail> {
    const a = await authenticate(req)
    if (!a.ok) return a

    const now = new Date()
    // Own shops plus every shop of the companies the person is a company-level member of
    const shopIds = reachableShopIds(a.access.assignments, a.access.companyShops, now)

    let shopId = opts.shopId
    if (shopId) {
        if (!shopIds.includes(shopId)) return fail("Forbidden", 403)
    } else if (shopIds.length === 0) {
        // An applicant still waiting for approval has no assignment yet; keep the clearer message.
        const pending = await prisma.shop.findFirst({
            where: { applicantId: a.access.userId, status: { in: ["DRAFT", "PENDING"] }, deletedAt: null },
            select: { id: true },
        })
        if (pending) return fail("Your shop is not approved yet", 403)
        return fail("Forbidden", 403)
    } else {
        const asked = req?.headers.get(SHOP_HEADER)?.trim()
        if (asked) {
            const named = await prisma.shop.findUnique({ where: { publicShopId: asked }, select: { id: true } })
            if (!named || !shopIds.includes(named.id)) return fail("Forbidden", 403)
            shopId = named.id
        } else {
            shopId = pickActiveShop(shopIds, await readActiveShopHint()) ?? shopIds[0]
        }
    }

    const shop = await prisma.shop.findUnique({
        where: { id: shopId },
        select: { id: true, status: true, deletedAt: true, companyId: true },
    })
    if (!shop || shop.deletedAt) return fail("Shop not found", 404)
    if (shop.status === "PENDING" || shop.status === "DRAFT") return fail("Your shop is not approved yet", 403)
    if (shop.status !== "ACTIVE") return fail("This shop is closed or suspended", 403)

    // companyId lets a company-level role (owner, accountant) count inside this shop
    const ctx = { shopId: shop.id, companyId: shop.companyId }
    const eff = effective(a.access.assignments, ctx, now)
    if (!has(eff, key)) return fail("Forbidden", 403)

    const ofCompany = effective(a.access.assignments, { companyId: shop.companyId }, now)
    const label = roleNames(a.access.assignments, ctx, now).map((r) => `shop:${r}`).join(", ")
    return {
        ok: true,
        userId: a.access.userId,
        access: a.access,
        shop: { id: shop.id, companyId: shop.companyId },
        actor: actorFor(a.access, a.meta, label, a.view),
        can: (k) => has(eff, k),
        canCompany: (k) => has(ofCompany, k),
    }
}

/**
 * Action on a company (legal and billing details, company-level team). The company is the one
 * chosen in the Company area; without a choice, the one the active shop belongs to; else the first
 * they belong to. Needs a company-level assignment: being a shop manager does not open the company.
 */
export async function requireCompany(
    key: CompanyPermission | ShopPermission,
    req?: Request,
    opts: { companyId?: string } = {}
): Promise<CompanyGuard | GuardFail> {
    const a = await authenticate(req)
    if (!a.ok) return a

    const now = new Date()
    const reachable = reachableCompanyIds(a.access.assignments, now)

    // A caller may name the company (the team routes act on the company of a member or invite);
    // it still has to be one the person belongs to at company level.
    if (opts.companyId && !reachable.includes(opts.companyId)) return fail("Forbidden", 403)

    let companyId: string | null = opts.companyId ?? null
    if (!companyId) {
        // The company chosen in the Company area (a cookie, checked), else the company of the
        // shop they are working in, else the first one they belong to.
        const hint = await readActiveCompanyHint()
        let ofActiveShop: string | null = null
        if (!(hint && reachable.includes(hint))) {
            const shopIds = reachableShopIds(a.access.assignments, a.access.companyShops, now)
            const activeShop = pickActiveShop(shopIds, await readActiveShopHint())
            if (activeShop) {
                const shop = await prisma.shop.findUnique({ where: { id: activeShop }, select: { companyId: true } })
                ofActiveShop = shop?.companyId ?? null
            }
        }
        companyId = pickActiveCompany(reachable, hint, ofActiveShop)
    }
    if (!companyId) return fail("Forbidden", 403)

    const company = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true, deletedAt: true } })
    if (!company || company.deletedAt) return fail("Company not found", 404)

    const ctx = { companyId: company.id }
    const eff = effective(a.access.assignments, ctx, now)
    if (!has(eff, key)) return fail("Forbidden", 403)

    const label = roleNames(a.access.assignments, ctx, now).map((r) => `company:${r}`).join(", ")
    return {
        ok: true,
        userId: a.access.userId,
        access: a.access,
        company: { id: company.id },
        actor: actorFor(a.access, a.meta, label, a.view),
        can: (k) => has(eff, k),
    }
}

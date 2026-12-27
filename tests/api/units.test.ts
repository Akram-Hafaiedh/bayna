// tests/api/units.test.ts
// Units, contents and packs: decimal orders, packs drawing on the same stock, and the platform team's units.
// Run: npm run test:api
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vitest"
import { randomUUID } from "node:crypto"
import { DELETE as removeFromCart, GET as readCart, POST as addToCart } from "@/app/api/cart/route"
import { POST as checkout } from "@/app/api/orders/route"
import { PATCH as buyerMove } from "@/app/api/orders/[publicOrderId]/route"
import { PATCH as shopMove } from "@/app/api/shop/orders/[publicOrderShopId]/route"
import { POST as createProduct } from "@/app/api/shop/products/route"
import { PATCH as editProduct } from "@/app/api/shop/products/[publicProductId]/route"
import { GET as listUnits, POST as addUnit } from "@/app/api/admin/units/route"
import { PATCH as editUnit } from "@/app/api/admin/units/[code]/route"
import { SHOP_NAMES } from "@/prisma/seed/seeders/users"
import { SHOP_HEADER } from "@/lib/shops/shop-paths"
import { call, cleanUp, createStaff, demo, prisma, purgeTestProducts, signInAs, signOut } from "./helpers"

const OWNER = "carthage@demo.bayna.test"
let shop: { id: string; publicShopId: string }
const headers = () => ({ [SHOP_HEADER]: shop.publicShopId })
const buyer = () => prisma.user.findUniqueOrThrow({ where: { email: demo("client") }, select: { id: true } })

beforeAll(async () => {
    shop = await prisma.shop.findFirstOrThrow({ where: { name: SHOP_NAMES.tunis }, select: { id: true, publicShopId: true } })
})
afterEach(async () => {
    signOut()
    await prisma.estimate.deleteMany({ where: { buyerId: (await buyer()).id } })
})
afterAll(async () => {
    const { id } = await buyer()
    await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.audit_maintenance', 'on', true)`
        await tx.order.deleteMany({ where: { buyerId: id } })
    })
    await purgeTestProducts()
    await prisma.unit.deleteMany({ where: { code: { startsWith: "API_TEST" } } })
    await cleanUp()
})

async function make(body: Record<string, unknown>) {
    await signInAs(OWNER)
    return call(createProduct, { headers: headers(), body: { name: `api-test-${randomUUID().slice(0, 8)}`, price: 10, stock: 100, unit: "BAG", ...body } })
}
async function product(body: Record<string, unknown>) {
    const made = await make(body)
    expect(made.status).toBe(201)
    return prisma.product.findUniqueOrThrow({
        where: { publicProductId: (made.json!.product as { id: string }).id },
        select: { id: true, publicProductId: true, packs: { select: { publicPackId: true, price: true, priceTtc: true, size: true } } },
    })
}
const add = (productId: string, quantity: number, packId?: string) => call(addToCart, { body: { productId, quantity, packId } })
const stockOf = async (id: string) => Number((await prisma.product.findUniqueOrThrow({ where: { id }, select: { stock: true } })).stock)
async function send() {
    const placed = await call(checkout, { body: { buyerName: "Test Buyer", buyerPhone: "22123456" } })
    expect(placed.status).toBeLessThan(300)
    return prisma.order.findFirstOrThrow({
        where: { buyer: { email: demo("client") } },
        orderBy: { orderNumber: "desc" },
        select: { publicOrderId: true, subtotalHt: true, shops: { select: { publicOrderShopId: true, items: true } } },
    })
}
async function accept(slice: string) {
    await signInAs(OWNER)
    return call(shopMove, { method: "PATCH", headers: headers(), params: { publicOrderShopId: slice }, body: { action: "accept" } })
}

describe("decimal quantities", () => {
    test("2.5 tons are ordered, priced and taken from stock exactly", async () => {
        const p = await product({ unit: "TON", price: 48.5, stock: 10.25 })
        await signInAs(demo("client"))
        expect((await add(p.publicProductId, 2.5)).status).toBe(200)
        const o = await send()
        expect(Number(o.shops[0].items[0].quantity)).toBe(2.5)
        expect(Number(o.subtotalHt)).toBe(121.25)
        expect((await accept(o.shops[0].publicOrderShopId)).status).toBe(200)
        expect(await stockOf(p.id)).toBe(7.75)
    })

    test("half a bag is refused, and so is a fourth decimal of a ton", async () => {
        const bag = await product({})
        const ton = await product({ unit: "TON" })
        await signInAs(demo("client"))
        expect((await add(bag.publicProductId, 1.5)).status).toBe(400)
        expect((await add(ton.publicProductId, 1.0005)).status).toBe(400)
        expect((await make({ stock: 2.5 })).status).toBe(400)
    })
})

describe("packs", () => {
    const pallet = { name: "Pallet", size: 40, price: 380 }

    test("a pack has its own price and takes its size from the stock, and cancelling gives it back", async () => {
        const p = await product({ packs: [pallet] })
        await signInAs(demo("client"))
        expect((await add(p.publicProductId, 2, p.packs[0].publicPackId)).status).toBe(200)
        const o = await send()
        const [item] = o.shops[0].items
        expect([item.packName, Number(item.packSize), Number(item.quantity), Number(item.lineSubtotalHt)]).toEqual(["Pallet", 40, 2, 760])
        expect((await accept(o.shops[0].publicOrderShopId)).status).toBe(200)
        expect(await stockOf(p.id)).toBe(20)
        await signInAs(demo("client"))
        expect((await call(buyerMove, { method: "PATCH", params: { publicOrderId: o.publicOrderId }, body: { action: "cancel" } })).status).toBe(200)
        expect(await stockOf(p.id)).toBe(100)
    })

    test("single units and packs of one product share the stock", async () => {
        const p = await product({ packs: [pallet] })
        await signInAs(demo("client"))
        expect((await add(p.publicProductId, 2, p.packs[0].publicPackId)).status).toBe(200)
        expect((await add(p.publicProductId, 21)).status).toBe(409)
        const cart = await add(p.publicProductId, 20)
        expect(cart.status).toBe(200)
        const lines = cart.json!.lines as { pack: unknown; stock: number }[]
        expect(lines.map((l) => [l.pack !== null, l.stock]).sort()).toEqual([[false, 20], [true, 2]])
        // Removing one line leaves the other
        await call(removeFromCart, { method: "DELETE", body: { productId: p.publicProductId, packId: p.packs[0].publicPackId } })
        expect(((await call(readCart, {})).json!.lines as { pack: unknown }[]).map((l) => l.pack)).toEqual([null])
    })

    test("a pack is counted whole, belongs to its product, and two cannot hold the same", async () => {
        const p = await product({ packs: [pallet] })
        const other = await product({})
        await signInAs(demo("client"))
        expect((await add(p.publicProductId, 0.5, p.packs[0].publicPackId)).status).toBe(400)
        expect((await add(other.publicProductId, 1, p.packs[0].publicPackId)).status).toBe(404)
        expect((await make({ packs: [pallet, { ...pallet, name: "Big" }] })).status).toBe(400)
    })

    test("an order keeps the pack it was made with", async () => {
        const p = await product({ packs: [pallet] })
        await signInAs(demo("client"))
        await add(p.publicProductId, 1, p.packs[0].publicPackId)
        const o = await send()
        await signInAs(OWNER)
        const edited = await call(editProduct, { method: "PATCH", headers: headers(), params: { publicProductId: p.publicProductId }, body: { packs: [] } })
        expect(edited.status).toBe(200)
        expect((await accept(o.shops[0].publicOrderShopId)).status).toBe(200)
        expect(await stockOf(p.id)).toBe(60)
    })
})

describe("what a package holds", () => {
    test("one catalogue item can be listed once per content", async () => {
        const item = await prisma.catalogItem.findFirstOrThrow({
            where: { unit: "BAG", isActive: true, products: { none: { shopId: shop.id } } },
            select: { id: true },
        }).catch(async () => {
            const category = await prisma.category.findFirstOrThrow({ select: { id: true } }).catch(() => prisma.category.create({ data: { name: "api-test", slug: "api-test" }, select: { id: true } }))
            return prisma.catalogItem.create({ data: { name: "api-test-cement", slug: `api-test-${randomUUID().slice(0, 8)}`, unit: "BAG", categoryId: category.id }, select: { id: true } })
        })
        const listed = (contentQty: number) => make({ catalogItemId: item.id, unit: undefined, contentQty, contentUnit: "KILOGRAM" })
        expect((await listed(25)).status).toBe(201)
        expect((await listed(50)).status).toBe(201)
        expect((await listed(50)).status).toBe(409)
    })

    test("only a package has a content", async () => {
        expect((await make({ unit: "TON", contentQty: 50, contentUnit: "KILOGRAM" })).status).toBe(400)
    })
})

describe("the platform team's units", () => {
    const form = { name: "API test drum", labelEn: "drum", labelFr: "fût", labelAr: "برميل", kind: "COUNT", factor: "1", decimals: "0" }

    test("staff add a unit, a second one with the same name is refused", async () => {
        await signInAs((await createStaff("Admin")).email)
        expect((await call(addUnit, { body: form })).json).toEqual({ code: "API_TEST_DRUM" })
        expect((await call(addUnit, { body: form })).status).toBe(409)
        const units = (await call(listUnits, {})).json!.units as { code: string; inUse: boolean }[]
        expect(units.find((u) => u.code === "API_TEST_DRUM")?.inUse).toBe(false)
    })

    test("a unit in use keeps its meaning but can be renamed and switched off", async () => {
        await product({ unit: "KILOGRAM" })
        await signInAs((await createStaff("Admin")).email)
        const edit = (body: Record<string, unknown>) => call(editUnit, { method: "PATCH", params: { code: "KILOGRAM" }, body })
        expect((await edit({ factor: 2 })).status).toBe(400)
        expect((await edit({ isActive: false })).status).toBe(200)
        expect((await make({ unit: "KILOGRAM" })).status).toBe(400)
        await signInAs((await createStaff("Admin")).email)
        expect((await edit({ isActive: true })).status).toBe(200)
    })

    test("a shop owner cannot see or change them", async () => {
        await signInAs(OWNER)
        expect((await call(listUnits, {})).status).toBe(403)
        expect((await call(addUnit, { body: form })).status).toBe(403)
    })
})

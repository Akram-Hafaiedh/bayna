// tests/api/orders.test.ts
// Orders: checkout, the shop's answer and its stock, cancelling, late requests, and two people acting at once.
// Run: npm run test:api
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vitest"
import { randomUUID } from "node:crypto"
import { POST as addToCart } from "@/app/api/cart/route"
import { POST as checkout } from "@/app/api/orders/route"
import { PATCH as buyerMove } from "@/app/api/orders/[publicOrderId]/route"
import { PATCH as shopMove } from "@/app/api/shop/orders/[publicOrderShopId]/route"
import { POST as createProduct } from "@/app/api/shop/products/route"
import { receiveStock } from "@/lib/inventory/stock-actions"
import { applyOrderMove } from "@/lib/orders/order-actions"
import { expireLateRequests } from "@/lib/orders/expire-orders"
import { stillWaiting } from "@/lib/orders/order-status"
import { SHOP_NAMES } from "@/prisma/seed/seeders/users"
import { SHOP_HEADER } from "@/lib/shops/shop-paths"
import { call, cleanUp, demo, prisma, purgeTestProducts, sold, purgeTestWarehouses, signInAs, signOut } from "./helpers"

const OWNER = "carthage@demo.bayna.test" // owns both shops
type TestShop = { id: string; publicShopId: string }
let tunis: TestShop
let marsa: TestShop
const at = (shop: TestShop) => ({ [SHOP_HEADER]: shop.publicShopId })

beforeAll(async () => {
    const find = (name: string) => prisma.shop.findFirstOrThrow({ where: { name }, select: { id: true, publicShopId: true } })
    tunis = await find(SHOP_NAMES.tunis)
    marsa = await find(SHOP_NAMES.marsa)
})
afterEach(() => signOut())
afterAll(async () => {
    const buyer = await prisma.user.findUniqueOrThrow({ where: { email: demo("client") }, select: { id: true } })
    await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.audit_maintenance', 'on', true)`
        await tx.order.deleteMany({ where: { buyerId: buyer.id } })
    })
    await purgeTestProducts()
    await purgeTestWarehouses({ name: { startsWith: "api-test-" } })
    await cleanUp()
})

async function product(shop: TestShop, stock = 100) {
    await signInAs(OWNER)
    const made = await call(createProduct, { headers: at(shop), body: { name: `api-test-${randomUUID().slice(0, 8)}`, price: 5, stock } })
    expect(made.status).toBe(201)
    return sold({ publicProductId: (made.json!.product as { id: string }).id })
}

/** The demo buyer orders `quantity` of each product; returns the parts in the order of the products' shops. */
async function order(products: { publicListingId: string }[], quantity = 10) {
    await signInAs(demo("client"))
    for (const p of products) expect((await call(addToCart, { body: { listingId: p.publicListingId, quantity } })).status).toBe(200)
    const placed = await call(checkout, { body: { buyerName: "Test Buyer", buyerPhone: "22123456" } })
    expect(placed.status).toBeLessThan(300)
    return prisma.order.findFirstOrThrow({
        where: { buyer: { email: demo("client") } },
        orderBy: { orderNumber: "desc" },
        select: { id: true, publicOrderId: true, shops: { select: { id: true, publicOrderShopId: true, shopId: true } } },
    })
}

const act = (shop: TestShop, slice: string, action: string) => call(shopMove, { method: "PATCH", headers: at(shop), params: { publicOrderShopId: slice }, body: { action } })
const cancel = (id: string, slice?: string) => call(buyerMove, { method: "PATCH", params: { publicOrderId: id }, body: { action: "cancel", slice } })
const stockOf = async (id: string) => Number((await sold({ id })).stock)
const sliceOf = (id: string) => prisma.orderShop.findUniqueOrThrow({ where: { id }, select: { status: true, history: { orderBy: { createdAt: "asc" }, select: { toStatus: true, actor: true } } } })
const statusOf = async (id: string) => (await prisma.order.findUniqueOrThrow({ where: { id }, select: { status: true } })).status
const makeLate = (id: string) => prisma.orderShop.update({ where: { id }, data: { expiresAt: new Date(Date.now() - 60_000) } })

describe("one order", () => {
    test("asking takes no stock, accepting does, cancelling gives it back", async () => {
        const p = await product(tunis)
        const o = await order([p])
        expect(await stockOf(p.id)).toBe(100)
        await signInAs(OWNER)
        expect((await act(tunis, o.shops[0].publicOrderShopId, "accept")).status).toBe(200)
        expect(await stockOf(p.id)).toBe(90)
        expect(await statusOf(o.id)).toBe("CONFIRMED")
        await signInAs(demo("client"))
        expect((await cancel(o.publicOrderId)).status).toBe(200)
        expect(await stockOf(p.id)).toBe(100)
        expect(await statusOf(o.id)).toBe("CANCELLED")
    })

    test("another shop, a viewer and a move out of turn are refused", async () => {
        const o = await order([await product(tunis)])
        const slice = o.shops[0].publicOrderShopId
        await signInAs(OWNER)
        expect((await act(marsa, slice, "accept")).status).toBe(404)
        expect((await act(tunis, slice, "complete")).status).toBe(409)
        await signInAs(demo("viewer"))
        expect((await act(tunis, slice, "accept")).status).toBe(403)
        expect((await sliceOf(o.shops[0].id)).status).toBe("REQUESTED")
    })

    test("accepting more than there is changes nothing", async () => {
        const p = await product(tunis, 10)
        const o = await order([p])
        await prisma.$transaction((tx) => tx.stockLevel.updateMany({ where: { productId: p.id }, data: { quantity: 4 } }))
        await signInAs(OWNER)
        expect((await act(tunis, o.shops[0].publicOrderShopId, "accept")).status).toBe(409)
        expect((await sliceOf(o.shops[0].id)).status).toBe("REQUESTED")
    })
})

describe("late requests", () => {
    test("a late request no longer counts as waiting, and opening the orders saves it", async () => {
        const o = await order([await product(tunis)])
        const mine = { id: o.shops[0].id }
        expect(await prisma.orderShop.count({ where: { ...mine, ...stillWaiting() } })).toBe(1)
        await makeLate(o.shops[0].id)
        expect(await prisma.orderShop.count({ where: { ...mine, ...stillWaiting() } })).toBe(0)
        expect(await expireLateRequests({ shopId: tunis.id })).toBeGreaterThan(0)
        expect((await sliceOf(o.shops[0].id)).status).toBe("EXPIRED")
        expect(await expireLateRequests({ shopId: tunis.id })).toBe(0)
    })

    test("a request nobody answered in time is saved as expired", async () => {
        const p = await product(tunis)
        const o = await order([p])
        await makeLate(o.shops[0].id)
        await signInAs(OWNER)
        expect((await act(tunis, o.shops[0].publicOrderShopId, "accept")).status).toBe(409)
        const slice = await sliceOf(o.shops[0].id)
        expect(slice.status).toBe("EXPIRED")
        expect(slice.history.at(-1)).toEqual({ toStatus: "EXPIRED", actor: "SYSTEM" })
        expect(await statusOf(o.id)).toBe("EXPIRED")
        expect(await stockOf(p.id)).toBe(100)
    })
})

describe("two people at once", () => {
    test("the shop accepts while the buyer cancels: stock matches the result", async () => {
        for (let round = 0; round < 3; round++) {
            const p = await product(tunis)
            const o = await order([p])
            // Whose session each call sees does not matter here: the owner is not the buyer, so each move is made directly
            const move = (action: "accept" | "cancel", actor: "SHOP" | "BUYER") => prisma.$transaction((tx) => applyOrderMove(tx, { orderShopId: o.shops[0].id, action, actor }))
            await Promise.allSettled([move("accept", "SHOP"), move("cancel", "BUYER")])
            // Cancelled first: never accepted. Accepted first: cancelled after, and the stock came back.
            expect((await sliceOf(o.shops[0].id)).status).toBe("CANCELLED")
            expect(await stockOf(p.id)).toBe(100)
        }
    })

    test("two employees accept: stock leaves once", async () => {
        for (let round = 0; round < 3; round++) {
            const p = await product(tunis)
            const o = await order([p])
            await signInAs(OWNER)
            const slice = o.shops[0].publicOrderShopId
            const results = await Promise.all([act(tunis, slice, "accept"), act(tunis, slice, "accept")])
            expect(results.map((r) => r.status).sort()).toEqual([200, 409])
            expect(await stockOf(p.id)).toBe(90)
            expect((await sliceOf(o.shops[0].id)).history.map((h) => h.toStatus)).toEqual(["REQUESTED", "ACCEPTED"])
        }
    })

    test("both shops of an order answer: the order's own status is right", async () => {
        for (let round = 0; round < 3; round++) {
            const o = await order([await product(tunis), await product(marsa)])
            await signInAs(OWNER)
            const results = await Promise.all(o.shops.map((s) => act(s.shopId === tunis.id ? tunis : marsa, s.publicOrderShopId, "accept")))
            expect(results.map((r) => r.status)).toEqual([200, 200])
            expect(await statusOf(o.id)).toBe("CONFIRMED")
        }
    })

    test("two orders with the same products do not block each other", async () => {
        for (let round = 0; round < 3; round++) {
            const [a, b] = [await product(tunis), await product(tunis)]
            const first = await order([a, b])
            const second = await order([b, a])
            await signInAs(OWNER)
            const results = await Promise.all([first, second].map((o) => act(tunis, o.shops[0].publicOrderShopId, "accept")))
            expect(results.map((r) => r.status)).toEqual([200, 200])
            expect([await stockOf(a.id), await stockOf(b.id)]).toEqual([80, 80])
        }
    })

    test("deliveries into two warehouses both count in the product's total", async () => {
        const { companyId } = await prisma.shop.findUniqueOrThrow({ where: { id: tunis.id }, select: { companyId: true } })
        for (let round = 0; round < 3; round++) {
            const p = await product(tunis, 0)
            const places = await Promise.all([1, 2].map(() => prisma.warehouse.create({ data: { company: { connect: { id: companyId } }, name: `api-test-${randomUUID().slice(0, 8)}`, city: "Tunis", shops: { create: { shopId: tunis.id } } }, select: { id: true } })))
            await Promise.all(places.map((w) => prisma.$transaction((tx) => receiveStock(tx, { shopId: tunis.id, productId: p.id, warehouseId: w.id, quantity: 5 }))))
            expect(await stockOf(p.id)).toBe(10)
        }
    })
})

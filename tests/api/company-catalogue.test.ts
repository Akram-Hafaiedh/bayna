// tests/api/company-catalogue.test.ts
// One company, two shops: a product is entered once and each shop sells it at its own price, shared details and taxes
// need a company role, and two shops can sell from one warehouse when the company links them.
// Run: npm run test:api
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vitest"
import { randomUUID } from "node:crypto"
import { GET as listCompanyProducts } from "@/app/api/shop/products/company/route"
import { POST as createProduct } from "@/app/api/shop/products/route"
import { DELETE as deleteProduct, PATCH as updateProduct } from "@/app/api/shop/products/[publicProductId]/route"
import { POST as cloneProduct } from "@/app/api/shop/products/[publicProductId]/clone/route"
import { POST as createTax } from "@/app/api/shop/taxes/route"
import { POST as createWarehouse } from "@/app/api/shop/warehouses/route"
import { PATCH as updateWarehouse } from "@/app/api/shop/warehouses/[publicWarehouseId]/route"
import { POST as moveStock } from "@/app/api/shop/stock/route"
import { POST as addToCart } from "@/app/api/cart/route"
import { POST as checkout } from "@/app/api/orders/route"
import { PATCH as shopMove } from "@/app/api/shop/orders/[publicOrderShopId]/route"
import { SHOP_NAMES } from "@/prisma/seed/seeders/users"
import { SHOP_HEADER } from "@/lib/shops/shop-paths"
import { call, cleanUp, demo, prisma, purgeTestProducts, purgeTestWarehouses, sellIn, signInAs, signOut, sold } from "./helpers"

const OWNER = "carthage@demo.bayna.test"
type TestShop = { id: string; publicShopId: string }
let tunis: TestShop
let marsa: TestShop
let sfax: TestShop
const at = (shop: TestShop) => ({ [SHOP_HEADER]: shop.publicShopId })
const uniq = () => `api-test-${randomUUID().slice(0, 8)}`

beforeAll(async () => {
    const find = (name: string) => prisma.shop.findFirstOrThrow({ where: { name }, select: { id: true, publicShopId: true } })
    ;[tunis, marsa, sfax] = await Promise.all([find(SHOP_NAMES.tunis), find(SHOP_NAMES.marsa), find(SHOP_NAMES.sfax)])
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
    await prisma.taxRate.deleteMany({ where: { name: { startsWith: "api-test-" } } })
    await prisma.catalogItem.deleteMany({ where: { slug: { startsWith: "api-test-" } } })
    await prisma.category.deleteMany({ where: { slug: { startsWith: "api-test-" } } })
    await cleanUp()
})

async function make(shop: TestShop, body: Record<string, unknown> = {}) {
    await signInAs(OWNER)
    const res = await call(createProduct, { headers: at(shop), body: { name: uniq(), price: 10, ...body } })
    expect(res.status).toBe(201)
    return (res.json!.product as { id: string }).id
}
const sell = (shop: TestShop, productId: string, body: Record<string, unknown> = {}) => call(createProduct, { headers: at(shop), body: { productId, price: 12, ...body } })
const edit = (shop: TestShop, publicProductId: string, body: Record<string, unknown>) => call(updateProduct, { method: "PATCH", headers: at(shop), params: { publicProductId }, body })
const inShop = (shop: TestShop, publicProductId: string) => sold({ publicProductId }, shop.id)

describe("one product, two shops", () => {
    test("a shop manager adds a product the company has, at the shop's own price", async () => {
        const id = await make(tunis)
        await signInAs(demo("manager-marsa"))
        const { name } = await inShop(tunis, id)
        const list = await call(listCompanyProducts, { method: "GET", headers: at(marsa), url: `http://localhost/x?q=${name}` })
        expect(list.json).toMatchObject({ total: 1, items: [{ id, shops: [{ name: SHOP_NAMES.tunis }] }] })

        expect((await sell(marsa, id)).status).toBe(201)
        expect(await prisma.product.count({ where: { name } })).toBe(1)
        expect([Number((await inShop(tunis, id)).price), Number((await inShop(marsa, id)).price)]).toEqual([10, 12])

        // A price and a status stay in their shop
        expect((await edit(marsa, id, { price: 13, status: "HIDDEN" })).status).toBe(200)
        expect(await inShop(tunis, id)).toMatchObject({ status: "ACTIVE" })
        expect(Number((await inShop(tunis, id)).price)).toBe(10)
        // Each shop has its own price history
        expect(await prisma.priceHistory.count({ where: { listing: { shopId: marsa.id, product: { publicProductId: id } } } })).toBe(2)
        expect(await prisma.priceHistory.count({ where: { listing: { shopId: tunis.id, product: { publicProductId: id } } } })).toBe(1)

        expect((await sell(marsa, id)).status).toBe(409)
        const none = await call(listCompanyProducts, { method: "GET", headers: at(marsa), url: `http://localhost/x?q=${name}` })
        expect(none.json).toMatchObject({ total: 0 })
    })

    test("taking it out of one shop leaves the other", async () => {
        const id = await make(tunis)
        expect((await sell(marsa, id)).status).toBe(201)
        expect((await call(deleteProduct, { method: "DELETE", headers: at(marsa), params: { publicProductId: id } })).status).toBe(200)
        expect((await inShop(marsa, id)).deletedAt).not.toBeNull()
        expect((await inShop(tunis, id)).deletedAt).toBeNull()
        // It waits in that shop's Trash
        expect((await sell(marsa, id)).json).toMatchObject({ inTrash: true, productId: id })
    })

    test("a product of another company is a 404", async () => {
        const theirs = await sellIn(sfax.id)
        await signInAs(OWNER)
        expect((await sell(tunis, theirs.publicProductId)).status).toBe(404)
        expect((await sell(tunis, theirs.id)).status).toBe(404)
    })

    test("a catalogue item the company already has is pointed to, not entered twice, even at the same moment", async () => {
        const tag = uniq()
        const category = await prisma.category.create({ data: { name: tag, slug: tag } })
        const item = await prisma.catalogItem.create({ data: { name: tag, slug: tag, categoryId: category.id } })
        await signInAs(OWNER)
        const both = await Promise.all([tunis, marsa].map((s) => call(createProduct, { headers: at(s), body: { catalogItemId: item.id, price: 10 } })))
        expect(both.map((r) => r.status).sort()).toEqual([201, 409])
        const product = await prisma.product.findFirstOrThrow({ where: { catalogItemId: item.id }, select: { publicProductId: true, listings: { select: { shopId: true } } } })
        const other = product.listings[0].shopId === tunis.id ? marsa : tunis
        const again = await call(createProduct, { headers: at(other), body: { catalogItemId: item.id, price: 10 } })
        expect(again.status).toBe(409)
        expect(again.json).toMatchObject({ companyProductId: product.publicProductId })
        expect(await prisma.product.count({ where: { catalogItemId: item.id } })).toBe(1)
    })
})

describe("what needs a company role", () => {
    test("a shop manager cannot create, copy or change the shared details, but can set the offer", async () => {
        const id = await make(tunis, { brand: "Acme", costPrice: 6 })
        await signInAs(demo("manager-tunis"))
        expect((await call(createProduct, { headers: at(tunis), body: { name: uniq(), price: 5 } })).status).toBe(403)
        expect((await call(cloneProduct, { headers: at(tunis), params: { publicProductId: id } })).status).toBe(403)
        for (const body of [{ name: "Mine" }, { brand: "Other" }, { costPrice: 7 }, { taxExempt: true }, { contentQty: 5, contentUnit: "KILOGRAM" }]) {
            expect((await edit(tunis, id, body)).status, JSON.stringify(body)).toBe(403)
        }
        // A form that sends the shared details back unchanged still saves
        expect((await edit(tunis, id, { brand: "Acme", price: 11, minOrderQty: 2 })).status).toBe(200)
        expect(await inShop(tunis, id)).toMatchObject({ brand: "Acme" })
        expect(Number((await inShop(tunis, id)).price)).toBe(11)
    })

    test("a change of the shared details shows in both shops", async () => {
        const id = await make(tunis)
        await sell(marsa, id)
        const name = uniq()
        expect((await edit(marsa, id, { name })).status).toBe(200)
        expect((await inShop(tunis, id)).name).toBe(name)
    })

    test("taxes: made by the company, applied to every shop's price", async () => {
        const id = await make(tunis)
        await sell(marsa, id)
        const body = { name: uniq(), kind: "PERCENTAGE", value: 10 }
        const tax = await call(createTax, { headers: at(tunis), body })
        expect(tax.status).toBe(201)
        expect((await edit(tunis, id, { taxIds: [(tax.json!.tax as { id: string }).id] })).status).toBe(200)
        expect([Number((await inShop(tunis, id)).priceTtc), Number((await inShop(marsa, id)).priceTtc)]).toEqual([11, 13.2])
        await signInAs(demo("manager-tunis"))
        expect((await call(createTax, { headers: at(tunis), body: { ...body, name: uniq() } })).status).toBe(403)
    })

    test("packs: the company makes them, a shop manager prices them", async () => {
        const id = await make(tunis, { packs: [{ name: "Pallet", size: 40, price: 380 }] })
        const packId = (await inShop(tunis, id)).packs[0].pack.publicPackId
        await signInAs(demo("manager-marsa"))
        expect((await sell(marsa, id)).status).toBe(201)
        expect((await inShop(marsa, id)).packs).toHaveLength(0)
        expect((await edit(marsa, id, { packs: [{ id: null, name: "Box", size: 5, price: 50 }] })).status).toBe(403)
        expect((await edit(marsa, id, { packs: [{ id: packId, name: "Pallet", size: 41, price: 400 }] })).status).toBe(403)
        expect((await edit(marsa, id, { packs: [{ id: packId, name: "Pallet", size: 40, price: 400 }] })).status).toBe(200)
        expect([Number((await inShop(tunis, id)).packs[0].price), Number((await inShop(marsa, id)).packs[0].price)]).toEqual([380, 400])
        // The last shop to drop a pack takes it away for good
        await signInAs(OWNER)
        await edit(tunis, id, { packs: [] })
        expect(await prisma.productPack.count({ where: { product: { publicProductId: id } } })).toBe(1)
        await edit(marsa, id, { packs: [] })
        expect(await prisma.productPack.count({ where: { product: { publicProductId: id } } })).toBe(0)
    })
})

describe("a warehouse two shops sell from", () => {
    const link = (shop: TestShop, publicWarehouseId: string, linked: boolean) =>
        call(updateWarehouse, { method: "PATCH", headers: at(shop), params: { publicWarehouseId }, body: { linked } })
    const receive = (shop: TestShop, productId: string, warehouseId: string, quantity: number) =>
        call(moveStock, { headers: at(shop), body: { productId, warehouseId, type: quantity > 0 ? "RECEIVED" : "ADJUSTED", quantity, reasonCode: quantity > 0 ? "SUPPLIER_DELIVERY" : "DAMAGED" } })
    const stocks = async (id: string) => [Number((await inShop(tunis, id)).stock), Number((await inShop(marsa, id)).stock)]
    async function warehouse(shop: TestShop) {
        await signInAs(OWNER)
        const res = await call(createWarehouse, { headers: at(shop), body: { name: uniq(), city: "Tunis", governorate: "Tunis" } })
        expect(res.status).toBe(201)
        return (res.json!.warehouse as { id: string }).id
    }

    test("nothing is shared until the company links it; then both shops count its stock", async () => {
        const id = await make(tunis)
        await sell(marsa, id)
        const depot = await warehouse(tunis)
        expect((await receive(tunis, id, depot, 20)).status).toBe(201)
        expect(await stocks(id)).toEqual([20, 0])
        expect((await receive(marsa, id, depot, 1)).status).toBe(404)

        await signInAs(demo("manager-marsa"))
        expect((await link(marsa, depot, true)).status).toBe(403)
        await signInAs(OWNER)
        expect((await link(marsa, depot, true)).status).toBe(200)
        expect(await stocks(id)).toEqual([20, 20])
        expect((await link(marsa, depot, true)).status).toBe(409)

        // Either shop's movement counts for both
        await signInAs(demo("manager-marsa"))
        expect((await receive(marsa, id, depot, 5)).status).toBe(201)
        expect(await stocks(id)).toEqual([25, 25])
        // Now that it is shared, one shop's manager may not rename it
        expect((await call(updateWarehouse, { method: "PATCH", headers: at(marsa), params: { publicWarehouseId: depot }, body: { name: uniq() } })).status).toBe(403)

        await signInAs(OWNER)
        expect((await link(marsa, depot, false)).status).toBe(200)
        expect(await stocks(id)).toEqual([25, 0])
        // The last shop cannot leave it
        expect((await link(tunis, depot, false)).status).toBe(409)
    })

    test("a warehouse of another company cannot be linked", async () => {
        const { companyId } = await prisma.shop.findUniqueOrThrow({ where: { id: sfax.id }, select: { companyId: true } })
        const theirs = await prisma.warehouse.create({ data: { companyId, name: uniq(), city: "Sfax", shops: { create: { shopId: sfax.id } } } })
        await signInAs(OWNER)
        expect((await link(tunis, theirs.publicWarehouseId, true)).status).toBe(404)
    })

    test("two shops accept orders at the same moment: the last units are sold once", async () => {
        const id = await make(tunis)
        await sell(marsa, id)
        const depot = await warehouse(tunis)
        await receive(tunis, id, depot, 10)
        expect((await link(marsa, depot, true)).status).toBe(200)

        await signInAs(demo("client"))
        for (const shop of [tunis, marsa]) expect((await call(addToCart, { body: { listingId: (await inShop(shop, id)).publicListingId, quantity: 8 } })).status).toBe(200)
        expect((await call(checkout, { body: { buyerName: "Test Buyer", buyerPhone: "22123456" } })).status).toBeLessThan(300)
        const order = await prisma.order.findFirstOrThrow({ where: { buyer: { email: demo("client") } }, orderBy: { orderNumber: "desc" }, select: { shops: { select: { publicOrderShopId: true, shopId: true } } } })
        expect(order.shops).toHaveLength(2)
        await signInAs(OWNER)
        const answers = await Promise.all(order.shops.map((o) => call(shopMove, { method: "PATCH", headers: at(o.shopId === tunis.id ? tunis : marsa), params: { publicOrderShopId: o.publicOrderShopId }, body: { action: "accept", warehouseId: depot } })))
        expect(answers.map((r) => r.status).sort()).toEqual([200, 409])
        expect(await stocks(id)).toEqual([2, 2])
    })

    test("running out tells the people of both shops, each person once", async () => {
        const id = await make(tunis)
        await sell(marsa, id)
        const depot = await warehouse(tunis)
        await receive(tunis, id, depot, 3)
        await link(marsa, depot, true)
        expect((await receive(tunis, id, depot, -3)).status).toBe(201)
        const { name } = await inShop(tunis, id)
        const notes = (email: string) => prisma.notification.count({ where: { user: { email }, type: "stock.out", title: { contains: name } } })
        expect(await Promise.all([OWNER, demo("manager-tunis"), demo("manager-marsa")].map(notes))).toEqual([1, 1, 1])
    })
})

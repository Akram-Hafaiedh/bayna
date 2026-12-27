// tests/api/inventory.test.ts
// Warehouses and stock: the warehouse routes, manual movements (received / adjusted / counted), transfers, the
// stock history, and how product create / edit go through the ledger. Works in the La Marsa shop, so the
// Carthage shop's products tests are not disturbed. Each test starts with one warehouse (the default).
// Run: npm run test:api
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vitest"
import { randomUUID } from "node:crypto"
import { GET as listWarehouses, POST as createWarehouse } from "@/app/api/shop/warehouses/route"
import { PATCH as updateWarehouse, DELETE as deleteWarehouse } from "@/app/api/shop/warehouses/[publicWarehouseId]/route"
import { POST as moveStock } from "@/app/api/shop/stock/route"
import { PATCH as setReorder } from "@/app/api/shop/stock/reorder/route"
import { POST as transfer } from "@/app/api/shop/stock/transfer/route"
import { GET as listMovements } from "@/app/api/shop/stock/movements/route"
import { POST as createProduct } from "@/app/api/shop/products/route"
import { PATCH as updateProduct } from "@/app/api/shop/products/[publicProductId]/route"
import { ensureDefaultWarehouse } from "@/lib/inventory/stock-actions"
import { listInventory, inventoryCounts } from "@/lib/inventory/inventory-view"
import { parseInventoryQuery } from "@/lib/inventory/inventory-query"
import { getProductStats, listProducts } from "@/lib/shops/shop-products"
import { parseProductFilters } from "@/lib/products/product-filters"
import { SHOP_NAMES } from "@/prisma/seed/seeders/users"
import { SHOP_HEADER } from "@/lib/shops/shop-paths"
import { call, cleanUp, demo, prisma, purgeTestProducts, sellIn, sold, purgeTestWarehouses, signInAs, signOut, plainQty } from "./helpers"

const OWNER = "carthage@demo.bayna.test"
let marsa = { id: "", publicShopId: "" }
let main = { id: "", publicWarehouseId: "" } // the default warehouse of the shop

beforeAll(async () => {
    marsa = await prisma.shop.findFirstOrThrow({ where: { name: SHOP_NAMES.marsa }, select: { id: true, publicShopId: true } })
    const made = await prisma.$transaction((tx) => ensureDefaultWarehouse(tx, marsa.id))
    main = await prisma.warehouse.findUniqueOrThrow({ where: { id: made.id }, select: { id: true, publicWarehouseId: true } })
})

afterEach(async () => {
    signOut()
    await purgeTestWarehouses({ shops: { some: { shopId: marsa.id } }, name: { startsWith: "api-test-" } })
})
afterAll(async () => {
    await purgeTestProducts()
    await cleanUp()
})

const asMarsa = () => ({ [SHOP_HEADER]: marsa.publicShopId })
const uniq = () => `api-test-${randomUUID().slice(0, 8)}`

const place = (over: Record<string, unknown> = {}) => ({ name: uniq(), city: "La Marsa", governorate: "Tunis", ...over })

async function aWarehouse(over: Record<string, unknown> = {}) {
    await signInAs(OWNER)
    const res = await call(createWarehouse, { headers: asMarsa(), body: place(over) })
    expect(res.status).toBe(201)
    return (res.json?.warehouse as { id: string }).id
}

/** A product with `stock` units in the default warehouse, made through the routes. */
async function aProduct(stock = 10) {
    await signInAs(OWNER)
    const res = await call(createProduct, { headers: asMarsa(), body: { name: uniq(), price: 5, stock } })
    expect(res.status).toBe(201)
    return (res.json?.product as { id: string }).id
}

// Ids in these tests are public ids, as the routes give and take them; the database ids stay in here
const level = async (productId: string, warehouseId: string) =>
    Number((await prisma.stockLevel.findFirst({ where: { product: { publicProductId: productId }, warehouse: { publicWarehouseId: warehouseId } } }))?.quantity ?? 0)
const total = async (productId: string) => Number((await sold({ publicProductId: productId })).stock)

describe("warehouses", () => {
    test("the list needs someone who works in the shop; a viewer may read it", async () => {
        signOut()
        expect((await call(listWarehouses, { method: "GET", headers: asMarsa() })).status).toBe(401)
        await signInAs(demo("manager-tunis"))
        expect((await call(listWarehouses, { method: "GET", headers: asMarsa() })).status).toBe(403)
        await signInAs(demo("viewer"))
        const res = await call(listWarehouses, { method: "GET", headers: asMarsa() })
        expect(res.status).toBe(200)
        const rows = res.json?.warehouses as { id: string; isDefault: boolean }[]
        expect(rows.filter((w) => w.isDefault)).toHaveLength(1)
    })

    test("a viewer cannot add one; an owner can, and it is never the default", async () => {
        await signInAs(demo("viewer"))
        expect((await call(createWarehouse, { headers: asMarsa(), body: place() })).status).toBe(403)
        const id = await aWarehouse()
        const row = await prisma.warehouse.findUniqueOrThrow({ where: { publicWarehouseId: id } })
        expect(plainQty(row)).toMatchObject({ archivedAt: null })
        expect(await prisma.shopWarehouse.findMany({ where: { warehouseId: row.id }, select: { shopId: true, isDefault: true } })).toEqual([{ shopId: marsa.id, isDefault: false }])
        expect(row.latitude).not.toBeNull() // the governorate centre
        expect(await prisma.activityLog.count({ where: { entityType: "Warehouse", entityId: row.id, action: "CREATE" } })).toBe(1)
    })

    test("bad fields are a 400", async () => {
        await signInAs(OWNER)
        for (const body of [place({ name: "" }), place({ city: "" }), place({ governorate: "Atlantis" }), place({ latitude: 48.8, longitude: 2.3 })]) {
            expect((await call(createWarehouse, { headers: asMarsa(), body })).status).toBe(400)
        }
    })

    test("only one default: making another one moves the flag", async () => {
        const id = await aWarehouse()
        const res = await call(updateWarehouse, { method: "PATCH", headers: asMarsa(), params: { publicWarehouseId: id }, body: { makeDefault: true } })
        expect(res.status).toBe(200)
        const rows = await prisma.warehouse.findMany({ where: { archivedAt: null, shops: { some: { shopId: marsa.id, isDefault: true } } } })
        expect(rows.map((w) => w.publicWarehouseId)).toEqual([id])
        // give it back, so the other tests find the default where they expect it
        await call(updateWarehouse, { method: "PATCH", headers: asMarsa(), params: { publicWarehouseId: main.publicWarehouseId }, body: { makeDefault: true } })
        expect((await prisma.shopWarehouse.findFirstOrThrow({ where: { shopId: marsa.id, warehouseId: main.id } })).isDefault).toBe(true)
    })

    test("the database itself refuses a second default", async () => {
        const id = await aWarehouse()
        await expect(prisma.shopWarehouse.updateMany({ where: { shopId: marsa.id, warehouse: { publicWarehouseId: id } }, data: { isDefault: true } })).rejects.toThrow()
    })

    test("a warehouse with no history can be deleted; the default cannot", async () => {
        const id = await aWarehouse()
        expect((await call(deleteWarehouse, { method: "DELETE", headers: asMarsa(), params: { publicWarehouseId: id } })).status).toBe(200)
        expect(await prisma.warehouse.count({ where: { publicWarehouseId: id } })).toBe(0)
        const res = await call(deleteWarehouse, { method: "DELETE", headers: asMarsa(), params: { publicWarehouseId: main.publicWarehouseId } })
        expect(res.status).toBe(409)
        expect(String(res.json?.error)).toMatch(/default/)
    })

    test("a warehouse with history is archived, not deleted, and only when empty", async () => {
        const id = await aWarehouse()
        const p = await aProduct(10)
        await call(transfer, { headers: asMarsa(), body: { productId: p, fromId: main.publicWarehouseId, toId: id, quantity: 4 } })

        const del = await call(deleteWarehouse, { method: "DELETE", headers: asMarsa(), params: { publicWarehouseId: id } })
        expect(del.status).toBe(409)
        expect(String(del.json?.error)).toMatch(/Archive it instead/)

        const full = await call(updateWarehouse, { method: "PATCH", headers: asMarsa(), params: { publicWarehouseId: id }, body: { archived: true } })
        expect(full.status).toBe(409)
        expect(String(full.json?.error)).toMatch(/Move its 4 items/)

        await call(transfer, { headers: asMarsa(), body: { productId: p, fromId: id, toId: main.publicWarehouseId, quantity: 4 } })
        expect((await call(updateWarehouse, { method: "PATCH", headers: asMarsa(), params: { publicWarehouseId: id }, body: { archived: true } })).status).toBe(200)
        expect((await prisma.warehouse.findUniqueOrThrow({ where: { publicWarehouseId: id } })).archivedAt).not.toBeNull()
        // an archived warehouse takes no stock
        const into = await call(transfer, { headers: asMarsa(), body: { productId: p, fromId: main.publicWarehouseId, toId: id, quantity: 1 } })
        expect(into.status).toBe(409)
        // and can come back
        expect((await call(updateWarehouse, { method: "PATCH", headers: asMarsa(), params: { publicWarehouseId: id }, body: { archived: false } })).status).toBe(200)
    })

    test("a warehouse of another shop is a 404", async () => {
        const other = await prisma.shop.findFirstOrThrow({ where: { name: SHOP_NAMES.tunis }, select: { id: true, companyId: true } })
        const w = await prisma.warehouse.create({ data: { companyId: other.companyId, name: uniq(), city: "Tunis", shops: { create: { shopId: other.id } } } })
        await signInAs(OWNER)
        expect((await call(updateWarehouse, { method: "PATCH", headers: asMarsa(), params: { publicWarehouseId: w.publicWarehouseId }, body: { name: "Mine now" } })).status).toBe(404)
        expect((await call(deleteWarehouse, { method: "DELETE", headers: asMarsa(), params: { publicWarehouseId: w.publicWarehouseId } })).status).toBe(404)
        await prisma.warehouse.delete({ where: { id: w.id } })
    })
})

describe("manual movements", () => {
    test("received, adjusted and counted change the level, the product total and the ledger", async () => {
        const p = await aProduct(10)
        expect(await total(p)).toBe(10)

        const rec = await call(moveStock, { headers: asMarsa(), body: { productId: p, warehouseId: main.publicWarehouseId, type: "RECEIVED", quantity: 5, reasonCode: "SUPPLIER_DELIVERY", reason: "Delivery" } })
        expect(rec.status).toBe(201)
        expect(await level(p, main.publicWarehouseId)).toBe(15)

        expect((await call(moveStock, { headers: asMarsa(), body: { productId: p, warehouseId: main.publicWarehouseId, type: "ADJUSTED", quantity: -3, reasonCode: "DAMAGED", reason: "Broken" } })).status).toBe(201)
        expect(await level(p, main.publicWarehouseId)).toBe(12)

        expect((await call(moveStock, { headers: asMarsa(), body: { productId: p, warehouseId: main.publicWarehouseId, type: "COUNTED", quantity: 20, reasonCode: "STOCKTAKE" } })).status).toBe(201)
        expect(await level(p, main.publicWarehouseId)).toBe(20)
        expect(await total(p)).toBe(20)

        const rows = await prisma.stockMovement.findMany({ where: { product: { publicProductId: p } }, orderBy: { createdAt: "asc" } })
        expect(rows.map((r) => [r.type, Number(r.quantity), Number(r.balanceAfter)])).toEqual([
            ["RECEIVED", 10, 10], ["RECEIVED", 5, 15], ["ADJUSTED", -3, 12], ["COUNTED", 8, 20],
        ])
        expect(rows[1].reason).toBe("Delivery")
    })

    test("not enough stock is a 409 and nothing changes", async () => {
        const p = await aProduct(3)
        const res = await call(moveStock, { headers: asMarsa(), body: { productId: p, warehouseId: main.publicWarehouseId, type: "ADJUSTED", quantity: -4, reasonCode: "LOST" } })
        expect(res.status).toBe(409)
        expect(String(res.json?.error)).toMatch(/Not enough stock/)
        expect(await level(p, main.publicWarehouseId)).toBe(3)
        expect(await prisma.stockMovement.count({ where: { product: { publicProductId: p } } })).toBe(1)
    })

    test("a return can be recorded by hand: a Returned row with no order", async () => {
        const p = await aProduct(5)
        const res = await call(moveStock, { headers: asMarsa(), body: { productId: p, warehouseId: main.publicWarehouseId, type: "RETURNED", quantity: 2, reasonCode: "CUSTOMER_RETURN", reason: "Wrong size" } })
        expect(res.status).toBe(201)
        expect(await level(p, main.publicWarehouseId)).toBe(7)
        const row = await prisma.stockMovement.findFirstOrThrow({ where: { product: { publicProductId: p }, type: "RETURNED" } })
        expect(plainQty(row)).toMatchObject({ quantity: 2, balanceAfter: 7, reasonCode: "CUSTOMER_RETURN", reason: "Wrong size", orderId: null })
    })

    test("the reason is required, must fit the change, and Other needs a note", async () => {
        const p = await aProduct(5)
        const send = (body: Record<string, unknown>) => call(moveStock, { headers: asMarsa(), body: { productId: p, warehouseId: main.publicWarehouseId, ...body } })
        const missing = await send({ type: "ADJUSTED", quantity: -1 })
        expect(missing.status).toBe(400)
        expect(String(missing.json?.error)).toMatch(/Choose a reason/)
        // a reason for taking stock out cannot be used to put stock in, and a delivery is not a damage
        expect((await send({ type: "ADJUSTED", quantity: 1, reasonCode: "DAMAGED" })).status).toBe(400)
        expect((await send({ type: "ADJUSTED", quantity: -1, reasonCode: "FOUND" })).status).toBe(400)
        expect((await send({ type: "RECEIVED", quantity: 1, reasonCode: "DAMAGED" })).status).toBe(400)
        expect((await send({ type: "RECEIVED", quantity: 1, reasonCode: "OPENING_STOCK" })).status).toBe(400) // the system's own reason
        expect((await send({ type: "RECEIVED", quantity: 1, reasonCode: "MADE_UP" })).status).toBe(400)
        const other = await send({ type: "ADJUSTED", quantity: -1, reasonCode: "OTHER" })
        expect(other.status).toBe(400)
        expect(String(other.json?.error)).toMatch(/note/)
        expect((await send({ type: "ADJUSTED", quantity: -1, reasonCode: "OTHER", reason: "Used for a display" })).status).toBe(201)
        expect(await level(p, main.publicWarehouseId)).toBe(4)
        // nothing was written by the refused ones
        expect(await prisma.stockMovement.count({ where: { product: { publicProductId: p } } })).toBe(2)
    })

    test("a count equal to the stock records nothing", async () => {
        const p = await aProduct(3)
        const res = await call(moveStock, { headers: asMarsa(), body: { productId: p, warehouseId: main.publicWarehouseId, type: "COUNTED", quantity: 3, reasonCode: "STOCKTAKE" } })
        expect(res.status).toBe(409)
        expect(await prisma.stockMovement.count({ where: { product: { publicProductId: p } } })).toBe(1)
    })

    test("bad requests are a 400", async () => {
        const p = await aProduct(3)
        const base = { productId: p, warehouseId: main.publicWarehouseId }
        for (const body of [
            { ...base, type: "SOLD", quantity: 1, reasonCode: "OTHER", reason: "x" },
            { ...base, type: "RECEIVED", quantity: 0, reasonCode: "SUPPLIER_DELIVERY" },
            { ...base, type: "ADJUSTED", quantity: 0, reasonCode: "CORRECTION" },
            { ...base, type: "COUNTED", quantity: -1, reasonCode: "STOCKTAKE" },
            { ...base, type: "RECEIVED", quantity: 1.5, reasonCode: "SUPPLIER_DELIVERY" },
            { ...base, type: "RECEIVED", quantity: 1, reasonCode: "SUPPLIER_DELIVERY", reason: "x".repeat(201) },
            { warehouseId: main.publicWarehouseId, type: "RECEIVED", quantity: 1, reasonCode: "SUPPLIER_DELIVERY" },
            { productId: p, type: "RECEIVED", quantity: 1, reasonCode: "SUPPLIER_DELIVERY" },
        ]) {
            expect((await call(moveStock, { headers: asMarsa(), body })).status, JSON.stringify(body)).toBe(400)
        }
    })

    test("who may: a viewer cannot, and neither can a clerk of another shop", async () => {
        const p = await aProduct(3)
        const body = { productId: p, warehouseId: main.publicWarehouseId, type: "RECEIVED", quantity: 1, reasonCode: "SUPPLIER_DELIVERY" }
        await signInAs(demo("viewer"))
        expect((await call(moveStock, { headers: asMarsa(), body })).status).toBe(403)
        await signInAs(demo("inventory")) // clerk of the Tunis shop only
        expect((await call(moveStock, { headers: asMarsa(), body })).status).toBe(403)
        expect(await level(p, main.publicWarehouseId)).toBe(3)
    })

    test("an inventory clerk can move stock in their own shop", async () => {
        const tunis = await prisma.shop.findFirstOrThrow({ where: { name: SHOP_NAMES.tunis }, select: { id: true, publicShopId: true } })
        const madeWh = await prisma.$transaction((tx) => ensureDefaultWarehouse(tx, tunis.id))
        const wh = await prisma.warehouse.findUniqueOrThrow({ where: { id: madeWh.id }, select: { id: true, publicWarehouseId: true } })
        const product = await sellIn(tunis.id, {}, { stock: 0 })
        await signInAs(demo("inventory"))
        const res = await call(moveStock, { headers: { [SHOP_HEADER]: tunis.publicShopId }, body: { productId: product.publicProductId, warehouseId: wh.publicWarehouseId, type: "RECEIVED", quantity: 2, reasonCode: "SUPPLIER_DELIVERY" } })
        expect(res.status).toBe(201)
        expect(await level(product.publicProductId, wh.publicWarehouseId)).toBe(2)
    })

    test("a product or warehouse of another shop is a 404", async () => {
        const p = await aProduct(3)
        await signInAs(OWNER)
        expect((await call(moveStock, { headers: asMarsa(), body: { productId: "nope", warehouseId: main.publicWarehouseId, type: "RECEIVED", quantity: 1, reasonCode: "SUPPLIER_DELIVERY" } })).status).toBe(404)
        expect((await call(moveStock, { headers: asMarsa(), body: { productId: p, warehouseId: "nope", type: "RECEIVED", quantity: 1, reasonCode: "SUPPLIER_DELIVERY" } })).status).toBe(404)
    })
})

describe("transfers", () => {
    test("move stock between two warehouses: two linked rows, the total does not change", async () => {
        const to = await aWarehouse()
        const p = await aProduct(10)
        const res = await call(transfer, { headers: asMarsa(), body: { productId: p, fromId: main.publicWarehouseId, toId: to, quantity: 4, reason: "Closer to clients" } })
        expect(res.status).toBe(201)
        expect(await level(p, main.publicWarehouseId)).toBe(6)
        expect(await level(p, to)).toBe(4)
        expect(await total(p)).toBe(10)

        const toRow = await prisma.warehouse.findUniqueOrThrow({ where: { publicWarehouseId: to }, select: { id: true } })
        const transferId = (res.json?.transfer as { transferId: string }).transferId
        const rows = await prisma.stockMovement.findMany({ where: { transferId }, orderBy: { quantity: "asc" } })
        expect(rows.map((r) => [r.type, r.warehouseId, Number(r.quantity), Number(r.balanceAfter)])).toEqual([
            ["TRANSFER_OUT", main.id, -4, 6], ["TRANSFER_IN", toRow.id, 4, 4],
        ])
    })

    test("more than the warehouse holds is a 409 and nothing moves", async () => {
        const to = await aWarehouse()
        const p = await aProduct(2)
        const res = await call(transfer, { headers: asMarsa(), body: { productId: p, fromId: main.publicWarehouseId, toId: to, quantity: 3 } })
        expect(res.status).toBe(409)
        expect(await level(p, main.publicWarehouseId)).toBe(2)
        expect(await level(p, to)).toBe(0)
        expect(await prisma.stockMovement.count({ where: { product: { publicProductId: p } } })).toBe(1)
    })

    test("same warehouse, zero, or a viewer: refused", async () => {
        const to = await aWarehouse()
        const p = await aProduct(5)
        expect((await call(transfer, { headers: asMarsa(), body: { productId: p, fromId: main.publicWarehouseId, toId: main.publicWarehouseId, quantity: 1 } })).status).toBe(409)
        expect((await call(transfer, { headers: asMarsa(), body: { productId: p, fromId: main.publicWarehouseId, toId: to, quantity: 0 } })).status).toBe(400)
        await signInAs(demo("viewer"))
        expect((await call(transfer, { headers: asMarsa(), body: { productId: p, fromId: main.publicWarehouseId, toId: to, quantity: 1 } })).status).toBe(403)
    })

    test("two transfers at once cannot take more than is there", async () => {
        const to = await aWarehouse()
        const p = await aProduct(5)
        await signInAs(OWNER)
        const results = await Promise.all([1, 2].map(() => call(transfer, { headers: asMarsa(), body: { productId: p, fromId: main.publicWarehouseId, toId: to, quantity: 4 } })))
        expect(results.map((r) => r.status).sort()).toEqual([201, 409])
        expect(await level(p, main.publicWarehouseId)).toBe(1)
        expect(await level(p, to)).toBe(4)
        expect(await total(p)).toBe(5)
    })
})

describe("the ledger", () => {
    test("is append-only: rows cannot be edited or deleted", async () => {
        const p = await aProduct(5)
        const row = await prisma.stockMovement.findFirstOrThrow({ where: { product: { publicProductId: p } } })
        await expect(prisma.stockMovement.update({ where: { id: row.id }, data: { quantity: 99 } })).rejects.toThrow(/append-only/)
        await expect(prisma.stockMovement.delete({ where: { id: row.id } })).rejects.toThrow(/append-only/)
    })

    test("the database refuses negative stock and an empty movement", async () => {
        const p = await aProduct(5)
        await expect(prisma.stockLevel.updateMany({ where: { product: { publicProductId: p }, warehouseId: main.id }, data: { quantity: -1 } })).rejects.toThrow()
        await expect(prisma.stockMovement.create({ data: { shopId: marsa.id, warehouseId: main.id, productId: (await prisma.product.findUniqueOrThrow({ where: { publicProductId: p } })).id, type: "ADJUSTED", quantity: 0, balanceAfter: 5 } })).rejects.toThrow()
    })

    test("the history lists newest first, with filters and paging", async () => {
        const to = await aWarehouse()
        const p = await aProduct(10)
        await call(transfer, { headers: asMarsa(), body: { productId: p, fromId: main.publicWarehouseId, toId: to, quantity: 3 } })
        await call(moveStock, { headers: asMarsa(), body: { productId: p, warehouseId: main.publicWarehouseId, type: "RECEIVED", quantity: 2, reasonCode: "SUPPLIER_DELIVERY" } })

        const all = await call(listMovements, { method: "GET", headers: asMarsa(), url: `http://localhost/api/shop/stock/movements?product=${p}` })
        expect(all.status).toBe(200)
        const rows = all.json?.items as { type: string; product: { name: string }; warehouse: { name: string }; by: { name: string } | null }[]
        // the two rows of a transfer are written together, so their order between themselves is not fixed
        expect(rows.map((r) => r.type)[0]).toBe("RECEIVED")
        expect(rows.map((r) => r.type).slice(1, 3).sort()).toEqual(["TRANSFER_IN", "TRANSFER_OUT"])
        expect(rows.map((r) => r.type)[3]).toBe("RECEIVED")
        expect(rows[0].product.name).toBeTruthy()
        expect(rows[0].warehouse.name).toBeTruthy()
        expect(rows[0].by?.name).toBeTruthy()
        expect(all.json).toMatchObject({ total: 4, page: 1 })

        const typed = await call(listMovements, { method: "GET", headers: asMarsa(), url: `http://localhost/api/shop/stock/movements?product=${p}&type=TRANSFER_IN` })
        expect((typed.json?.items as unknown[]).length).toBe(1)
        const inWarehouse = await call(listMovements, { method: "GET", headers: asMarsa(), url: `http://localhost/api/shop/stock/movements?product=${p}&warehouse=${to}` })
        expect((inWarehouse.json?.items as unknown[]).length).toBe(1)
        const byReason = await call(listMovements, { method: "GET", headers: asMarsa(), url: `http://localhost/api/shop/stock/movements?product=${p}&reasonCode=OPENING_STOCK` })
        expect((byReason.json?.items as { reasonCode: string }[]).map((r) => r.reasonCode)).toEqual(["OPENING_STOCK"])
        const paged = await call(listMovements, { method: "GET", headers: asMarsa(), url: `http://localhost/api/shop/stock/movements?product=${p}&pageSize=2&page=2` })
        expect((paged.json?.items as unknown[]).length).toBe(2)
        expect(paged.json).toMatchObject({ total: 4, page: 2, pageCount: 2 })
    })

    test("a person from another shop cannot read it", async () => {
        await signInAs(demo("manager-tunis"))
        expect((await call(listMovements, { method: "GET", headers: asMarsa() })).status).toBe(403)
    })
})

describe("products and the ledger", () => {
    test("a new product's stock is an opening RECEIVED row in the default warehouse", async () => {
        const p = await aProduct(7)
        expect(await level(p, main.publicWarehouseId)).toBe(7)
        const rows = await prisma.stockMovement.findMany({ where: { product: { publicProductId: p } } })
        expect(rows).toHaveLength(1)
        expect(plainQty(rows[0])).toMatchObject({ type: "RECEIVED", quantity: 7, balanceAfter: 7, reasonCode: "OPENING_STOCK", reason: null })
        // no stock, no row
        await signInAs(OWNER)
        const res = await call(createProduct, { headers: asMarsa(), body: { name: uniq(), price: 5, stock: 0 } })
        const id = (res.json?.product as { id: string }).id
        expect(await prisma.stockMovement.count({ where: { product: { publicProductId: id } } })).toBe(0)
    })

    test("editing the stock of a product (one warehouse) is a COUNTED row", async () => {
        const p = await aProduct(7)
        const res = await call(updateProduct, { method: "PATCH", headers: asMarsa(), params: { publicProductId: p }, body: { stock: 12 } })
        expect(res.status).toBe(200)
        expect(await level(p, main.publicWarehouseId)).toBe(12)
        expect(await total(p)).toBe(12)
        const last = await prisma.stockMovement.findFirstOrThrow({ where: { product: { publicProductId: p } }, orderBy: { createdAt: "desc" } })
        expect(plainQty(last)).toMatchObject({ type: "COUNTED", quantity: 5, balanceAfter: 12, reasonCode: "PRODUCT_EDIT" })
    })

    test("with several warehouses the product form cannot set the stock: 409, nothing changes", async () => {
        await aWarehouse()
        const p = await aProduct(7)
        const res = await call(updateProduct, { method: "PATCH", headers: asMarsa(), params: { publicProductId: p }, body: { stock: 12 } })
        expect(res.status).toBe(409)
        expect(String(res.json?.error)).toMatch(/Inventory page/)
        expect(await total(p)).toBe(7)
        // other fields of the same product still save
        expect((await call(updateProduct, { method: "PATCH", headers: asMarsa(), params: { publicProductId: p }, body: { price: 9 } })).status).toBe(200)
    })
})

describe("reorder point and the stock view", () => {
    const view = (over: Record<string, string> = {}) => listInventory(marsa.id, parseInventoryQuery({ pageSize: "100", ...over }))
    const ids = (r: Awaited<ReturnType<typeof view>>) => r.items.map((i) => i.id)

    test("a reorder point is saved per warehouse, cleared with null, and refused when negative", async () => {
        const p = await aProduct(10)
        const body = (reorderPoint: unknown) => ({ productId: p, warehouseId: main.publicWarehouseId, reorderPoint })
        expect((await call(setReorder, { method: "PATCH", headers: asMarsa(), body: body(4) })).status).toBe(200)
        expect(Number((await prisma.stockLevel.findFirstOrThrow({ where: { product: { publicProductId: p }, warehouseId: main.id } })).reorderPoint)).toBe(4)
        expect((await call(setReorder, { method: "PATCH", headers: asMarsa(), body: body(null) })).status).toBe(200)
        expect((await prisma.stockLevel.findFirstOrThrow({ where: { product: { publicProductId: p }, warehouseId: main.id } })).reorderPoint).toBeNull()
        expect((await call(setReorder, { method: "PATCH", headers: asMarsa(), body: body(-1) })).status).toBe(400)
        expect((await call(setReorder, { method: "PATCH", headers: asMarsa(), body: { productId: p, warehouseId: "nope", reorderPoint: 1 } })).status).toBe(404)
        await signInAs(demo("viewer"))
        expect((await call(setReorder, { method: "PATCH", headers: asMarsa(), body: body(2) })).status).toBe(403)
    })

    test("low means at or below the reorder point, and not out; out means none left", async () => {
        const to = await aWarehouse()
        const low = await aProduct(3)
        const fine = await aProduct(30)
        const none = await aProduct(0)
        const unset = await aProduct(1) // never low: no reorder point
        await signInAs(OWNER)
        for (const [p, point] of [[low, 5], [fine, 5], [none, 5]] as const) {
            await call(setReorder, { method: "PATCH", headers: asMarsa(), body: { productId: p, warehouseId: main.publicWarehouseId, reorderPoint: point } })
        }
        const lowIds = ids(await view({ stock: "low" }))
        expect(lowIds).toContain(low)
        expect(lowIds).not.toContain(fine)
        expect(lowIds).not.toContain(none)
        expect(lowIds).not.toContain(unset)

        const outIds = ids(await view({ stock: "out" }))
        expect(outIds).toContain(none)
        expect(outIds).not.toContain(low)

        // in a chosen warehouse the judgement is that warehouse's own
        await call(transfer, { headers: asMarsa(), body: { productId: fine, fromId: main.publicWarehouseId, toId: to, quantity: 30 } })
        expect(ids(await view({ stock: "out", warehouse: main.publicWarehouseId }))).toContain(fine)
        expect(ids(await view({ stock: "out", warehouse: to }))).not.toContain(fine)
        expect(ids(await view({ warehouse: to }))).toEqual([fine]) // only products that have a level there
    })

    test("search and the counts", async () => {
        const p = await aProduct(0)
        const row = await prisma.product.findUniqueOrThrow({ where: { publicProductId: p } })
        expect(ids(await view({ q: row.name }))).toEqual([p])
        const counts = await inventoryCounts(marsa.id)
        expect(counts.products).toBeGreaterThan(0)
        expect(counts.out).toBeGreaterThan(0)
    })
})

describe("alerts, the products list and the Trash", () => {
    /** The stock notifications a person received about this product */
    const notes = async (email: string, productName: string) => {
        const u = await prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } })
        return prisma.notification.findMany({ where: { userId: u.id, type: { in: ["stock.low", "stock.out"] }, title: { contains: productName } }, select: { type: true, title: true, href: true, body: true } })
    }
    const nameOf = async (id: string) => (await prisma.product.findUniqueOrThrow({ where: { publicProductId: id } })).name
    const point = (p: string, reorderPoint: number) => call(setReorder, { method: "PATCH", headers: asMarsa(), body: { productId: p, warehouseId: main.publicWarehouseId, reorderPoint } })
    const adjust = (p: string, quantity: number, reasonCode = quantity < 0 ? "DAMAGED" : "FOUND") =>
        call(moveStock, { headers: asMarsa(), body: { productId: p, warehouseId: main.publicWarehouseId, type: "ADJUSTED", quantity, reasonCode } })

    test("crossing the reorder point notifies the people who can edit stock, once", async () => {
        const p = await aProduct(10)
        const name = await nameOf(p)
        await point(p, 5)
        await adjust(p, -3) // 7: still above
        expect(await notes(OWNER, name)).toHaveLength(0)

        await adjust(p, -3) // 4: crossed
        const owner = await notes(OWNER, name)
        expect(owner).toHaveLength(1)
        expect(owner[0]).toMatchObject({ type: "stock.low" })
        expect(owner[0].body).toMatch(/holds 4.*reorder point of 5/)
        expect(owner[0].href).toContain(`/shop/${marsa.publicShopId}/inventory?q=`)
        expect(await notes(demo("manager-marsa"), name)).toHaveLength(1)
        expect(await notes(demo("viewer"), name)).toHaveLength(0) // cannot edit stock

        await adjust(p, -1) // 3: already low, no second alert
        expect(await notes(OWNER, name)).toHaveLength(1)

        await adjust(p, 10) // 13: back above, then down again
        await adjust(p, -9) // 4
        expect(await notes(OWNER, name)).toHaveLength(2)
    })

    test("running out notifies once, and a transfer between warehouses never does", async () => {
        const to = await aWarehouse()
        const p = await aProduct(4)
        const name = await nameOf(p)
        await point(p, 2)
        await call(transfer, { headers: asMarsa(), body: { productId: p, fromId: main.publicWarehouseId, toId: to, quantity: 4 } }) // main is empty, the product is not
        expect(await notes(OWNER, name)).toHaveLength(0)

        await call(moveStock, { headers: asMarsa(), body: { productId: p, warehouseId: to, type: "COUNTED", quantity: 0, reasonCode: "STOCKTAKE" } })
        const out = await notes(OWNER, name)
        expect(out.map((n) => n.type)).toEqual(["stock.out"])
        expect(out[0].title).toBe(`Out of stock: ${name}`)
    })

    test("a product with no reorder point only notifies when it runs out", async () => {
        const p = await aProduct(2)
        const name = await nameOf(p)
        await adjust(p, -1)
        expect(await notes(OWNER, name)).toHaveLength(0)
        await adjust(p, -1)
        expect((await notes(OWNER, name)).map((n) => n.type)).toEqual(["stock.out"])
    })

    test("the products list and counts use the reorder points", async () => {
        const low = await aProduct(3)
        const fine = await aProduct(3) // same stock, no reorder point: not low any more
        await point(low, 5)
        const rows = await listProducts(marsa.id, parseProductFilters({ pageSize: "100" }))
        expect(rows.items.find((r) => r.id === low)?.low).toBe(true)
        expect(rows.items.find((r) => r.id === fine)?.low).toBe(false)
        const filtered = await listProducts(marsa.id, parseProductFilters({ stock: "low", pageSize: "100" }))
        expect(filtered.items.map((r) => r.id)).toContain(low)
        expect(filtered.items.map((r) => r.id)).not.toContain(fine)
        expect((await getProductStats(marsa.id)).lowStock).toBeGreaterThan(0)
    })

    test("the products list says where the stock is", async () => {
        const to = await aWarehouse()
        const p = await aProduct(10)
        await call(transfer, { headers: asMarsa(), body: { productId: p, fromId: main.publicWarehouseId, toId: to, quantity: 4 } })
        const rows = await listProducts(marsa.id, parseProductFilters({ pageSize: "100" }))
        const row = rows.items.find((r) => r.id === p)!
        expect(row.stock).toBe(10)
        expect(row.warehouses.map((w) => w.quantity).sort()).toEqual([4, 6])
    })

    test("a warehouse holding stock of a product in the Trash says so when archiving", async () => {
        const to = await aWarehouse()
        const p = await aProduct(10)
        await call(transfer, { headers: asMarsa(), body: { productId: p, fromId: main.publicWarehouseId, toId: to, quantity: 3 } })
        await prisma.shopListing.updateMany({ where: { product: { publicProductId: p } }, data: { deletedAt: new Date() } })
        const res = await call(updateWarehouse, { method: "PATCH", headers: asMarsa(), params: { publicWarehouseId: to }, body: { archived: true } })
        expect(res.status).toBe(409)
        expect(String(res.json?.error)).toMatch(/3 of them belong to products in the Trash/)
        // a trashed product does not show in the inventory view or count as low
        expect((await listInventory(marsa.id, parseInventoryQuery({ pageSize: "100" }))).items.map((i) => i.id)).not.toContain(p)
    })
})

// lib/inventory/stock-actions.ts
// The database side of stock. Every function takes the transaction from withAudit, so the change, the
// ledger row and the product total commit together (or not at all). The rules are in stock-rules.ts.
//
//   await withAudit(guard.actor, (tx) => adjustStock(tx, { shopId, productId, warehouseId, delta: -3, reasonCode: "DAMAGED" }))
//
// Stock belongs to the company's product and sits in a warehouse. Several shops can sell from one warehouse, so
// ShopListing.stock is the total of the warehouses that shop is linked to. Nothing but this file may write it.
import { randomUUID } from "node:crypto"
import type { Tx } from "@/lib/audit/run"
import type { Prisma } from "@/app/generated/prisma/client"
import { loadShopMembersWith } from "@/lib/access/members"
import { notifications, notify, shopPublicIds } from "@/lib/notifications"
import { featureAllowed } from "@/lib/plans/plan-limits"
import {
    checkArchive, checkDelete, checkMakeDefault, checkTransfer, planMovement, stockAlert,
    type ManualType, type MovementType,
} from "@/lib/inventory/stock-rules"
import { formatQty, toQty, toQtyOrNull } from "@/lib/shared/quantity"
import type { WarehouseData } from "@/lib/inventory/warehouse-input"

/** A refusal the person can fix. The API turns it into a response with this status. */
export class StockError extends Error {
    status: number
    constructor(message: string, status = 409) {
        super(message)
        this.name = "StockError"
        this.status = status
    }
}

type MovementInput = {
    shopId: string
    productId: string
    warehouseId: string
    type: MovementType
    /** See planMovement: a positive amount, a signed change (ADJUSTED) or a counted quantity (COUNTED) */
    amount: number
    /** See stock-reasons.ts; null for a transfer, or a row written before reasons existed */
    reasonCode?: string | null
    reason?: string | null
    transferId?: string | null
    orderId?: string | null
}

export type MovementResult = { movementId: string; delta: number; after: number }

/** Serialises everything that touches one company's warehouses (so two requests cannot both make a default). */
async function lockCompany(tx: Tx, shopId: string): Promise<string> {
    const [row] = await tx.$queryRaw<{ id: string }[]>`
        SELECT c.id FROM "Company" c JOIN "Shop" s ON s."companyId" = c.id WHERE s.id = ${shopId} FOR NO KEY UPDATE OF c`
    if (!row) throw new StockError("Shop not found", 404)
    return row.id
}

async function lockLevel(tx: Tx, productId: string, warehouseId: string): Promise<{ id: string; quantity: number; reorderPoint: number | null }> {
    await tx.stockLevel.upsert({
        where: { productId_warehouseId: { productId, warehouseId } },
        create: { productId, warehouseId, quantity: 0 },
        update: {},
    })
    const [row] = await tx.$queryRaw<{ id: string; quantity: Prisma.Decimal; reorderPoint: Prisma.Decimal | null }[]>`
        SELECT id, quantity, "reorderPoint" FROM "StockLevel" WHERE "productId" = ${productId} AND "warehouseId" = ${warehouseId} FOR UPDATE`
    return { id: row.id, quantity: toQty(row.quantity), reorderPoint: toQtyOrNull(row.reorderPoint) }
}

type ListingTotal = { shopId: string; before: number; after: number }

/** Work out the stock of a product again in every shop that lists it. */
export async function syncProductTotal(tx: Tx, productId: string): Promise<ListingTotal[]> {
    // Wait for a change in another warehouse to finish, or its quantity would be missing from the sum
    await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${productId} FOR NO KEY UPDATE`
    const [listings, levels] = await Promise.all([
        tx.shopListing.findMany({ where: { productId }, select: { id: true, shopId: true, stock: true, deletedAt: true } }),
        tx.stockLevel.findMany({ where: { productId, warehouse: { archivedAt: null } }, select: { quantity: true, warehouse: { select: { shops: { select: { shopId: true } } } } } }),
    ])
    const totals: ListingTotal[] = []
    for (const l of listings) {
        const after = toQty(levels.filter((x) => x.warehouse.shops.some((s) => s.shopId === l.shopId)).reduce((sum, x) => sum + toQty(x.quantity), 0))
        const before = toQty(l.stock)
        if (after !== before) await tx.shopListing.update({ where: { id: l.id }, data: { stock: after } })
        if (l.deletedAt === null) totals.push({ shopId: l.shopId, before, after })
    }
    return totals
}

/** The same for everything a shop lists, after it starts or stops selling from a warehouse. */
async function syncShop(tx: Tx, shopId: string): Promise<void> {
    await tx.$queryRaw`
        SELECT id FROM "Product" WHERE id IN (SELECT "productId" FROM "ShopListing" WHERE "shopId" = ${shopId}) ORDER BY id FOR NO KEY UPDATE`
    await tx.$executeRaw`
        UPDATE "ShopListing" l SET "stock" = t.total
          FROM (SELECT x.id, COALESCE((
                    SELECT SUM(sl."quantity") FROM "StockLevel" sl
                      JOIN "ShopWarehouse" sw ON sw."warehouseId" = sl."warehouseId" AND sw."shopId" = x."shopId"
                      JOIN "Warehouse" w ON w.id = sl."warehouseId" AND w."archivedAt" IS NULL
                     WHERE sl."productId" = x."productId"), 0) AS total
                  FROM "ShopListing" x WHERE x."shopId" = ${shopId}) t
         WHERE t.id = l.id AND l."stock" <> t.total`
}

/** The shop's default warehouse, made from the shop's address and pin when it has none yet. */
export async function ensureDefaultWarehouse(tx: Tx, shopId: string): Promise<{ id: string }> {
    const companyId = await lockCompany(tx, shopId)
    // Without a default (it was removed), the oldest live warehouse becomes it
    const links = await tx.shopWarehouse.findMany({
        where: { shopId, warehouse: { archivedAt: null } },
        orderBy: [{ isDefault: "desc" }, { warehouse: { createdAt: "asc" } }],
        select: { id: true, isDefault: true, warehouseId: true },
    })
    if (links.length > 0) {
        if (!links[0].isDefault) {
            await tx.shopWarehouse.updateMany({ where: { shopId, isDefault: true }, data: { isDefault: false } })
            await tx.shopWarehouse.update({ where: { id: links[0].id }, data: { isDefault: true } })
        }
        return { id: links[0].warehouseId }
    }
    const shop = await tx.shop.findUnique({
        where: { id: shopId },
        select: { address: true, city: true, governorate: true, latitude: true, longitude: true, locationSource: true },
    })
    if (!shop) throw new StockError("Shop not found", 404)
    const made = await tx.warehouse.create({ data: { companyId, name: "Main warehouse", ...shop }, select: { id: true } })
    await tx.shopWarehouse.create({ data: { shopId, warehouseId: made.id, isDefault: true } })
    return made
}

/** One movement: locks the level, applies the rule, writes the level, the ledger row and the total of each shop. */
export async function applyMovement(tx: Tx, m: MovementInput): Promise<MovementResult> {
    const warehouse = await tx.warehouse.findFirst({
        // Goods of an order go back where they came from, even if the shop stopped selling from there since
        where: { id: m.warehouseId, ...(m.orderId ? { company: { shops: { some: { id: m.shopId } } } } : { shops: { some: { shopId: m.shopId } } }) },
        select: { id: true, archivedAt: true, shops: { select: { shopId: true } } },
    })
    if (!warehouse) throw new StockError("Warehouse not found", 404)
    if (warehouse.archivedAt) throw new StockError("This warehouse is archived. Restore it to change its stock.")
    // Goods can come back for a product that went to the Trash since
    const listing = await tx.shopListing.findFirst({ where: { productId: m.productId, shopId: m.shopId, ...(m.type === "RETURNED" ? {} : { deletedAt: null }) }, select: { product: { select: { name: true } } } })
    if (!listing) throw new StockError("Product not found", 404)

    const level = await lockLevel(tx, m.productId, m.warehouseId)
    const plan = planMovement(m.type, level.quantity, m.amount)
    if (!plan.ok) throw new StockError(plan.error)

    await tx.stockLevel.update({ where: { id: level.id }, data: { quantity: plan.value.after } })
    const row = await tx.stockMovement.create({
        data: {
            shopId: m.shopId,
            warehouseId: m.warehouseId,
            productId: m.productId,
            type: m.type,
            quantity: plan.value.delta,
            balanceAfter: plan.value.after,
            reasonCode: m.reasonCode ?? null,
            reason: m.reason ?? null,
            transferId: m.transferId ?? null,
            orderId: m.orderId ?? null,
        },
        select: { id: true },
    })
    const totals = await syncProductTotal(tx, m.productId)
    // Every shop that sells from this warehouse hears about it; somebody who works in two of them, once
    const told = new Set<string>()
    for (const t of totals.filter((t) => warehouse.shops.some((s) => s.shopId === t.shopId)).sort((a, b) => Number(b.shopId === m.shopId) - Number(a.shopId === m.shopId))) {
        const alert = stockAlert({
            type: m.type, productBefore: t.before, productAfter: t.after,
            levelBefore: level.quantity, levelAfter: plan.value.after, reorderPoint: level.reorderPoint,
        })
        if (alert) await notifyStock(tx, { shopId: t.shopId, alert, productName: listing.product.name, warehouseId: m.warehouseId, quantity: plan.value.after, reorderPoint: level.reorderPoint }, told)
    }
    return { movementId: row.id, delta: plan.value.delta, after: plan.value.after }
}

/** Tell the people who can edit stock that a product is low or out. Skipped when the shop's plan has no alerts. */
async function notifyStock(
    tx: Tx,
    a: { shopId: string; alert: "out" | "low"; productName: string; warehouseId: string; quantity: number; reorderPoint: number | null },
    told: Set<string>
): Promise<void> {
    const shop = await tx.shop.findUnique({ where: { id: a.shopId }, select: { companyId: true } })
    if (!shop || !(await featureAllowed(shop.companyId, "lowStockAlerts"))) return
    const recipients = ((await loadShopMembersWith(tx, [a.shopId], "product.stock.edit")).get(a.shopId) ?? []).filter((id) => !told.has(id))
    if (recipients.length === 0) return
    recipients.forEach((id) => told.add(id))
    const publicId = (await shopPublicIds(tx, [a.shopId])).get(a.shopId)
    if (!publicId) return
    if (a.alert === "out") {
        await notify(tx, recipients, notifications.stockOut({ shop: publicId, product: a.productName }))
        return
    }
    const warehouse = await tx.warehouse.findUnique({ where: { id: a.warehouseId }, select: { name: true } })
    await notify(tx, recipients, notifications.stockLow({
        shop: publicId, product: a.productName, warehouse: warehouse?.name ?? "A warehouse", quantity: a.quantity, reorderPoint: a.reorderPoint ?? 0,
    }))
}

/** Stock came in: a delivery, or opening stock. */
export const receiveStock = (tx: Tx, a: { shopId: string; productId: string; warehouseId: string; quantity: number; reasonCode?: string | null; reason?: string | null }) =>
    applyMovement(tx, { ...a, type: "RECEIVED", amount: a.quantity })

/** A manual correction: `delta` is plus or minus. */
export const adjustStock = (tx: Tx, a: { shopId: string; productId: string; warehouseId: string; delta: number; reasonCode?: string | null; reason?: string | null }) =>
    applyMovement(tx, { ...a, type: "ADJUSTED", amount: a.delta })

/** A stocktake: the quantity counted on the shelf; the ledger records the difference. */
export const countStock = (tx: Tx, a: { shopId: string; productId: string; warehouseId: string; counted: number; reasonCode?: string | null; reason?: string | null }) =>
    applyMovement(tx, { ...a, type: "COUNTED", amount: a.counted })

/** Run one of the manual kinds from a request. */
export function manualMovement(tx: Tx, type: ManualType, a: { shopId: string; productId: string; warehouseId: string; amount: number; reasonCode?: string | null; reason?: string | null }) {
    return applyMovement(tx, { ...a, type })
}

/** Move stock between two warehouses a shop sells from: two ledger rows that share a transfer id. */
export async function transferStock(
    tx: Tx,
    a: { shopId: string; productId: string; fromId: string; toId: string; quantity: number; reason?: string | null }
): Promise<{ transferId: string; from: MovementResult; to: MovementResult }> {
    const [from, to] = await Promise.all([
        tx.warehouse.findFirst({ where: { id: a.fromId, shops: { some: { shopId: a.shopId } } }, select: { id: true, companyId: true, archivedAt: true } }),
        tx.warehouse.findFirst({ where: { id: a.toId, shops: { some: { shopId: a.shopId } } }, select: { id: true, companyId: true, archivedAt: true } }),
    ])
    if (!from || !to) throw new StockError("Warehouse not found", 404)
    const check = checkTransfer({
        fromId: from.id, toId: to.id, fromCompanyId: from.companyId, toCompanyId: to.companyId,
        fromArchived: from.archivedAt !== null, toArchived: to.archivedAt !== null,
    })
    if (!check.ok) throw new StockError(check.error)

    // Lock both levels in a fixed order, so two opposite transfers cannot wait on each other
    for (const id of [from.id, to.id].sort()) await lockLevel(tx, a.productId, id)

    const transferId = randomUUID()
    const out = await applyMovement(tx, { shopId: a.shopId, productId: a.productId, warehouseId: from.id, type: "TRANSFER_OUT", amount: a.quantity, reason: a.reason, transferId })
    const inn = await applyMovement(tx, { shopId: a.shopId, productId: a.productId, warehouseId: to.id, type: "TRANSFER_IN", amount: a.quantity, reason: a.reason, transferId })
    return { transferId, from: out, to: inn }
}

/** Opening stock of a new product: goes into the default warehouse, as a RECEIVED row. */
export async function openingStock(tx: Tx, a: { shopId: string; productId: string; quantity: number }): Promise<void> {
    if (a.quantity <= 0) return
    const wh = await ensureDefaultWarehouse(tx, a.shopId)
    await receiveStock(tx, { shopId: a.shopId, productId: a.productId, warehouseId: wh.id, quantity: a.quantity, reasonCode: "OPENING_STOCK" })
}

/**
 * "Set the stock of this product to N" from the product form or the table. Only meaningful when the shop
 * has one warehouse; with several, the person must say which one (the Inventory page does that).
 */
export async function setTotalStock(tx: Tx, a: { shopId: string; productId: string; target: number }): Promise<void> {
    const live = await tx.warehouse.findMany({ where: { shops: { some: { shopId: a.shopId } }, archivedAt: null }, select: { id: true } })
    if (live.length > 1) {
        throw new StockError("This shop has several warehouses. Change the stock per warehouse from the Inventory page.")
    }
    const wh = live[0] ?? (await ensureDefaultWarehouse(tx, a.shopId))
    const level = await tx.stockLevel.findUnique({ where: { productId_warehouseId: { productId: a.productId, warehouseId: wh.id } }, select: { quantity: true } })
    if (toQty(level?.quantity) === a.target) return
    await countStock(tx, { shopId: a.shopId, productId: a.productId, warehouseId: wh.id, counted: a.target, reasonCode: "PRODUCT_EDIT" })
}

export async function setReorderPoint(tx: Tx, a: { shopId: string; productId: string; warehouseId: string; reorderPoint: number | null }): Promise<void> {
    const wh = await tx.warehouse.findFirst({ where: { id: a.warehouseId, shops: { some: { shopId: a.shopId } } }, select: { id: true } })
    if (!wh) throw new StockError("Warehouse not found", 404)
    const product = await tx.shopListing.findFirst({ where: { productId: a.productId, shopId: a.shopId, deletedAt: null }, select: { id: true } })
    if (!product) throw new StockError("Product not found", 404)
    await tx.stockLevel.upsert({
        where: { productId_warehouseId: { productId: a.productId, warehouseId: a.warehouseId } },
        create: { productId: a.productId, warehouseId: a.warehouseId, quantity: 0, reorderPoint: a.reorderPoint },
        update: { reorderPoint: a.reorderPoint },
    })
}

// ---- warehouses ------------------------------------------------------------------------------

/** A new warehouse of the company, for this shop. Other shops sell from it once somebody links them. */
export async function createWarehouse(tx: Tx, shopId: string, data: WarehouseData & { name: string; city: string }) {
    await ensureDefaultWarehouse(tx, shopId) // the first one is always the default
    const companyId = await lockCompany(tx, shopId)
    const made = await tx.warehouse.create({ data: { companyId, ...data } })
    await tx.shopWarehouse.create({ data: { shopId, warehouseId: made.id } })
    return made
}

async function ownWarehouse(tx: Tx, shopId: string, id: string) {
    const w = await tx.warehouse.findFirst({
        where: { id, shops: { some: { shopId } } },
        select: { id: true, archivedAt: true, shops: { select: { shopId: true, isDefault: true } }, _count: { select: { movements: true } } },
    })
    if (!w) throw new StockError("Warehouse not found", 404)
    return { ...w, isDefault: w.shops.some((s) => s.shopId === shopId && s.isDefault), isDefaultSomewhere: w.shops.some((s) => s.isDefault) }
}

/** The shop starts selling from a warehouse of its company: its products count the stock that is there. */
export async function linkWarehouse(tx: Tx, shopId: string, id: string): Promise<void> {
    const companyId = await lockCompany(tx, shopId)
    const w = await tx.warehouse.findFirst({ where: { id, companyId }, select: { archivedAt: true, shops: { where: { shopId }, select: { id: true } } } })
    if (!w) throw new StockError("Warehouse not found", 404)
    if (w.archivedAt) throw new StockError("Restore this warehouse before a shop sells from it")
    if (w.shops.length > 0) throw new StockError("This shop already sells from this warehouse")
    await ensureDefaultWarehouse(tx, shopId)
    await tx.shopWarehouse.create({ data: { shopId, warehouseId: id } })
    await syncShop(tx, shopId)
}

/** The shop stops selling from a warehouse other shops use. The stock stays there, for them. */
export async function unlinkWarehouse(tx: Tx, shopId: string, id: string): Promise<void> {
    await lockCompany(tx, shopId)
    const w = await ownWarehouse(tx, shopId, id)
    if (w.isDefault) throw new StockError("Make another warehouse the default first")
    if (w.shops.length === 1) throw new StockError("No other shop sells from this warehouse. Archive it instead.")
    await tx.shopWarehouse.delete({ where: { shopId_warehouseId: { shopId, warehouseId: id } } })
    await syncShop(tx, shopId)
}

export async function makeDefaultWarehouse(tx: Tx, shopId: string, id: string): Promise<void> {
    await lockCompany(tx, shopId)
    const w = await ownWarehouse(tx, shopId, id)
    const check = checkMakeDefault({ archived: w.archivedAt !== null, isDefault: w.isDefault })
    if (!check.ok) throw new StockError(check.error)
    await tx.shopWarehouse.updateMany({ where: { shopId, isDefault: true }, data: { isDefault: false } })
    await tx.shopWarehouse.update({ where: { shopId_warehouseId: { shopId, warehouseId: id } }, data: { isDefault: true } })
}

/** The default of any shop cannot go; say so when it is another shop's. */
function refuseOthersDefault(w: { isDefault: boolean; isDefaultSomewhere: boolean }): void {
    if (!w.isDefault && w.isDefaultSomewhere) throw new StockError("It is the default warehouse of another shop. Choose another default there first.")
}

export async function archiveWarehouse(tx: Tx, shopId: string, id: string): Promise<void> {
    await lockCompany(tx, shopId)
    const w = await ownWarehouse(tx, shopId, id)
    refuseOthersDefault(w)
    const sum = await tx.stockLevel.aggregate({ where: { warehouseId: id }, _sum: { quantity: true } })
    const check = checkArchive({ isDefault: w.isDefault, archived: w.archivedAt !== null, stockTotal: toQty(sum._sum.quantity) })
    if (!check.ok) {
        // Stock of a product in the Trash still counts, and the person cannot see it in the lists: say so
        const inTrash = await tx.stockLevel.aggregate({
            where: { warehouseId: id, quantity: { gt: 0 }, product: { listings: { none: { deletedAt: null, shop: { warehouses: { some: { warehouseId: id } } } } } } },
            _sum: { quantity: true },
        })
        const hidden = toQty(inTrash._sum.quantity)
        throw new StockError(hidden > 0 ? `${check.error}. ${formatQty(hidden)} of them belong to products in the Trash: restore those products and move their stock first` : check.error)
    }
    await tx.warehouse.update({ where: { id }, data: { archivedAt: new Date() } })
}

export async function restoreWarehouse(tx: Tx, shopId: string, id: string): Promise<void> {
    const w = await ownWarehouse(tx, shopId, id)
    if (w.archivedAt === null) throw new StockError("This warehouse is not archived")
    await tx.warehouse.update({ where: { id }, data: { archivedAt: null } })
}

export async function deleteWarehouse(tx: Tx, shopId: string, id: string): Promise<void> {
    await lockCompany(tx, shopId)
    const w = await ownWarehouse(tx, shopId, id)
    refuseOthersDefault(w)
    const check = checkDelete({ isDefault: w.isDefault, movementCount: w._count.movements })
    if (!check.ok) throw new StockError(check.error)
    await tx.warehouse.delete({ where: { id } })
}

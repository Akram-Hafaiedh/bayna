// lib/inventory/warehouses.ts
// Reads for the inventory screens and API: the warehouses a shop sells from with their totals, and the stock history.
// Writes are in stock-actions.ts.
import { prisma } from "@/lib/prisma"
import { toQty } from "@/lib/shared/quantity"
import type { Prisma } from "@/app/generated/prisma/client"
import type { MovementQuery } from "@/lib/inventory/movement-query"

export type WarehouseRow = {
    id: string
    name: string
    address: string | null
    city: string
    governorate: string | null
    latitude: number | null
    longitude: number | null
    locationSource: string | null
    /** The one this shop receives into and ships from */
    isDefault: boolean
    /** The other shops of the company that sell from it */
    sharedWith: string[]
    archivedAt: string | null
    /** Products with stock here, and the total number of units */
    productCount: number
    unitTotal: number
    /** Ledger rows: above 0 the warehouse can only be archived, never deleted */
    movementCount: number
}

export async function listWarehouses(shopId: string, opts: { includeArchived?: boolean } = {}): Promise<WarehouseRow[]> {
    const [links, sums] = await Promise.all([
        prisma.shopWarehouse.findMany({
            where: { shopId, ...(opts.includeArchived ? {} : { warehouse: { archivedAt: null } }) },
            orderBy: [{ isDefault: "desc" }, { warehouse: { createdAt: "asc" } }],
            select: {
                isDefault: true,
                warehouse: { include: { _count: { select: { movements: true } }, shops: { where: { shopId: { not: shopId }, shop: { deletedAt: null } }, select: { shop: { select: { name: true } } } } } },
            },
        }),
        prisma.stockLevel.groupBy({
            by: ["warehouseId"],
            // What this shop sells of it: another shop may keep other products there
            where: { warehouse: { shops: { some: { shopId } } }, quantity: { gt: 0 }, product: { listings: { some: { shopId, deletedAt: null } } } },
            _sum: { quantity: true },
            _count: { _all: true },
        }),
    ])
    const rows = links.map((l) => ({ ...l.warehouse, isDefault: l.isDefault }))
    const byId = new Map(sums.map((s) => [s.warehouseId, s]))
    return rows.map((w) => ({
        id: w.publicWarehouseId,
        name: w.name,
        address: w.address,
        city: w.city,
        governorate: w.governorate,
        latitude: w.latitude,
        longitude: w.longitude,
        locationSource: w.locationSource,
        isDefault: w.isDefault,
        sharedWith: w.shops.map((s) => s.shop.name).sort(),
        archivedAt: w.archivedAt ? w.archivedAt.toISOString() : null,
        productCount: byId.get(w.id)?._count._all ?? 0,
        unitTotal: toQty(byId.get(w.id)?._sum.quantity),
        movementCount: w._count.movements,
    }))
}

/** The shop's live warehouses for a "where from?" choice, its default first. */
export async function warehouseChoices(shopId: string): Promise<{ publicWarehouseId: string; name: string; isDefault: boolean }[]> {
    const rows = await prisma.shopWarehouse.findMany({
        where: { shopId, warehouse: { archivedAt: null } },
        orderBy: [{ isDefault: "desc" }, { warehouse: { name: "asc" } }],
        select: { isDefault: true, warehouse: { select: { publicWarehouseId: true, name: true } } },
    })
    return rows.map((r) => ({ ...r.warehouse, isDefault: r.isDefault }))
}

/** The live warehouses of the company this shop does not sell from yet. */
export async function linkableWarehouses(shopId: string): Promise<{ id: string; name: string; city: string; shops: string[] }[]> {
    const rows = await prisma.warehouse.findMany({
        where: { archivedAt: null, company: { shops: { some: { id: shopId } } }, shops: { none: { shopId } } },
        orderBy: { createdAt: "asc" },
        select: { publicWarehouseId: true, name: true, city: true, shops: { where: { shop: { deletedAt: null } }, select: { shop: { select: { name: true } } } } },
    })
    return rows.map((w) => ({ id: w.publicWarehouseId, name: w.name, city: w.city, shops: w.shops.map((s) => s.shop.name).sort() }))
}

export type MovementRow = {
    id: string
    createdAt: string
    type: string
    quantity: number
    balanceAfter: number
    reasonCode: string | null
    reason: string | null
    transferId: string | null
    orderId: string | null
    warehouse: { id: string; name: string }
    product: { id: string; name: string }
    /** Who did it; null for a change made by the system (a seed, an order) */
    by: { id: string; name: string } | null
}

export async function listMovements(shopId: string, q: MovementQuery): Promise<{ items: MovementRow[]; total: number; page: number; pageSize: number; pageCount: number }> {
    const where: Prisma.StockMovementWhereInput = {
        // Also what another shop did in a warehouse this one sells from: it changes this shop's stock too
        OR: [{ shopId }, { warehouse: { shops: { some: { shopId } } }, product: { listings: { some: { shopId } } } }],
        // the query carries public ids
        ...(q.warehouseId ? { warehouse: { publicWarehouseId: q.warehouseId } } : {}),
        ...(q.productId ? { product: { publicProductId: q.productId } } : {}),
        ...(q.type ? { type: q.type } : {}),
        ...(q.reasonCode ? { reasonCode: q.reasonCode } : {}),
        ...(q.from || q.to ? { createdAt: { ...(q.from ? { gte: q.from } : {}), ...(q.to ? { lt: q.to } : {}) } } : {}),
    }
    const total = await prisma.stockMovement.count({ where })
    const pageCount = Math.max(1, Math.ceil(total / q.pageSize))
    const page = Math.min(q.page, pageCount)
    const rows = await prisma.stockMovement.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * q.pageSize,
        take: q.pageSize,
        include: { warehouse: { select: { publicWarehouseId: true, name: true } }, product: { select: { publicProductId: true, name: true } } },
    })
    const userIds = [...new Set(rows.map((r) => r.createdById).filter((x): x is string => !!x))]
    const users = userIds.length ? await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, publicUserId: true, name: true, email: true } }) : []
    const who = new Map(users.map((u) => [u.id, u]))
    return {
        items: rows.map((r) => {
            const u = r.createdById ? who.get(r.createdById) : undefined
            return {
                id: r.id,
                createdAt: r.createdAt.toISOString(),
                type: r.type,
                quantity: toQty(r.quantity),
                balanceAfter: toQty(r.balanceAfter),
                reasonCode: r.reasonCode,
                reason: r.reason,
                transferId: r.transferId,
                orderId: r.orderId,
                warehouse: { id: r.warehouse.publicWarehouseId, name: r.warehouse.name },
                product: { id: r.product.publicProductId, name: r.product.name },
                by: u ? { id: u.publicUserId, name: u.name ?? u.email } : null,
            }
        }),
        total,
        page,
        pageSize: q.pageSize,
        pageCount,
    }
}

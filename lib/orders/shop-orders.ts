// lib/orders/shop-orders.ts
// Reads for the shop's orders board: the list, the tab counts and the side panel. A shop only ever sees
// its own slice (OrderShop) of an order. The pages check order.request.view_all before calling these.
import { prisma } from "@/lib/prisma"
import { roundQty, toQty } from "@/lib/shared/quantity"
import type { Prisma } from "@/app/generated/prisma/client"
import { timeAgo } from "@/lib/shared/time-ago"
import { orderNumberOf, periodStart, statusesOfTab, type OrderFilters } from "./order-filters"
import { shownStatus, type OrderShopStatusValue } from "./order-status"

export type OrderRow = {
    id: string
    number: number
    buyer: string
    items: number
    fulfilment: "PICKUP" | "DELIVERY"
    subtotalHt: number
    taxTotal: number
    totalTtc: number
    status: OrderShopStatusValue
    /** Still REQUESTED, but the time to answer has passed: it can no longer be accepted */
    lapsed: boolean
    age: string
}

const isLapsed = (s: { status: OrderShopStatusValue; expiresAt: Date | null }, now: Date) =>
    s.status !== shownStatus(s.status, s.expiresAt, now)

export async function listShopOrders(shopId: string, f: OrderFilters) {
    const now = new Date()
    const statuses = statusesOfTab(f.status)
    const since = periodStart(f.period, now)
    const number = orderNumberOf(f.q)
    const contains = { contains: f.q, mode: "insensitive" } as const

    const where: Prisma.OrderShopWhereInput = {
        shopId,
        ...(statuses ? { status: { in: statuses } } : {}),
        ...(f.fulfilment ? { fulfilment: f.fulfilment } : {}),
        ...(since ? { createdAt: { gte: since } } : {}),
        ...(f.q
            ? {
                  OR: [
                      ...(number !== null ? [{ order: { orderNumber: number } }] : []),
                      { order: { publicOrderId: contains } },
                      { order: { buyerName: contains } },
                      { order: { buyerCompanyName: contains } },
                      { order: { buyerPhone: contains } },
                      { items: { some: { productName: contains } } },
                  ],
              }
            : {}),
    }

    const total = await prisma.orderShop.count({ where })
    const pageCount = Math.max(1, Math.ceil(total / f.pageSize))
    const page = Math.min(f.page, pageCount)
    const slices = await prisma.orderShop.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * f.pageSize,
        take: f.pageSize,
        select: {
            publicOrderShopId: true,
            status: true,
            fulfilment: true,
            subtotalHt: true,
            taxTotal: true,
            totalTtc: true,
            createdAt: true,
            expiresAt: true,
            order: { select: { orderNumber: true, buyerName: true, buyerCompanyName: true } },
            _count: { select: { items: true } },
        },
    })

    const items: OrderRow[] = slices.map((s) => ({
        id: s.publicOrderShopId,
        number: s.order.orderNumber,
        buyer: s.order.buyerCompanyName ?? s.order.buyerName,
        items: s._count.items,
        fulfilment: s.fulfilment,
        subtotalHt: Number(s.subtotalHt),
        taxTotal: Number(s.taxTotal),
        totalTtc: Number(s.totalTtc),
        status: s.status,
        lapsed: isLapsed(s, now),
        age: timeAgo(s.createdAt, now),
    }))
    return { items, total, page, pageCount }
}

/** How many orders the shop has in each status (absent = none). */
export async function shopOrderCounts(shopId: string): Promise<Partial<Record<OrderShopStatusValue, number>>> {
    const rows = await prisma.orderShop.groupBy({ by: ["status"], where: { shopId }, _count: { _all: true } })
    return Object.fromEntries(rows.map((r) => [r.status, r._count._all]))
}

/** One order for the side panel, with the stock on hand of each line; null when it is not this shop's. */
export async function getOrderPanel(shopId: string, publicOrderShopId: string) {
    const s = await prisma.orderShop.findFirst({
        where: { publicOrderShopId, shopId },
        select: {
            publicOrderShopId: true,
            status: true,
            fulfilment: true,
            subtotalHt: true,
            taxTotal: true,
            deliveryFee: true,
            totalTtc: true,
            expiresAt: true,
            order: {
                select: {
                    orderNumber: true, buyerName: true, buyerCompanyName: true, buyerPhone: true, buyerNote: true,
                    deliveryAddress: true, deliveryCity: true, deliveryGovernorate: true,
                },
            },
            items: {
                orderBy: { createdAt: "asc" },
                select: { id: true, productId: true, productName: true, unit: true, quantity: true, packName: true, packSize: true, lineTotalTtc: true },
            },
            history: {
                orderBy: { createdAt: "asc" },
                select: { id: true, toStatus: true, actor: true, note: true, createdAt: true },
            },
        },
    })
    if (!s) return null

    const productIds = s.items.flatMap((i) => (i.productId ? [i.productId] : []))
    const levels = productIds.length
        ? await prisma.stockLevel.groupBy({
              by: ["productId"],
              where: { productId: { in: productIds }, warehouse: { shops: { some: { shopId } }, archivedAt: null } },
              _sum: { quantity: true },
          })
        : []
    const stock = new Map(levels.map((l) => [l.productId, toQty(l._sum.quantity)]))
    const now = new Date()

    return {
        id: s.publicOrderShopId,
        number: s.order.orderNumber,
        status: s.status,
        lapsed: isLapsed(s, now),
        expiresAt: s.expiresAt,
        fulfilment: s.fulfilment,
        buyer: s.order.buyerCompanyName ?? s.order.buyerName,
        phone: s.order.buyerPhone,
        note: s.order.buyerNote,
        deliverTo: [s.order.deliveryAddress, s.order.deliveryCity, s.order.deliveryGovernorate].filter(Boolean).join(", "),
        subtotalHt: Number(s.subtotalHt),
        taxTotal: Number(s.taxTotal),
        deliveryFee: Number(s.deliveryFee),
        totalTtc: Number(s.totalTtc),
        items: s.items.map((i) => ({
            id: i.id,
            name: i.productName,
            quantity: toQty(i.quantity),
            unit: i.unit,
            pack: i.packName ? { name: i.packName, size: toQty(i.packSize) } : null,
            /** In the product's own unit: what accepting takes out of stock */
            stockNeeded: roundQty(toQty(i.quantity) * toQty(i.packSize)),
            totalTtc: Number(i.lineTotalTtc),
            /** null when the product no longer exists, so there is nothing to compare with */
            inStock: i.productId ? (stock.get(i.productId) ?? 0) : null,
        })),
        history: s.history,
    }
}

export type OrderPanelData = NonNullable<Awaited<ReturnType<typeof getOrderPanel>>>

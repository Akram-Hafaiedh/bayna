// lib/orders/order-lock.ts
// Every change to an order starts with lockOrderOf: two people acting on the same order, even in different shops,
// then take turns, and the second one sees what the first one did.
import type { Tx } from "@/lib/audit/run"
import { deriveOrderStatus } from "./order-status"

/** Holds the order this part belongs to until the transaction ends. Call it before reading the part. */
export async function lockOrderOf(tx: Tx, orderShopId: string): Promise<void> {
    await tx.$queryRaw`
        SELECT o.id FROM "Order" o JOIN "OrderShop" s ON s."orderId" = o.id
        WHERE s.id = ${orderShopId} FOR NO KEY UPDATE OF o`
}

/** The order's status is derived from its parts every time one moves. Needs the lock above. */
export async function recomputeOrder(tx: Tx, orderId: string): Promise<void> {
    const slices = await tx.orderShop.findMany({ where: { orderId }, select: { status: true } })
    await tx.order.update({ where: { id: orderId }, data: { status: deriveOrderStatus(slices.map((s) => s.status)) } })
}

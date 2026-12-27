// lib/orders/expire-orders.ts
// Writes down that a request ran out of time. There is no scheduled job: it runs when the shop opens its overview or
// its orders, and before any move on an order. Until then the screens already show it as expired (shownStatus, stillWaiting).
import { prisma } from "@/lib/prisma"
import { withAudit } from "@/lib/audit/run"
import { lockOrderOf, recomputeOrder } from "./order-lock"

/** Expires the late requests of one shop or one order, in transactions of their own, so a refused move cannot undo it. */
export async function expireLateRequests(of: { shopId: string } | { orderId: string }): Promise<number> {
    const late = { ...of, status: "REQUESTED", expiresAt: { lt: new Date() } } as const
    const parts = await prisma.orderShop.findMany({ where: late, select: { id: true, orderId: true }, take: 100 })
    let expired = 0
    for (const part of parts) {
        expired += await withAudit({ actorId: null, source: "SYSTEM" }, async (tx) => {
            await lockOrderOf(tx, part.id)
            // Somebody may have answered while we waited for the lock
            const { count } = await tx.orderShop.updateMany({ where: { ...late, id: part.id }, data: { status: "EXPIRED" } })
            if (count === 0) return 0
            await tx.orderStatusHistory.create({
                data: { orderShopId: part.id, fromStatus: "REQUESTED", toStatus: "EXPIRED", actor: "SYSTEM", customerVisible: true },
            })
            await recomputeOrder(tx, part.orderId)
            return count
        })
    }
    return expired
}

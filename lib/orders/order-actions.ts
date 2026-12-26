// lib/orders/order-actions.ts
// One move of one shop's slice through its life (lib/orders/order-status.ts has the rules). The
// route checks who may act and with which permission; this file applies the move, its stock effect
// and the history row in one transaction, then recomputes the whole order's status.
//
//   await withAudit(guard.actor, (tx) => applyOrderMove(tx, { orderShopId, action: "accept", actor: "SHOP", warehouseId }))
import type { Tx } from "@/lib/audit/run"
import { applyMovement, ensureDefaultWarehouse, StockError } from "@/lib/inventory/stock-actions"
import { actionsFor, deriveOrderStatus, moveFor, type OrderAction, type OrderActorValue, type OrderShopStatusValue } from "./order-status"
import { OrderError } from "./create-order"
import { notify, notifications } from "@/lib/notifications"
import { loadShopMembersWith } from "@/lib/access/members"

export { actionsFor }
export type { OrderAction, OrderActorValue }

const STOCK_MOVEMENT = { take: "SOLD", restore: "RETURNED" } as const

/** Move one slice. `orderShopId` is the internal id (routes resolve the public one first). */
export async function applyOrderMove(
    tx: Tx,
    a: {
        orderShopId: string
        action: OrderAction
        actor: OrderActorValue
        /** The internal user id of who acted (audit columns come from withAudit; this picks the note target) */
        userId?: string | null
        note?: string | null
        /** Warehouse the stock comes from / goes back to; defaults to the shop's default warehouse */
        warehouseId?: string | null
    }
) {
    const slice = await tx.orderShop.findUnique({
        where: { id: a.orderShopId },
        include: {
            order: { select: { id: true, publicOrderId: true, orderNumber: true, buyerId: true } },
            shop: { select: { id: true, publicShopId: true, name: true } },
            items: { select: { id: true, productId: true, productName: true, quantity: true } },
        },
    })
    if (!slice) throw new OrderError("Order not found", 404)

    // Lazy expiry: a request the shop never answered is expired the first time anyone looks at it
    let from: OrderShopStatusValue = slice.status
    if (from === "REQUESTED" && slice.expiresAt && slice.expiresAt < new Date()) {
        await tx.orderShop.update({ where: { id: slice.id }, data: { status: "EXPIRED" } })
        await tx.orderStatusHistory.create({
            data: { orderShopId: slice.id, fromStatus: "REQUESTED", toStatus: "EXPIRED", actor: "SYSTEM", customerVisible: true },
        })
        await recomputeOrder(tx, slice.orderId)
        throw new OrderError("This request expired: the shop did not answer in time", 409)
    }

    const move = moveFor(a.action, from, a.actor)
    if (!move) throw new OrderError(`Cannot ${a.action} an order that is ${from.toLowerCase()}`, 409)

    // Stock: accepting takes it from a warehouse, cancelling an accepted slice puts it back
    let warehouseId = slice.warehouseId
    if (move.stock === "take") {
        const wh = a.warehouseId
            ? await tx.warehouse.findFirst({ where: { id: a.warehouseId, shopId: slice.shopId, archivedAt: null }, select: { id: true } })
            : await ensureDefaultWarehouse(tx, slice.shopId)
        if (!wh) throw new StockError("Warehouse not found", 404)
        warehouseId = wh.id
        for (const item of slice.items) {
            if (!item.productId) continue
            try {
                await applyMovement(tx, {
                    shopId: slice.shopId, productId: item.productId, warehouseId: wh.id,
                    type: "SOLD", amount: item.quantity, orderId: slice.order.id,
                })
            } catch (e) {
                if (e instanceof StockError) throw new OrderError(`${item.productName}: ${e.message}`, 409)
                throw e
            }
        }
    } else if (move.stock === "restore") {
        if (!slice.warehouseId) throw new OrderError("This slice holds no warehouse to restore stock to", 409)
        for (const item of slice.items) {
            if (!item.productId) continue
            await applyMovement(tx, {
                shopId: slice.shopId, productId: item.productId, warehouseId: slice.warehouseId,
                type: "RETURNED", amount: item.quantity, orderId: slice.order.id,
            })
        }
    }

    const now = new Date()
    await tx.orderShop.update({
        where: { id: slice.id },
        data: {
            status: move.to,
            warehouseId,
            ...(move.to === "ACCEPTED" || move.to === "DECLINED" ? { respondedAt: now } : {}),
            ...(move.to === "COMPLETED" ? { completedAt: now } : {}),
        },
    })
    await tx.orderStatusHistory.create({
        data: {
            orderShopId: slice.id, fromStatus: from, toStatus: move.to,
            actor: a.actor, note: a.note?.trim() || null, customerVisible: true,
        },
    })
    await recomputeOrder(tx, slice.orderId)

    // Tell the buyer when their slice moves forward or is refused
    if (a.actor === "SHOP" || a.actor === "PLATFORM") {
        const msg =
            move.to === "ACCEPTED" ? notifications.orderAccepted
            : move.to === "DECLINED" ? notifications.orderDeclined
            : move.to === "READY" ? notifications.orderReady
            : move.to === "COMPLETED" ? notifications.orderCompleted
            : null
        if (msg) await notify(tx, slice.order.buyerId, msg({ order: slice.order.publicOrderId, number: slice.order.orderNumber, shop: slice.shop.name }))
    }

    // Tell the shop when the buyer pulls out, so nobody prepares an order that is gone
    if (a.actor === "BUYER" && move.to === "CANCELLED") {
        const members = await loadShopMembersWith(tx, [slice.shopId], "order.request.accept")
        await notify(tx, members.get(slice.shopId) ?? [], notifications.orderCancelled({ shop: slice.shop.publicShopId, number: slice.order.orderNumber }))
    }

    return slice
}

/** The order's status is derived from its slices every time one moves. */
async function recomputeOrder(tx: Tx, orderId: string) {
    const slices = await tx.orderShop.findMany({ where: { orderId }, select: { status: true } })
    const status = deriveOrderStatus(slices.map((s) => s.status))
    await tx.order.update({ where: { id: orderId }, data: { status } })
}

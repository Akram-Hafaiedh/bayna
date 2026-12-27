// lib/orders/order-status.ts
// The life of an order. Pure (unit tested); the routes and pages ask this file what is allowed.
//
// An order is split into one slice per shop ("OrderShop"). Each shop answers its own slice, so the moves below
// are about ONE slice. The status of the whole order is worked out from its slices (deriveOrderStatus).
//
//   REQUESTED  sent to the shop, waiting for its answer (no stock is held)
//   ACCEPTED   the shop said yes: stock is taken from a warehouse
//   PREPARING  the shop is getting it ready
//   READY      ready for pickup, or out for delivery
//   COMPLETED  handed over
//   CANCELLED  cancelled after being sent        DECLINED  the shop said no
//   EXPIRED    the shop did not answer in time   DISPUTED  a problem was raised; the platform team resolves it
//
// Stock rule: nothing is held while REQUESTED. Accepting takes the stock, and cancelling from an accepted state
// gives it back. Stock of a disputed slice is settled by the platform team with a manual stock adjustment, so
// the moves out of DISPUTED have no automatic effect.

import type { StatusTone } from "@/lib/shops/shop-status"

export const ORDER_SHOP_STATUSES = [
    "REQUESTED", "ACCEPTED", "PREPARING", "READY", "COMPLETED", "CANCELLED", "DECLINED", "EXPIRED", "DISPUTED",
] as const
export type OrderShopStatusValue = (typeof ORDER_SHOP_STATUSES)[number]

export const ORDER_STATUSES = ["OPEN", "CONFIRMED", "COMPLETED", "CANCELLED", "EXPIRED", "DISPUTED"] as const
export type OrderStatusValue = (typeof ORDER_STATUSES)[number]

export const ORDER_ACTORS = ["BUYER", "SHOP", "PLATFORM", "SYSTEM"] as const
export type OrderActorValue = (typeof ORDER_ACTORS)[number]

export const ORDER_SHOP_STATUS_LABEL: Record<OrderShopStatusValue, string> = {
    REQUESTED: "Waiting for the shop",
    ACCEPTED: "Accepted",
    PREPARING: "Being prepared",
    READY: "Ready",
    COMPLETED: "Completed",
    CANCELLED: "Cancelled",
    DECLINED: "Declined",
    EXPIRED: "No answer",
    DISPUTED: "In dispute",
}

export const ORDER_SHOP_STATUS_TONE: Record<OrderShopStatusValue, StatusTone> = {
    REQUESTED: "amber",
    ACCEPTED: "green",
    PREPARING: "green",
    READY: "green",
    COMPLETED: "zinc",
    CANCELLED: "zinc",
    DECLINED: "red",
    EXPIRED: "zinc",
    DISPUTED: "red",
}

export const ORDER_STATUS_LABEL: Record<OrderStatusValue, string> = {
    OPEN: "Waiting for shops",
    CONFIRMED: "Confirmed",
    COMPLETED: "Completed",
    CANCELLED: "Cancelled",
    EXPIRED: "No answer",
    DISPUTED: "In dispute",
}

export const ORDER_STATUS_TONE: Record<OrderStatusValue, StatusTone> = {
    OPEN: "amber",
    CONFIRMED: "green",
    COMPLETED: "zinc",
    CANCELLED: "zinc",
    EXPIRED: "zinc",
    DISPUTED: "red",
}

export const isOrderShopStatus = (v: unknown): v is OrderShopStatusValue =>
    typeof v === "string" && (ORDER_SHOP_STATUSES as readonly string[]).includes(v)

// A slice in one of these statuses will never change again (a completed one can still be disputed).
export const TERMINAL_SHOP_STATUSES = ["CANCELLED", "DECLINED", "EXPIRED"] as const satisfies readonly OrderShopStatusValue[]
export const isDeadSlice = (s: OrderShopStatusValue) => (TERMINAL_SHOP_STATUSES as readonly string[]).includes(s)

/**
 * The status to show. A request the shop did not answer in time stays REQUESTED in the database until someone
 * acts on it (order-actions.ts), but for the people looking at it, it is over.
 */
export function shownStatus(status: OrderShopStatusValue, expiresAt: Date | null, now: Date): OrderShopStatusValue {
    return status === "REQUESTED" && expiresAt !== null && expiresAt < now ? "EXPIRED" : status
}

/** Database filter: requests the shop can still answer. A late one is not waiting any more, even before it is saved as expired. */
export const stillWaiting = (now = new Date()) => ({ status: "REQUESTED" as const, OR: [{ expiresAt: null }, { expiresAt: { gte: now } }] })

/** The parts an order's total is made of: a cancelled, declined or unanswered part is not paid for. When every part is dead, all of them. */
export function countedParts<T>(parts: T[], statusOf: (part: T) => OrderShopStatusValue): T[] {
    const live = parts.filter((p) => !isDeadSlice(statusOf(p)))
    return live.length > 0 ? live : parts
}

/** What normally still has to happen to a slice, for the buyer's progress list. "Preparing" is optional for shops. */
export function stepsAhead(status: OrderShopStatusValue): OrderShopStatusValue[] {
    if (status === "REQUESTED") return ["ACCEPTED", "READY", "COMPLETED"]
    if (status === "ACCEPTED" || status === "PREPARING") return ["READY", "COMPLETED"]
    return status === "READY" ? ["COMPLETED"] : []
}

// Statuses in which the slice holds stock taken from a warehouse.
export const STOCK_HELD_STATUSES = ["ACCEPTED", "PREPARING", "READY"] as const satisfies readonly OrderShopStatusValue[]

export type OrderAction = "accept" | "decline" | "start" | "ready" | "complete" | "cancel" | "dispute" | "expire" | "resolve"

// What a move does to stock: "take" removes it from a warehouse, "restore" puts it back, "none" leaves it alone.
export type StockEffect = "take" | "restore" | "none"

export type OrderMove = {
    action: OrderAction
    from: OrderShopStatusValue
    to: OrderShopStatusValue
    actor: OrderActorValue
    label: string
    stock: StockEffect
}

export const ORDER_MOVES: readonly OrderMove[] = [
    // The shop
    { action: "accept", from: "REQUESTED", to: "ACCEPTED", actor: "SHOP", label: "Accept", stock: "take" },
    { action: "decline", from: "REQUESTED", to: "DECLINED", actor: "SHOP", label: "Decline", stock: "none" },
    { action: "start", from: "ACCEPTED", to: "PREPARING", actor: "SHOP", label: "Start preparing", stock: "none" },
    { action: "ready", from: "ACCEPTED", to: "READY", actor: "SHOP", label: "Mark ready", stock: "none" },
    { action: "ready", from: "PREPARING", to: "READY", actor: "SHOP", label: "Mark ready", stock: "none" },
    { action: "complete", from: "READY", to: "COMPLETED", actor: "SHOP", label: "Mark handed over", stock: "none" },
    { action: "cancel", from: "ACCEPTED", to: "CANCELLED", actor: "SHOP", label: "Cancel", stock: "restore" },
    { action: "cancel", from: "PREPARING", to: "CANCELLED", actor: "SHOP", label: "Cancel", stock: "restore" },
    { action: "cancel", from: "READY", to: "CANCELLED", actor: "SHOP", label: "Cancel", stock: "restore" },

    // The buyer
    { action: "cancel", from: "REQUESTED", to: "CANCELLED", actor: "BUYER", label: "Cancel", stock: "none" },
    { action: "cancel", from: "ACCEPTED", to: "CANCELLED", actor: "BUYER", label: "Cancel", stock: "restore" },
    { action: "dispute", from: "ACCEPTED", to: "DISPUTED", actor: "BUYER", label: "Report a problem", stock: "none" },
    { action: "dispute", from: "PREPARING", to: "DISPUTED", actor: "BUYER", label: "Report a problem", stock: "none" },
    { action: "dispute", from: "READY", to: "DISPUTED", actor: "BUYER", label: "Report a problem", stock: "none" },
    { action: "dispute", from: "COMPLETED", to: "DISPUTED", actor: "BUYER", label: "Report a problem", stock: "none" },

    // Timers
    { action: "expire", from: "REQUESTED", to: "EXPIRED", actor: "SYSTEM", label: "Expire", stock: "none" },

    // The platform team
    { action: "cancel", from: "REQUESTED", to: "CANCELLED", actor: "PLATFORM", label: "Cancel", stock: "none" },
    { action: "cancel", from: "ACCEPTED", to: "CANCELLED", actor: "PLATFORM", label: "Cancel", stock: "restore" },
    { action: "cancel", from: "PREPARING", to: "CANCELLED", actor: "PLATFORM", label: "Cancel", stock: "restore" },
    { action: "cancel", from: "READY", to: "CANCELLED", actor: "PLATFORM", label: "Cancel", stock: "restore" },
    { action: "cancel", from: "DISPUTED", to: "CANCELLED", actor: "PLATFORM", label: "Cancel (refund agreed)", stock: "none" },
    { action: "resolve", from: "DISPUTED", to: "COMPLETED", actor: "PLATFORM", label: "Resolve", stock: "none" },
]

// The move `actor` makes with `action` from `from`, or null when it is not allowed.
export function moveFor(action: OrderAction, from: OrderShopStatusValue, actor: OrderActorValue): OrderMove | null {
    return ORDER_MOVES.find((m) => m.action === action && m.from === from && m.actor === actor) ?? null
}

// Every move `actor` can make from `from` (what the screen shows as buttons).
export function actionsFor(from: OrderShopStatusValue, actor: OrderActorValue): OrderMove[] {
    return ORDER_MOVES.filter((m) => m.from === from && m.actor === actor)
}

// The status of the whole order, from its slices. Refused, expired and cancelled slices are "dead" and do not
// count against the others: accepted in one shop and cancelled in the other means the order is CONFIRMED.
export function deriveOrderStatus(slices: readonly OrderShopStatusValue[]): OrderStatusValue {
    if (slices.length === 0) throw new Error("An order has at least one shop")
    const live = slices.filter((s) => !isDeadSlice(s))
    if (live.length === 0) return slices.every((s) => s === "EXPIRED") ? "EXPIRED" : "CANCELLED"
    if (live.includes("DISPUTED")) return "DISPUTED"
    if (live.every((s) => s === "COMPLETED")) return "COMPLETED"
    if (live.includes("REQUESTED")) return "OPEN"
    return "CONFIRMED"
}

// "2 of 3 shops accepted": how many slices have been accepted (or gone further) out of how many were sent.
export function countSlices(slices: readonly OrderShopStatusValue[]) {
    const answered = slices.filter((s) => s !== "REQUESTED").length
    const accepted = slices.filter((s) => !isDeadSlice(s) && s !== "REQUESTED").length
    return { total: slices.length, answered, accepted, refused: slices.filter(isDeadSlice).length }
}

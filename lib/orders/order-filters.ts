// lib/orders/order-filters.ts
// Pure (no database) helpers for the shop's orders board: filter types, URL parsing and URL building.
// Safe to import from server AND client components.
import { isOrderShopStatus, TERMINAL_SHOP_STATUSES, type OrderShopStatusValue } from "./order-status"

export const ORDER_PAGE_SIZES = [25, 50, 100] as const
export const DEFAULT_ORDER_PAGE_SIZE = 50
export const ORDER_PERIODS = ["all", "today", "7d", "30d"] as const

export type OrderPeriod = (typeof ORDER_PERIODS)[number]
export type OrderFulfilment = "PICKUP" | "DELIVERY"
/** "" = every order. CANCELLED also covers declined and unanswered orders: one "it did not happen" tab */
export type OrderTab = "" | OrderShopStatusValue

export type OrderFilters = {
    q: string
    status: OrderTab
    fulfilment: OrderFulfilment | null
    period: OrderPeriod
    page: number
    pageSize: number
}

type RawParams = Record<string, string | string[] | undefined>

function pick(raw: RawParams, key: string): string | undefined {
    const v = raw[key]
    return Array.isArray(v) ? v[0] : v
}

function toPositiveInt(value: string | undefined, fallback: number): number {
    const n = Number.parseInt(value ?? "", 10)
    return Number.isFinite(n) && n > 0 ? n : fallback
}

export function parseOrderFilters(raw: RawParams): OrderFilters {
    const status = pick(raw, "status")
    const fulfilment = pick(raw, "fulfilment")
    const period = pick(raw, "period") as OrderPeriod
    const pageSize = toPositiveInt(pick(raw, "pageSize"), DEFAULT_ORDER_PAGE_SIZE)
    return {
        q: (pick(raw, "q") ?? "").trim().slice(0, 100),
        status: isOrderShopStatus(status) ? status : "",
        fulfilment: fulfilment === "PICKUP" || fulfilment === "DELIVERY" ? fulfilment : null,
        period: ORDER_PERIODS.includes(period) ? period : "all",
        page: toPositiveInt(pick(raw, "page"), 1),
        pageSize: (ORDER_PAGE_SIZES as readonly number[]).includes(pageSize) ? pageSize : DEFAULT_ORDER_PAGE_SIZE,
    }
}

/** Only the query, like buildProductsHref. Changing anything except `page` goes back to page 1. */
export function buildOrdersHref(current: OrderFilters, overrides: Partial<OrderFilters> = {}, orderId?: string): string {
    const next: OrderFilters = { ...current, ...overrides }
    if (!("page" in overrides) && Object.keys(overrides).length > 0) next.page = 1

    const p = new URLSearchParams()
    if (next.q) p.set("q", next.q)
    if (next.status) p.set("status", next.status)
    if (next.fulfilment) p.set("fulfilment", next.fulfilment)
    if (next.period !== "all") p.set("period", next.period)
    if (next.page > 1) p.set("page", String(next.page))
    if (next.pageSize !== DEFAULT_ORDER_PAGE_SIZE) p.set("pageSize", String(next.pageSize))
    if (orderId) p.set("order", orderId)
    return `?${p.toString()}`
}

/** The status tab is not a filter to clear: it has its own row of links. */
export function hasOrderFilters(f: OrderFilters): boolean {
    return Boolean(f.q || f.fulfilment || f.period !== "all")
}

/** The statuses a tab shows, or null for all of them. */
export function statusesOfTab(tab: OrderTab): OrderShopStatusValue[] | null {
    if (!tab) return null
    return tab === "CANCELLED" ? [...TERMINAL_SHOP_STATUSES] : [tab]
}

/** "1042" or "#1042" is an order number; null for anything else (or a number too large for the column). */
export function orderNumberOf(q: string): number | null {
    const m = /^#?(\d{1,10})$/.exec(q.trim())
    if (!m) return null
    const n = Number(m[1])
    return n <= 2147483647 ? n : null
}

/** The oldest creation date a period includes. Tunisia is UTC+1 all year, so "today" starts at 23:00 UTC. */
export function periodStart(period: OrderPeriod, now: Date): Date | null {
    if (period === "all") return null
    const day = 24 * 60 * 60 * 1000
    if (period === "today") {
        const offset = 60 * 60 * 1000
        return new Date(Math.floor((now.getTime() + offset) / day) * day - offset)
    }
    return new Date(now.getTime() - (period === "7d" ? 7 : 30) * day)
}

/** "Expires in 5 h", "Expires in 20 min", "Expires in 2 days", or "Expired". */
export function expiryLabel(expiresAt: Date, now: Date): string {
    const minutes = Math.ceil((expiresAt.getTime() - now.getTime()) / 60000)
    if (minutes <= 0) return "Expired"
    if (minutes < 60) return `Expires in ${minutes} min`
    const hours = Math.floor(minutes / 60)
    if (hours < 48) return `Expires in ${hours} h`
    return `Expires in ${Math.floor(hours / 24)} days`
}

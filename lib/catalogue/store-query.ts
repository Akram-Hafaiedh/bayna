// lib/catalogue/store-query.ts
// Pure (no database) helpers for one shop's public page: its address, and the filters kept in the URL.

export const STORE_PAGE_SIZE = 24
export const STORE_SORTS = ["name", "price_asc", "price_desc", "newest"] as const
export type StoreSort = (typeof STORE_SORTS)[number]

export type StoreQuery = { q: string; category: string | null; sort: StoreSort; page: number }

type RawParams = Record<string, string | string[] | undefined>

/** The public page of a shop. (/shop/... is the shop's own back office.) */
export const storePath = (publicShopId: string) => `/stores/${encodeURIComponent(publicShopId)}`

function pick(raw: RawParams, key: string): string {
    const v = raw[key]
    return ((Array.isArray(v) ? v[0] : v) ?? "").trim()
}

export function parseStoreQuery(raw: RawParams): StoreQuery {
    const sort = pick(raw, "sort") as StoreSort
    const page = Number.parseInt(pick(raw, "page"), 10)
    return {
        q: pick(raw, "q").slice(0, 100),
        category: pick(raw, "category").slice(0, 100) || null,
        sort: STORE_SORTS.includes(sort) ? sort : "name",
        page: Number.isFinite(page) && page > 0 ? Math.min(page, 100_000) : 1,
    }
}

/** Changing anything except `page` goes back to page 1. */
export function storeHref(publicShopId: string, current: StoreQuery, overrides: Partial<StoreQuery> = {}): string {
    const next: StoreQuery = { ...current, page: 1, ...overrides }
    const p = new URLSearchParams()
    if (next.q) p.set("q", next.q)
    if (next.category) p.set("category", next.category)
    if (next.sort !== "name") p.set("sort", next.sort)
    if (next.page > 1) p.set("page", String(next.page))
    const qs = p.toString()
    return `${storePath(publicShopId)}${qs ? `?${qs}` : ""}`
}

type CategoryNode = { id: string; parentId: string | null }

/** For every category, the ids from its top-level one down to itself. A missing parent or a loop ends the climb. */
export function pathOfEach(categories: readonly CategoryNode[]): Map<string, string[]> {
    const parent = new Map(categories.map((c) => [c.id, c.parentId]))
    const paths = new Map<string, string[]>()
    for (const c of categories) {
        const path = [c.id]
        for (let up = c.parentId; up && parent.has(up) && !path.includes(up); up = parent.get(up) ?? null) path.unshift(up)
        paths.set(c.id, path)
    }
    return paths
}

/**
 * The categories worth offering as filters: the first level where the shop's products differ.
 * A shop selling only construction materials gets "Cement", "Steel"..., not the one category they all share.
 */
export function filterCategories(paths: readonly string[][]): Set<string> {
    let depth = 0
    while (paths.length > 0 && paths.every((p) => p.length > depth + 1 && p[depth] === paths[0][depth])) depth++
    const found = new Set(paths.map((p) => p[Math.min(depth, p.length - 1)]))
    return found.size > 1 ? found : new Set()
}

export type StockLevel = "out" | "low" | "ok"

/** Buyers see the exact number only when little is left. */
export function stockLevel(stock: number): StockLevel {
    return stock <= 0 ? "out" : stock <= 10 ? "low" : "ok"
}

/** Digits only, with Tunisia's country code when the number is a local one: what wa.me links need. */
export function whatsappNumber(raw: string): string | null {
    const digits = raw.replace(/\D/g, "").replace(/^00/, "")
    if (digits.length === 8) return `216${digits}`
    return digits.length > 8 && digits.length <= 15 ? digits : null
}

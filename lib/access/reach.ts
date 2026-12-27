// lib/access/reach.ts
// Which shops can a person work in? Their own shop-level assignments, plus every shop of each
// company they hold a company-level assignment for. Pure (unit tested).
import { isLive, type AssignmentInput } from "./evaluate"

/**
 * @param shopsByCompany company id -> ids of that company's live shops
 * @returns distinct shop ids, sorted
 */
export function reachableShopIds(
    assignments: readonly AssignmentInput[],
    shopsByCompany: Readonly<Record<string, readonly string[]>>,
    now: Date = new Date()
): string[] {
    const ids = new Set<string>()
    for (const a of assignments) {
        if (!isLive(a, now)) continue
        if (a.scope === "SHOP" && a.shopId) ids.add(a.shopId)
        if (a.scope === "COMPANY" && a.companyId) {
            for (const shop of shopsByCompany[a.companyId] ?? []) ids.add(shop)
        }
    }
    return [...ids].sort()
}

/** Ids of the companies the person holds a live company-level assignment for, sorted. */
export function reachableCompanyIds(assignments: readonly AssignmentInput[], now: Date = new Date()): string[] {
    const ids = new Set<string>()
    for (const a of assignments) {
        if (isLive(a, now) && a.scope === "COMPANY" && a.companyId) ids.add(a.companyId)
    }
    return [...ids].sort()
}

// lib/access/active-company.ts
// Which company the Company area is showing, for a person who belongs to several. Pure (unit tested).
//
// Like the active shop, the choice is remembered in a cookie that is only a hint: it is checked
// against the companies the person really holds a company-level role in, on every request.
// Order: the hint, then the company of the shop they are working in, then the first by id.

/** Name of the cookie that remembers the chosen company. */
export const ACTIVE_COMPANY_COOKIE = "bayna_company"

export function pickActiveCompany(
    reachable: readonly string[],
    hint?: string | null,
    ofActiveShop?: string | null
): string | null {
    const ids = [...new Set(reachable)].sort()
    if (ids.length === 0) return null
    if (hint && ids.includes(hint)) return hint
    if (ofActiveShop && ids.includes(ofActiveShop)) return ofActiveShop
    return ids[0]
}

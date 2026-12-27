// lib/companies/company-choice.ts
// Which company does a new shop go into? Pure (unit tested).
//
// `allowed` are the companies the person may add a shop to (they hold company.shop.create there).
// `requested` is what the form sent: a company id, "new" for a separate company, or nothing.
export type CompanyChoice =
    | { ok: true; kind: "existing"; companyId: string }
    | { ok: true; kind: "new" }
    | { ok: false; error: string }

export function resolveCompanyChoice(allowed: readonly string[], requested: unknown): CompanyChoice {
    const asked = typeof requested === "string" ? requested.trim() : ""

    if (asked === "new") return { ok: true, kind: "new" }
    if (asked) {
        return allowed.includes(asked)
            ? { ok: true, kind: "existing", companyId: asked }
            : { ok: false, error: "You cannot add a shop to that company" }
    }
    // Nothing chosen: a first application starts a company; one company is the obvious home
    if (allowed.length === 0) return { ok: true, kind: "new" }
    if (allowed.length === 1) return { ok: true, kind: "existing", companyId: allowed[0] }
    return { ok: false, error: "Choose which company the new shop belongs to" }
}

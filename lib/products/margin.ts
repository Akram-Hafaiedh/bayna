// lib/products/margin.ts
// Margin between what the shop pays (cost, HT) and what it charges (price, HT).
// Pure functions only — safe to import from client components.

const pctFmt = new Intl.NumberFormat("fr-TN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** Margin as a percentage of the selling price; null when cost or price is missing/zero */
export function marginPercent(costPrice: string | number | null, price: string | number): number | null {
    if (costPrice === null || costPrice === "") return null
    const cost = Number(costPrice)
    const sell = Number(price)
    if (!Number.isFinite(cost) || !Number.isFinite(sell) || sell <= 0) return null
    return ((sell - cost) / sell) * 100
}

/** "19,3 %" — fr-TN like the rest of the back office */
export function formatMargin(costPrice: string | number | null, price: string | number): string | null {
    const pct = marginPercent(costPrice, price)
    return pct === null ? null : `${pctFmt.format(pct)} %`
}

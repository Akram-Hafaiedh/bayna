// lib/catalogue/unit-use.ts
// Everything that can point to a unit. A unit in use keeps its meaning (see unit-input.ts).
export const UNIT_USE = {
    catalogItems: true,
    catalogCompared: true,
    suggestions: true,
    products: true,
    productContents: true,
    orderItems: true,
    orderItemContent: true,
} as const

export const usesOf = (count: Record<keyof typeof UNIT_USE, number>) => Object.values(count).reduce((sum, n) => sum + n, 0)

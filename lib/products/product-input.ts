// lib/products/product-input.ts
// Validation of product fields coming from API request bodies.
import { fail, isBlank, ok, parseText, type Parsed } from "@/lib/shared/parse"
import { parseQty } from "@/lib/shared/quantity"

// Other files import these from here; they now live in lib/shared/parse.ts.
export { parseText }
export type { Parsed }

/** Price in TND, stored as Decimal(12,3). Returned as a fixed 3-decimal string. */
export function parsePrice(v: unknown): Parsed<string> {
    if (isBlank(v) || (typeof v !== "number" && typeof v !== "string")) {
        return fail("Valid price is required")
    }
    const n = Number(v)
    if (!Number.isFinite(n) || n > 999_999_999) {
        return fail("Valid price is required")
    }
    // A price of 0 (or less than a millime, which rounds to 0) would top every comparison
    const fixed = n.toFixed(3)
    if (!(Number(fixed) > 0)) return fail("Price must be greater than 0")
    return ok(fixed)
}

/** 0 or more; empty means 0. `decimals` is what the unit allows. */
export function parseStock(v: unknown, decimals = 0): Parsed<number> {
    return isBlank(v) ? ok(0) : parseQty(v, { label: "Stock", decimals, sign: "zero" })
}

/** Empty means "no minimum" (null). Otherwise above 0. */
export function parseMinOrderQty(v: unknown, decimals = 0): Parsed<number | null> {
    return isBlank(v) ? ok(null) : parseQty(v, { label: "Minimum order", decimals, sign: "positive" })
}

/** A bigger lot of the product at its own price: a pallet of 40 bags. `id` is set for one that already exists. */
export type PackInput = { id: string | null; name: string; size: number; price: string }

export const MAX_PACKS = 5

/** The packs of a product from a request, in the order they are shown. */
export function parsePacks(v: unknown, decimals = 0): Parsed<PackInput[]> {
    if (!Array.isArray(v)) return fail("The packs must be a list")
    if (v.length > MAX_PACKS) return fail(`A product can have at most ${MAX_PACKS} packs`)
    const packs: PackInput[] = []
    for (const raw of v) {
        const p = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>
        const name = parseText(p.name, "Pack name", 40)
        if (!name.ok) return fail(name.error)
        if (!name.value) return fail("Give each pack a name")
        const size = parseQty(p.size, { label: `"${name.value}" content`, decimals, sign: "positive" })
        if (!size.ok) return fail(size.error)
        if (size.value === 1) return fail(`"${name.value}" holds 1 unit: that is the product's own price`)
        if (packs.some((x) => x.size === size.value)) return fail("Two packs cannot hold the same quantity")
        const price = parsePrice(p.price)
        if (!price.ok) return fail(`"${name.value}": ${price.error.toLowerCase()}`)
        packs.push({ id: typeof p.id === "string" && p.id ? p.id : null, name: name.value, size: size.value, price: price.value })
    }
    return ok(packs)
}

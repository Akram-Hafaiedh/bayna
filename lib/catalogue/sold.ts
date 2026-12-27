// lib/catalogue/sold.ts
// How a product is sold, as the storefront needs it: its unit, what a package holds, the least a buyer can
// order, and the bigger packs. Pure: the same fields for the shop page, the search, the comparison and the cart.
import { minQty, toQty, toQtyOrNull } from "@/lib/shared/quantity"
import type { Sold } from "./units"

export type PackOffer = { id: string; name: string; size: number; priceTtc: number }

export type SoldFields = Sold & {
    /** Decimals a quantity may have */
    decimals: number
    /** The shop's own minimum, or null */
    minOrderQty: number | null
    /** The least that can be ordered: the shop's minimum, else the smallest amount of the unit */
    min: number
    packs: PackOffer[]
}

/** What to read from Product (with `unit`, `minOrderQty` and the content, which are its own columns) */
export const SOLD_SELECT = {
    unit: true,
    contentQty: true,
    contentUnit: true,
    minOrderQty: true,
    unitRef: { select: { decimals: true } },
    packs: { orderBy: { sortOrder: "asc" }, select: { publicPackId: true, name: true, size: true, priceTtc: true } },
} as const

type Num = { toString(): string }
type Row = {
    unit: string
    contentQty: Num | null
    contentUnit: string | null
    minOrderQty: Num | null
    unitRef: { decimals: number }
    packs: { publicPackId: string; name: string; size: Num; priceTtc: Num }[]
}

export function soldFields(p: Row): SoldFields {
    const minOrderQty = toQtyOrNull(p.minOrderQty)
    return {
        unit: p.unit,
        contentQty: toQtyOrNull(p.contentQty),
        contentUnit: p.contentUnit,
        decimals: p.unitRef.decimals,
        minOrderQty,
        min: minQty(minOrderQty, p.unitRef.decimals),
        packs: p.packs.map((k) => ({ id: k.publicPackId, name: k.name, size: toQty(k.size), priceTtc: Number(k.priceTtc) })),
    }
}

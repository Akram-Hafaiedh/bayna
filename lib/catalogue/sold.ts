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

/** What to read from Product: how the company sells it */
export const SOLD_PRODUCT = {
    unit: true,
    contentQty: true,
    contentUnit: true,
    unitRef: { select: { decimals: true } },
} as const

/** What to read from ShopListing: the shop's own minimum and pack prices */
export const SOLD_LISTING = {
    minOrderQty: true,
    packs: { orderBy: { pack: { sortOrder: "asc" } }, select: { priceTtc: true, pack: { select: { publicPackId: true, name: true, size: true } } } },
} as const

type Num = { toString(): string }
type Row = {
    minOrderQty: Num | null
    packs: { priceTtc: Num; pack: { publicPackId: string; name: string; size: Num } }[]
    product: { unit: string; contentQty: Num | null; contentUnit: string | null; unitRef: { decimals: number } }
}

export function soldFields({ product: p, ...listing }: Row): SoldFields {
    const minOrderQty = toQtyOrNull(listing.minOrderQty)
    return {
        unit: p.unit,
        contentQty: toQtyOrNull(p.contentQty),
        contentUnit: p.contentUnit,
        decimals: p.unitRef.decimals,
        minOrderQty,
        min: minQty(minOrderQty, p.unitRef.decimals),
        packs: listing.packs.map((k) => ({ id: k.pack.publicPackId, name: k.pack.name, size: toQty(k.pack.size), priceTtc: Number(k.priceTtc) })),
    }
}

// lib/catalogue/compare.ts
// Pure (no database) logic of the "same product in every shop" page: its address, and which shop is really cheapest
// for the quantity and place the buyer chose.
import { findGovernorate } from "@/lib/shared/governorates"
import { MAX_QUANTITY, roundQty, roundUpTo } from "@/lib/shared/quantity"
import { timesQty } from "@/lib/pricing/price-rules"
import { amountIn, type UnitInfo } from "./units"
import type { PublicOffer } from "./public-catalogue"

export type CompareQuery = { near: string | null; quantity: number }
/** As asked in the address: null when the buyer has not chosen a quantity yet */
export type AskedQuery = { near: string | null; quantity: number | null }

export const MAX_COMPARE_QUANTITY = Math.min(1_000_000, MAX_QUANTITY)

export const comparePath = (slug: string) => `/compare/${encodeURIComponent(slug)}`

export function parseCompareQuery(raw: Record<string, string | string[] | undefined>): AskedQuery {
    const one = (key: string) => {
        const v = raw[key]
        return ((Array.isArray(v) ? v[0] : v) ?? "").trim()
    }
    // "2,5" or "2.5"; the page rounds it to what the unit allows
    const text = one("qty").replace(",", ".")
    const quantity = /^\d+(\.\d{1,3})?$/.test(text) && Number(text) > 0 ? Number(text) : null
    return {
        near: findGovernorate(one("near"))?.name ?? null,
        quantity: quantity === null ? null : Math.min(quantity, MAX_COMPARE_QUANTITY),
    }
}

export function compareHref(slug: string, query: AskedQuery): string {
    const p = new URLSearchParams()
    if (query.near) p.set("near", query.near)
    if (query.quantity !== null) p.set("qty", String(query.quantity))
    const qs = p.toString()
    return `${comparePath(slug)}${qs ? `?${qs}` : ""}`
}

export type OfferInput = {
    priceTtc: number
    priceHt: number
    stock: number
    /** The least the shop sells, in its own unit */
    min: number
    /** Decimals a quantity of the shop's unit may have */
    decimals: number
    /** How much of the compared unit one unit sold holds: 50 for a 50 kg bag compared in kg; null = the shop does not say */
    holds: number | null
    needsPriceReview: boolean
    /** Null when the buyer's place or the shop's pin is unknown */
    distanceKm: number | null
    /** Estimated cost of collecting the goods; only meaningful with a distance */
    travel: number
    /** Null when the shop does not deliver to the buyer, or the buyer's place is unknown */
    deliveryFee: number | null
}

/**
 * The unit the shops are compared in: the one the platform team chose (kg for cement), once at least one shop says
 * what its package holds. Otherwise null: the unit sold.
 */
export function compareBasis(compareUnit: string | null, offers: readonly PublicOffer[], units: readonly UnitInfo[]): string | null {
    return compareUnit !== null && offers.some((o) => amountIn(units, o.sold, compareUnit) !== null) ? compareUnit : null
}

/** A shop's offer as the comparison needs it */
export function compareOffer(o: PublicOffer, basis: string | null, units: readonly UnitInfo[]) {
    return {
        id: o.publicProductId,
        shop: o.shop,
        photos: o.photos,
        ownPhotos: o.ownPhotos,
        priceTtc: Number(o.priceTtc),
        priceHt: Number(o.price),
        stock: o.stock,
        sold: o.sold,
        min: o.sold.min,
        decimals: o.sold.decimals,
        holds: basis === null ? 1 : amountIn(units, o.sold, basis),
        needsPriceReview: o.needsPriceReview,
        distanceKm: o.shop.distanceKm,
        travel: o.cost.travel,
        deliveryFee: o.shop.deliveryFee,
    }
}

/** Why a shop cannot serve this quantity, or "ok" */
export type OfferStatus = "ok" | "review" | "out" | "content" | "stock" | "min"

export type RankedOffer<T> = {
    offer: T
    status: OfferStatus
    /** What to order from this shop, in its own unit: 40 bags of 25 kg for 1000 kg */
    units: number
    goodsTtc: number
    goodsHt: number
    /** How the goods reach the buyer in the cheapest way; null when it cannot be worked out */
    move: { by: "pickup" | "delivery"; cost: number } | null
    total: number
    /** How much more than the best offer; null when the two cannot be compared */
    extra: number | null
}

const round = (n: number) => Math.round(n * 1000) / 1000

/** Enough whole packages (or the exact amount, where the unit has decimals) for the quantity asked. */
const unitsFor = (o: OfferInput, quantity: number) => (o.holds === null ? 1 : roundUpTo(quantity / o.holds, o.decimals))

function statusOf(o: OfferInput, units: number): OfferStatus {
    if (o.needsPriceReview) return "review"
    if (o.stock <= 0) return "out"
    if (o.holds === null) return "content"
    if (o.stock < units) return "stock"
    if (units < o.min) return "min"
    return "ok"
}

function moveOf(o: OfferInput): RankedOffer<OfferInput>["move"] {
    const pickup = o.distanceKm === null ? null : ({ by: "pickup", cost: round(o.travel) } as const)
    const delivery = o.deliveryFee === null ? null : ({ by: "delivery", cost: round(o.deliveryFee) } as const)
    if (pickup && delivery) return delivery.cost <= pickup.cost ? delivery : pickup
    return pickup ?? delivery
}

/** Where the page starts: the smallest quantity some shop accepts, so a minimum order never hides every price. */
export function startQuantity(offers: readonly OfferInput[]): number {
    // A unit with decimals has a tiny minimum (1 kg of a ton): start from one unit instead
    const accepted = offers.flatMap((o) => {
        const units = o.decimals > 0 && o.min < 1 && o.stock >= 1 ? 1 : o.min
        return statusOf(o, units) === "ok" ? [roundQty(units * (o.holds ?? 1))] : []
    })
    return accepted.length > 0 ? Math.min(...accepted) : 1
}

/**
 * Cheapest first, for the whole quantity including the trip or the delivery. After them come the shops whose
 * trip cost is unknown (their total would look too low), then those that cannot serve this quantity.
 */
export function rankOffers<T extends OfferInput>(offers: readonly T[], query: CompareQuery): RankedOffer<T>[] {
    const rows = offers.map((offer) => {
        const units = unitsFor(offer, query.quantity)
        const status = statusOf(offer, units)
        const move = query.near && status !== "content" ? moveOf(offer) : null
        const goodsTtc = Number(timesQty(offer.priceTtc, units))
        return {
            offer,
            status,
            units,
            goodsTtc,
            goodsHt: Number(timesQty(offer.priceHt, units)),
            move,
            total: round(goodsTtc + (move?.cost ?? 0)),
        }
    })
    const comparable = (r: (typeof rows)[number]) => r.status === "ok" && (!query.near || r.move !== null)
    const group = (r: (typeof rows)[number]) => (comparable(r) ? 0 : r.status === "ok" ? 1 : 2)
    rows.sort((a, b) => group(a) - group(b) || a.total - b.total)
    const best = rows.length > 0 && comparable(rows[0]) ? rows[0].total : null
    return rows.map((r) => ({ ...r, extra: best !== null && comparable(r) ? round(r.total - best) : null }))
}

// lib/catalogue/compare.ts
// Pure (no database) logic of the "same product in every shop" page: its address, and which shop is really cheapest
// for the quantity and place the buyer chose.
import { findGovernorate } from "@/lib/shared/governorates"
import type { PublicOffer } from "./public-catalogue"

export type CompareQuery = { near: string | null; quantity: number }
/** As asked in the address: null when the buyer has not chosen a quantity yet */
export type AskedQuery = { near: string | null; quantity: number | null }

export const MAX_COMPARE_QUANTITY = 100_000

export const comparePath = (slug: string) => `/compare/${encodeURIComponent(slug)}`

export function parseCompareQuery(raw: Record<string, string | string[] | undefined>): AskedQuery {
    const one = (key: string) => {
        const v = raw[key]
        return ((Array.isArray(v) ? v[0] : v) ?? "").trim()
    }
    const quantity = /^\d+$/.test(one("qty")) ? Number(one("qty")) : null
    return {
        near: findGovernorate(one("near"))?.name ?? null,
        quantity: quantity === null ? null : Math.min(Math.max(quantity, 1), MAX_COMPARE_QUANTITY),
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
    minOrderQty: number
    needsPriceReview: boolean
    /** Null when the buyer's place or the shop's pin is unknown */
    distanceKm: number | null
    /** Estimated cost of collecting the goods; only meaningful with a distance */
    travel: number
    /** Null when the shop does not deliver to the buyer, or the buyer's place is unknown */
    deliveryFee: number | null
}

/** A shop's offer as the comparison needs it */
export function compareOffer(o: PublicOffer) {
    return {
        id: o.publicProductId,
        shop: o.shop,
        photos: o.photos,
        ownPhotos: o.ownPhotos,
        priceTtc: Number(o.priceTtc),
        priceHt: Number(o.price),
        stock: o.stock,
        minOrderQty: Math.max(1, o.minOrderQty ?? 1),
        needsPriceReview: o.needsPriceReview,
        distanceKm: o.shop.distanceKm,
        travel: o.cost.travel,
        deliveryFee: o.shop.deliveryFee,
    }
}

/** Why a shop cannot serve this quantity, or "ok" */
export type OfferStatus = "ok" | "review" | "out" | "stock" | "min"

export type RankedOffer<T> = {
    offer: T
    status: OfferStatus
    goodsTtc: number
    goodsHt: number
    /** How the goods reach the buyer in the cheapest way; null when it cannot be worked out */
    move: { by: "pickup" | "delivery"; cost: number } | null
    total: number
    /** How much more than the best offer; null when the two cannot be compared */
    extra: number | null
}

const round = (n: number) => Math.round(n * 1000) / 1000

function statusOf(o: OfferInput, quantity: number): OfferStatus {
    if (o.needsPriceReview) return "review"
    if (o.stock <= 0) return "out"
    if (o.stock < quantity) return "stock"
    if (quantity < o.minOrderQty) return "min"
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
    const accepted = offers.filter((o) => statusOf(o, o.minOrderQty) === "ok").map((o) => o.minOrderQty)
    return accepted.length > 0 ? Math.min(...accepted) : 1
}

/**
 * Cheapest first, for the whole quantity including the trip or the delivery. After them come the shops whose
 * trip cost is unknown (their total would look too low), then those that cannot serve this quantity.
 */
export function rankOffers<T extends OfferInput>(offers: readonly T[], query: CompareQuery): RankedOffer<T>[] {
    const rows = offers.map((offer) => {
        const move = query.near ? moveOf(offer) : null
        const goodsTtc = round(offer.priceTtc * query.quantity)
        return {
            offer,
            status: statusOf(offer, query.quantity),
            goodsTtc,
            goodsHt: round(offer.priceHt * query.quantity),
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

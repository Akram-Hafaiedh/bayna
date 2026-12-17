// lib/catalogue/landed-cost.ts
// What a purchase really costs the buyer: the shop's price plus the trip to collect it (pickup),
// or the price plus the shop's delivery fee. Pure (unit tested); the pages and the compare view
// ask this file for the numbers, nothing recomputes them elsewhere.
//
// The travel estimate is deliberately simple: straight-line distance (lib/shared/geo.ts) times a
// per-kilometre rate, rounded up to the nearest half dinar, with a small minimum for any trip.
// It is an estimate to compare offers, not a quote — the shop and the buyer agree the real cost.

import { distanceKm, type LatLng } from "@/lib/shared/geo"

/** Estimated cost of travelling one kilometre to collect goods, in TND. */
export const TRAVEL_COST_PER_KM_TND = 0.8
/** No trip costs less than this, however close the shop is. */
export const MIN_TRIP_COST_TND = 1

/** Estimated travel cost in TND for a trip of `km` kilometres (straight line). */
export function travelCostTnd(km: number): number {
    if (!Number.isFinite(km) || km <= 0) return 0
    const raw = km * TRAVEL_COST_PER_KM_TND
    return Math.max(MIN_TRIP_COST_TND, Math.ceil(raw * 2) / 2)
}

export type LandedCost = {
    /** Price with tax, as the shop shows it */
    price: number
    /** Estimated travel cost for pickup; 0 when the buyer's location is unknown */
    travel: number
    /** price + travel (pickup) */
    pickupTotal: number
    /** The shop's flat delivery fee, or null when the shop does not deliver */
    deliveryFee: number | null
    /** price + deliveryFee, or null when the shop does not deliver */
    deliveryTotal: number | null
}

function toNumber(v: string | number | { toString(): string } | null | undefined): number {
    if (v == null) return 0
    const n = typeof v === "number" ? v : Number(v.toString())
    return Number.isFinite(n) ? n : 0
}

/**
 * The landed cost of one offer. `distanceKm` is null when the buyer's location is unknown — then
 * travel is 0 and only the price (and delivery fee) can be compared.
 */
export function landedCost(input: {
    priceTtc: string | number | { toString(): string }
    distanceKm?: number | null
    offersDelivery?: boolean
    deliveryFee?: string | number | { toString(): string } | null
}): LandedCost {
    const price = toNumber(input.priceTtc)
    const km = input.distanceKm != null && Number.isFinite(input.distanceKm) ? input.distanceKm : null
    const travel = km == null ? 0 : travelCostTnd(km)
    const delivers = input.offersDelivery === true
    const fee = delivers ? toNumber(input.deliveryFee) : null
    return {
        price,
        travel,
        pickupTotal: price + travel,
        deliveryFee: fee,
        deliveryTotal: fee == null ? null : price + fee,
    }
}

/** Distance in km between the buyer's governorate centre and the shop's pin, or null. */
export function offerDistanceKm(buyer: LatLng | null, shop: { latitude: number | null; longitude: number | null } | null): number | null {
    if (!buyer || !shop || shop.latitude == null || shop.longitude == null) return null
    return distanceKm(buyer, { latitude: shop.latitude, longitude: shop.longitude })
}

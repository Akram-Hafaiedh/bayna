// lib/shops/delivery.ts
// What a shop charges to deliver to a governorate. Every page and the order itself ask this file, so the price a
// buyer sees is the price they are charged. Pure (unit tested).

export type DeliverySettings = {
    offersDelivery: boolean
    deliveryGovernorates: string[]
    /** One fee for everywhere, from before shops could set it per governorate. Used where `deliveryFees` says nothing */
    deliveryFee?: unknown
    /** JSON from the database: governorate name -> fee in TND, 0 = free */
    deliveryFees?: unknown
}

const toFee = (v: unknown): number => {
    const n = Number(v ?? 0)
    return Number.isFinite(n) && n > 0 ? n : 0
}

/** Every governorate the shop delivers to, with its fee (0 = free). Empty when it does not deliver. */
export function deliveryFeesOf(shop: DeliverySettings): Record<string, number> {
    if (!shop.offersDelivery) return {}
    const own = shop.deliveryFees !== null && typeof shop.deliveryFees === "object" ? (shop.deliveryFees as Record<string, unknown>) : {}
    return Object.fromEntries(shop.deliveryGovernorates.map((g) => [g, toFee(Object.hasOwn(own, g) ? own[g] : shop.deliveryFee)]))
}

/** The fee to this governorate (0 = free), or null when the shop does not deliver there or the place is unknown. */
export function deliveryFeeTo(shop: DeliverySettings, governorate: string | null): number | null {
    const fees = deliveryFeesOf(shop)
    return governorate !== null && Object.hasOwn(fees, governorate) ? fees[governorate] : null
}

/** For the shop form: the governorates ticked, with the fee as typed ("" = free). Kept while delivery is switched off. */
export function deliveryFormFees(shop: Partial<DeliverySettings>): Record<string, string> {
    const governorates = Array.isArray(shop.deliveryGovernorates) ? shop.deliveryGovernorates.filter((g) => typeof g === "string") : []
    const fees = deliveryFeesOf({ ...shop, offersDelivery: true, deliveryGovernorates: governorates })
    return Object.fromEntries(Object.entries(fees).map(([g, fee]) => [g, fee === 0 ? "" : String(fee)]))
}

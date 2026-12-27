// lib/orders/request.ts
// Pure logic of the "send your request" page: the cart split by shop, what stops a line from being ordered, and the sums.
import { timesQty } from "@/lib/pricing/price-rules"
import type { Sold } from "@/lib/catalogue/units"

export type RequestLine = {
    /** The product in its shop (ShopListing); null when it is gone */
    listingId: string | null
    /** The pack chosen, whose price and count this line is about; null = single units */
    pack: { id: string; name: string; size: number } | null
    name: string
    nameAr: string | null
    sold: Sold | null
    /** Decimals the quantity may have */
    decimals: number
    image: string | null
    shopName: string | null
    shopPublicId: string | null
    /** Where the buyer collects */
    pickupAddress: string | null
    /** Governorate -> fee (0 = free); empty when the shop does not deliver */
    deliveryFees: Record<string, number>
    priceHt: number | null
    priceTtc: number | null
    /** How many of this line the shop could still serve, after the other lines of the same product */
    stock: number
    min: number
    quantity: number
    buyable: boolean
    unavailableReason: string | null
}

export type RequestShop = { publicId: string; name: string; pickupAddress: string | null; deliveryFees: Record<string, number>; lines: RequestLine[] }
export type Fulfilment = "PICKUP" | "DELIVERY"

export function groupByShop(lines: readonly RequestLine[]): RequestShop[] {
    const shops = new Map<string, RequestShop>()
    for (const l of lines) {
        const publicId = l.shopPublicId ?? ""
        const shop = shops.get(publicId) ?? { publicId, name: l.shopName ?? "", pickupAddress: l.pickupAddress, deliveryFees: l.deliveryFees, lines: [] }
        shop.lines.push(l)
        shops.set(publicId, shop)
    }
    return [...shops.values()]
}

/** Why the shop could not sell this line as it is, or null. Stock and minimums can change after the product was added. */
export function lineProblem(l: RequestLine): "gone" | "stock" | "min" | null {
    if (!l.buyable) return "gone"
    if (l.quantity > l.stock) return "stock"
    if (l.quantity < l.min) return "min"
    return null
}

/** The fee to a governorate (0 = free), or null when the shop does not deliver there or none is chosen. */
export const feeTo = (shop: RequestShop, governorate: string | null): number | null =>
    governorate !== null && Object.hasOwn(shop.deliveryFees, governorate) ? shop.deliveryFees[governorate] : null

/** What a line costs, rounded the way the order will be */
export const lineAmount = (price: number | null, quantity: number): number => Number(timesQty(price ?? 0, quantity))

/** Tells the lines apart: a product can be there as single units and as packs */
export const lineKey = (listingId: string | null, packId: string | null | undefined) => `${listingId}:${packId ?? ""}`

const round = (n: number) => Math.round(n * 1000) / 1000

export function requestTotals(shops: readonly RequestShop[], choice: Record<string, Fulfilment>, governorate: string | null) {
    let ht = 0
    let goods = 0
    let delivery = 0
    for (const s of shops) {
        for (const l of s.lines) {
            if (!l.buyable) continue
            ht += lineAmount(l.priceHt, l.quantity)
            goods += lineAmount(l.priceTtc, l.quantity)
        }
        if (choice[s.publicId] === "DELIVERY") delivery += feeTo(s, governorate) ?? 0
    }
    return { ht: round(ht), tax: round(goods - ht), delivery: round(delivery), total: round(goods + delivery) }
}

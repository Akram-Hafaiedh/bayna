// lib/orders/create-order.ts
// Checkout: turns the buyer's cart (Estimate) into an Order split into one OrderShop per shop.
// Everything is copied onto the order rows (names, prices, taxes, addresses), so a later edit to a
// product or shop never rewrites history. Stock is NOT held here: a slice holds stock only when the
// shop accepts it (see order-actions.ts).
//
//   const order = await withAudit(actor, (tx) => createOrder(tx, userId, input))
import type { Tx } from "@/lib/audit/run"
import { computePrice, priceOrderLine } from "@/lib/pricing/price-rules"
import { fitsDecimals, formatQty, roundQty, toQty, toQtyOrNull } from "@/lib/shared/quantity"
import { deliveryFeeTo } from "@/lib/shops/delivery"
import { findGovernorate } from "@/lib/shared/governorates"
import { loadShopMembersWith } from "@/lib/access/members"
import { notify, notifications, shopPublicIds } from "@/lib/notifications"
import { shopPath } from "@/lib/shops/shop-paths"
import type { FulfilmentMethod } from "@/app/generated/prisma/client"

/** How long a shop has to answer a request before the slice expires (lazy: see order-actions.ts). */
export const ORDER_RESPONSE_HOURS = 48

export class OrderError extends Error {
    status: number
    constructor(message: string, status = 400) {
        super(message)
        this.name = "OrderError"
        this.status = status
    }
}

export type CheckoutInput = {
    buyerName: string
    buyerPhone: string
    buyerNote?: string | null
    deliveryAddress?: string | null
    deliveryCity?: string | null
    deliveryGovernorate?: string | null
    /** shop publicShopId -> fulfilment choice; missing means PICKUP */
    fulfilment?: Record<string, string>
}

const LISTING_INCLUDE = {
    shop: {
        select: {
            id: true, publicShopId: true, name: true, phone: true, whatsapp: true,
            address: true, city: true, governorate: true, status: true, deletedAt: true,
            offersDelivery: true, deliveryFee: true, deliveryFees: true, deliveryGovernorates: true,
        },
    },
    product: {
        include: {
            unitRef: { select: { decimals: true } },
            taxes: {
                where: { taxRate: { isActive: true } },
                select: {
                    taxRate: { select: { id: true, name: true, kind: true, value: true, appliesOn: true, sortOrder: true } },
                },
            },
        },
    },
} as const

export async function createOrder(tx: Tx, buyerId: string, input: CheckoutInput) {
    const estimate = await tx.estimate.findUnique({
        where: { buyerId },
        include: { lines: { include: { pack: { include: { pack: true } }, listing: { include: LISTING_INCLUDE } } } },
    })
    if (!estimate || estimate.lines.length === 0) throw new OrderError("Your cart is empty", 409)

    // Re-check every line: the cart is a wish list, the order is what the shops can really sell.
    const asked = new Map<string, number>()
    for (const line of estimate.lines) {
        const l = line.listing
        const p = l.product
        if (l.deletedAt !== null || l.status !== "ACTIVE" || l.needsPriceReview) {
            throw new OrderError(`"${p.name}" is no longer available`, 409)
        }
        if (l.shop.status !== "ACTIVE" || l.shop.deletedAt !== null) {
            throw new OrderError(`"${p.name}" is sold by a shop that is not open`, 409)
        }
        const quantity = toQty(line.quantity)
        if (!fitsDecimals(quantity, line.pack ? 0 : p.unitRef.decimals)) throw new OrderError(`Choose the quantity of "${p.name}" again`, 409)
        const min = toQtyOrNull(l.minOrderQty)
        if (!line.pack && min !== null && quantity < min) throw new OrderError(`"${p.name}" is sold from ${formatQty(min)}`, 409)
        // Single units and packs of one product draw on the same stock
        const wanted = roundQty((asked.get(l.id) ?? 0) + quantity * (line.pack ? toQty(line.pack.pack.size) : 1))
        if (toQty(l.stock) < wanted) throw new OrderError(`"${p.name}" has only ${formatQty(toQty(l.stock))} left`, 409)
        asked.set(l.id, wanted)
    }

    // Group lines by shop
    const byShop = new Map<string, typeof estimate.lines>()
    for (const line of estimate.lines) {
        const list = byShop.get(line.listing.shop.id) ?? []
        list.push(line)
        byShop.set(line.listing.shop.id, list)
    }

    const gov = input.deliveryGovernorate ? findGovernorate(input.deliveryGovernorate) : undefined
    const buyerGov = gov?.name ?? null
    const wantsDelivery = [...byShop.values()].some((lines) =>
        lines.some((l) => (input.fulfilment?.[l.listing.shop.publicShopId] ?? "PICKUP") === "DELIVERY")
    )
    if (wantsDelivery) {
        if (!buyerGov) throw new OrderError("Choose your governorate for delivery", 400)
        if (!input.deliveryAddress?.trim() || !input.deliveryCity?.trim()) {
            throw new OrderError("A delivery address and city are required for delivery", 400)
        }
    }

    const expiresAt = new Date(Date.now() + ORDER_RESPONSE_HOURS * 3600_000)

    const order = await tx.order.create({
        data: {
            buyerId,
            buyerName: input.buyerName.trim(),
            buyerPhone: input.buyerPhone.trim(),
            buyerEmail: "", // filled below from the user row
            buyerNote: input.buyerNote?.trim() || null,
            deliveryAddress: wantsDelivery ? input.deliveryAddress!.trim() : null,
            deliveryCity: wantsDelivery ? input.deliveryCity!.trim() : null,
            deliveryGovernorate: wantsDelivery ? buyerGov : null,
            // Totals are summed from the slices right after they are created (see below)
            subtotalHt: 0, taxTotal: 0, deliveryFee: 0, totalTtc: 0,
            shops: {
                create: [...byShop.values()].map((lines) => {
                    const shop = lines[0].listing.shop
                    const fulfilment: FulfilmentMethod =
                        input.fulfilment?.[shop.publicShopId] === "DELIVERY" ? "DELIVERY" : "PICKUP"
                    const deliveryFee = deliveryFeeTo(shop, buyerGov)
                    if (fulfilment === "DELIVERY" && deliveryFee === null) {
                        throw new OrderError(`${shop.name} does not deliver to ${buyerGov ?? "your area"}`, 400)
                    }
                    const fee = fulfilment === "DELIVERY" ? (deliveryFee ?? 0) : 0
                    const pickupAddress = [shop.address, shop.city].filter(Boolean).join(", ") || null

                    // Price each line with the taxes it carried at checkout
                    const items = lines.map((line) => {
                        const p = line.listing.product
                        const taxes = [...p.taxes]
                            .sort((a, b) => a.taxRate.sortOrder - b.taxRate.sortOrder)
                            .map((t) => ({
                                id: t.taxRate.id, name: t.taxRate.name, kind: t.taxRate.kind,
                                value: t.taxRate.value.toString(), appliesOn: t.taxRate.appliesOn,
                            }))
                        const pack = line.pack?.pack
                        const priced = computePrice((line.pack ?? line.listing).price.toString(), taxes, pack ? toQty(pack.size) : 1)
                        const qty = toQty(line.quantity)
                        const sums = priceOrderLine(priced, qty)
                        const taxRows = priced.lines.map((tl, i) => ({
                            name: tl.name, kind: tl.kind, value: tl.value, appliesOn: tl.appliesOn,
                            sortOrder: i, amount: sums.taxAmounts[i],
                        }))
                        return {
                            data: {
                                productId: p.id,
                                productName: p.name,
                                sku: p.sku,
                                unit: p.unit,
                                quantity: qty,
                                packName: pack?.name ?? null,
                                packSize: pack?.size ?? 1,
                                contentQty: p.contentQty,
                                contentUnit: p.contentUnit,
                                unitPriceHt: priced.base,
                                unitPriceTtc: priced.total,
                                lineSubtotalHt: sums.subtotalHt,
                                lineTaxTotal: sums.taxTotal,
                                lineTotalTtc: sums.totalTtc,
                                taxes: { create: taxRows },
                            },
                        }
                    })
                    const subtotalHt = items.reduce((s, i) => s + Number(i.data.lineSubtotalHt), 0)
                    const taxTotal = items.reduce((s, i) => s + Number(i.data.lineTaxTotal), 0)
                    return {
                        shopId: shop.id,
                        status: "REQUESTED" as const,
                        fulfilment,
                        shopName: shop.name,
                        shopPhone: shop.phone ?? shop.whatsapp ?? null,
                        pickupAddress,
                        deliveryFee: fee,
                        subtotalHt: subtotalHt.toFixed(3),
                        taxTotal: taxTotal.toFixed(3),
                        totalTtc: (subtotalHt + taxTotal + fee).toFixed(3),
                        expiresAt,
                        items: { create: items.map((i) => i.data) },
                    }
                }),
            },
        },
        include: { shops: { select: { id: true, publicOrderShopId: true, shopId: true, shop: { select: { publicShopId: true } } } } },
    })

    // Totals of the whole order = the sum of its slices
    const shops = await tx.orderShop.findMany({ where: { orderId: order.id } })
    const subtotalHt = shops.reduce((s, x) => s + Number(x.subtotalHt), 0)
    const taxTotal = shops.reduce((s, x) => s + Number(x.taxTotal), 0)
    const deliveryFee = shops.reduce((s, x) => s + Number(x.deliveryFee), 0)
    const totalTtc = shops.reduce((s, x) => s + Number(x.totalTtc), 0)
    await tx.order.update({
        where: { id: order.id },
        data: {
            subtotalHt: subtotalHt.toFixed(3), taxTotal: taxTotal.toFixed(3),
            deliveryFee: deliveryFee.toFixed(3), totalTtc: totalTtc.toFixed(3),
        },
    })

    // First history row per slice: REQUESTED by the buyer
    await tx.orderStatusHistory.createMany({
        data: shops.map((s) => ({ orderShopId: s.id, toStatus: "REQUESTED" as const, actor: "BUYER" as const })),
    })

    // The cart is spent
    await tx.estimateLine.deleteMany({ where: { estimateId: estimate.id } })

    // The buyer's email comes from their account, not the form
    const buyer = await tx.user.findUnique({ where: { id: buyerId }, select: { email: true } })
    await tx.order.update({ where: { id: order.id }, data: { buyerEmail: buyer?.email ?? "" } })

    // Tell each shop there is work waiting, and confirm to the buyer
    const publicIds = await shopPublicIds(tx, shops.map((s) => s.shopId))
    for (const s of shops) {
        const members = await loadShopMembersWith(tx, [s.shopId], "order.request.accept")
        const shopPublic = publicIds.get(s.shopId)
        const recipients = members.get(s.shopId) ?? []
        if (recipients.length && shopPublic) {
            await notify(tx, recipients, notifications.orderReceived({
                shop: shopPublic, order: order.publicOrderId, number: order.orderNumber,
            }))
        }
    }
    await notify(tx, buyerId, notifications.orderPlaced({ order: order.publicOrderId, number: order.orderNumber, total: totalTtc.toFixed(3) }))

    return tx.order.findUniqueOrThrow({ where: { id: order.id }, select: { publicOrderId: true } })
}

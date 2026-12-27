// app/api/cart/route.ts
// The buyer's cart (the Estimate model). GET lists it with live product data, POST adds or sets a
// line, DELETE removes one. Prices are not stored on the cart: they are read from the shop's listing at
// checkout, so the cart always shows what the shop charges today.
import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { mainPhoto } from "@/lib/photos/photos"
import { lineAmount, type RequestLine } from "@/lib/orders/request"
import { SOLD_LISTING, SOLD_PRODUCT, soldFields } from "@/lib/catalogue/sold"
import { formatQty, parseQty, roundQty, toQty, toQtyOrNull } from "@/lib/shared/quantity"
import { deliveryFeesOf } from "@/lib/shops/delivery"
import { withAudit } from "@/lib/audit/run"
import { actorFromSession, requestMeta } from "@/lib/audit/actor"

const unauthorized = () => NextResponse.json({ error: "Sign in to use your cart" }, { status: 401 })
const failed = () => NextResponse.json({ error: "Something went wrong" }, { status: 500 })

const LISTING_SELECT = {
    id: true,
    publicListingId: true,
    ...SOLD_LISTING,
    product: { select: { name: true, nameAr: true, images: true, ...SOLD_PRODUCT, catalogItem: { select: { images: true } } } },
    price: true,
    priceTtc: true,
    stock: true,
    status: true,
    needsPriceReview: true,
    deletedAt: true,
    shop: {
        select: {
            id: true, publicShopId: true, name: true, address: true, city: true, status: true, deletedAt: true,
            offersDelivery: true, deliveryFee: true, deliveryFees: true, deliveryGovernorates: true,
        },
    },
} as const

type Num = { toString(): string }

/** The pack a request names: null for single units, undefined when the shop sells no such pack. */
async function packOf(listingId: string, publicPackId: unknown) {
    if (publicPackId === undefined || publicPackId === null || publicPackId === "") return null
    const row = await prisma.listingPack.findFirst({ where: { listingId, pack: { publicPackId: String(publicPackId) } }, select: { id: true, pack: { select: { size: true } } } })
    return row ? { id: row.id, size: row.pack.size } : undefined
}

async function cartOf(userId: string) {
    return prisma.estimate.findUnique({
        where: { buyerId: userId },
        include: {
            lines: {
                orderBy: { createdAt: "asc" },
                include: { listing: { select: LISTING_SELECT }, pack: { select: { price: true, priceTtc: true, pack: { select: { publicPackId: true, name: true, size: true } } } } },
            },
        },
    })
}

function present(cart: Awaited<ReturnType<typeof cartOf>>) {
    // Single units and packs of one product draw on the same stock
    const inUnits = (l: { quantity: Num; pack: { pack: { size: Num } } | null }) => roundQty(toQty(l.quantity) * (l.pack ? toQty(l.pack.pack.size) : 1))
    const taken = new Map<string, number>()
    for (const l of cart?.lines ?? []) taken.set(l.listingId, (taken.get(l.listingId) ?? 0) + inUnits(l))
    const lines = (cart?.lines ?? []).map((l): RequestLine => {
        const p = l.listing
        const pack = l.pack?.pack
        const sold = p ? soldFields(p) : null
        const left = p ? Math.max(0, roundQty(toQty(p.stock) - ((taken.get(l.listingId) ?? 0) - inUnits(l)))) : 0
        const buyable =
            p &&
            p.deletedAt === null &&
            p.status === "ACTIVE" &&
            !p.needsPriceReview &&
            p.shop.status === "ACTIVE" &&
            p.shop.deletedAt === null &&
            toQty(p.stock) > 0
        return {
            listingId: p?.publicListingId ?? null,
            name: p?.product.name ?? "Removed product",
            nameAr: p?.product.nameAr ?? null,
            pack: pack ? { id: pack.publicPackId, name: pack.name, size: toQty(pack.size) } : null,
            sold: sold && { unit: sold.unit, contentQty: sold.contentQty, contentUnit: sold.contentUnit },
            decimals: l.pack ? 0 : (sold?.decimals ?? 0),
            image: p ? mainPhoto(p.product.images, p.product.catalogItem?.images) : null,
            shopName: p?.shop.name ?? null,
            shopPublicId: p?.shop.publicShopId ?? null,
            pickupAddress: p ? [p.shop.address, p.shop.city].filter(Boolean).join(", ") : null,
            /** Governorate -> fee (0 = free); empty when the shop does not deliver */
            deliveryFees: p ? deliveryFeesOf(p.shop) : {},
            priceHt: p ? Number((l.pack ?? p).price) : null,
            priceTtc: p ? Number((l.pack ?? p).priceTtc) : null,
            stock: pack ? Math.floor(roundQty(left / toQty(pack.size))) : left,
            min: l.pack ? 1 : (sold?.min ?? 1),
            quantity: toQty(l.quantity),
            buyable: buyable === true,
            unavailableReason: !p
                ? "removed"
                : p.deletedAt !== null || p.status !== "ACTIVE"
                  ? "unavailable"
                  : p.needsPriceReview
                    ? "price_check"
                    : p.shop.status !== "ACTIVE" || p.shop.deletedAt !== null
                      ? "shop_unavailable"
                      : toQty(p.stock) <= 0
                        ? "out_of_stock"
                        : null,
        }
    })
    const total = lines.reduce((sum, l) => sum + lineAmount(l.priceTtc, l.quantity), 0)
    return { lines, totalTtc: Math.round(total * 1000) / 1000, count: lines.length }
}

export async function GET() {
    try {
        const session = await auth()
        if (!session?.user?.id) return unauthorized()
        return NextResponse.json(present(await cartOf(session.user.id)))
    } catch (error) {
        console.error("Get cart error:", error)
        return failed()
    }
}

export async function POST(req: Request) {
    try {
        const session = await auth()
        if (!session?.user?.id) return unauthorized()
        const userId = session.user.id

        const body = (await req.json().catch(() => null)) as { listingId?: unknown; packId?: unknown; quantity?: unknown } | null
        const publicListingId = typeof body?.listingId === "string" ? body.listingId : null
        if (!publicListingId) return NextResponse.json({ error: "listingId is required" }, { status: 400 })

        const listing = await prisma.shopListing.findFirst({
            where: {
                publicListingId,
                status: "ACTIVE",
                deletedAt: null,
                needsPriceReview: false,
                shop: { status: "ACTIVE", deletedAt: null },
            },
            select: { id: true, stock: true, minOrderQty: true, product: { select: { unitRef: { select: { decimals: true } } } } },
        })
        if (!listing) return NextResponse.json({ error: "This product cannot be ordered" }, { status: 404 })
        const pack = await packOf(listing.id, body?.packId)
        if (pack === undefined) return NextResponse.json({ error: "This pack is no longer sold" }, { status: 404 })

        const parsed = parseQty(typeof body?.quantity === "number" ? body.quantity : undefined, { label: "Quantity", decimals: pack ? 0 : listing.product.unitRef.decimals, sign: "positive" })
        if (!parsed.ok || parsed.value > 1_000_000) return NextResponse.json({ error: parsed.ok ? "That quantity is too large" : parsed.error }, { status: 400 })
        const quantity = parsed.value
        const min = toQtyOrNull(listing.minOrderQty)
        if (!pack && min !== null && quantity < min) {
            return NextResponse.json({ error: `Minimum order is ${formatQty(min)}` }, { status: 400 })
        }
        // What the other lines of the same product already take
        const others = await prisma.estimateLine.findMany({
            where: { listingId: listing.id, estimate: { buyerId: userId }, NOT: { packId: pack?.id ?? null } },
            select: { quantity: true, pack: { select: { pack: { select: { size: true } } } } },
        })
        const left = roundQty(toQty(listing.stock) - others.reduce((sum, l) => sum + toQty(l.quantity) * (l.pack ? toQty(l.pack.pack.size) : 1), 0))
        if (left < roundQty(quantity * (pack ? toQty(pack.size) : 1))) {
            return NextResponse.json({ error: `Only ${formatQty(Math.max(0, pack ? Math.floor(roundQty(left / toQty(pack.size))) : left))} in stock` }, { status: 409 })
        }

        await withAudit(actorFromSession(session, requestMeta(req)), async (tx) => {
            const estimate = await tx.estimate.upsert({ where: { buyerId: userId }, create: { buyerId: userId }, update: {} })
            const line = { estimateId: estimate.id, listingId: listing.id, packId: pack?.id ?? null }
            const { count } = await tx.estimateLine.updateMany({ where: line, data: { quantity } })
            if (count === 0) await tx.estimateLine.create({ data: { ...line, quantity } })
        })

        return NextResponse.json(present(await cartOf(userId)))
    } catch (error) {
        console.error("Add to cart error:", error)
        return failed()
    }
}

export async function DELETE(req: Request) {
    try {
        const session = await auth()
        if (!session?.user?.id) return unauthorized()
        const userId = session.user.id

        const body = (await req.json().catch(() => null)) as { listingId?: unknown; packId?: unknown } | null
        const publicListingId = typeof body?.listingId === "string" ? body.listingId : null
        if (!publicListingId) return NextResponse.json({ error: "listingId is required" }, { status: 400 })

        const listing = await prisma.shopListing.findUnique({ where: { publicListingId }, select: { id: true } })
        if (!listing) return NextResponse.json({ error: "Product not found" }, { status: 404 })

        const pack = await packOf(listing.id, body?.packId)
        if (pack === undefined) return NextResponse.json(present(await cartOf(userId))) // it went with its pack

        await withAudit(actorFromSession(session, requestMeta(req)), async (tx) => {
            const estimate = await tx.estimate.findUnique({ where: { buyerId: userId }, select: { id: true } })
            if (!estimate) return
            await tx.estimateLine.deleteMany({ where: { estimateId: estimate.id, listingId: listing.id, packId: pack?.id ?? null } })
        })

        return NextResponse.json(present(await cartOf(userId)))
    } catch (error) {
        console.error("Remove from cart error:", error)
        return failed()
    }
}

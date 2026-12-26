// app/api/cart/route.ts
// The buyer's cart (the Estimate model). GET lists it with live product data, POST adds or sets a
// line, DELETE removes one. Prices are not stored on the cart: they are read from the product at
// checkout, so the cart always shows what the shop charges today.
import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { mainPhoto } from "@/lib/photos/photos"
import type { RequestLine } from "@/lib/orders/request"
import { deliveryFeesOf } from "@/lib/shops/delivery"
import { withAudit } from "@/lib/audit/run"
import { actorFromSession, requestMeta } from "@/lib/audit/actor"

const unauthorized = () => NextResponse.json({ error: "Sign in to use your cart" }, { status: 401 })
const failed = () => NextResponse.json({ error: "Something went wrong" }, { status: 500 })

const PRODUCT_SELECT = {
    id: true,
    publicProductId: true,
    name: true,
    nameAr: true,
    unit: true,
    images: true,
    catalogItem: { select: { images: true } },
    price: true,
    priceTtc: true,
    stock: true,
    minOrderQty: true,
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

async function cartOf(userId: string) {
    return prisma.estimate.findUnique({
        where: { buyerId: userId },
        include: {
            lines: {
                orderBy: { createdAt: "asc" },
                include: { product: { select: PRODUCT_SELECT } },
            },
        },
    })
}

function present(cart: Awaited<ReturnType<typeof cartOf>>) {
    const lines = (cart?.lines ?? []).map((l): RequestLine => {
        const p = l.product
        const buyable =
            p &&
            p.deletedAt === null &&
            p.status === "ACTIVE" &&
            !p.needsPriceReview &&
            p.shop.status === "ACTIVE" &&
            p.shop.deletedAt === null &&
            p.stock > 0
        return {
            productId: p?.publicProductId ?? null,
            name: p?.name ?? "Removed product",
            nameAr: p?.nameAr ?? null,
            unit: p?.unit ?? null,
            image: p ? mainPhoto(p.images, p.catalogItem?.images) : null,
            shopName: p?.shop.name ?? null,
            shopPublicId: p?.shop.publicShopId ?? null,
            pickupAddress: p ? [p.shop.address, p.shop.city].filter(Boolean).join(", ") : null,
            /** Governorate -> fee (0 = free); empty when the shop does not deliver */
            deliveryFees: p ? deliveryFeesOf(p.shop) : {},
            priceHt: p ? Number(p.price) : null,
            priceTtc: p ? Number(p.priceTtc) : null,
            stock: p?.stock ?? 0,
            minOrderQty: Math.max(1, p?.minOrderQty ?? 1),
            quantity: l.quantity,
            buyable: buyable === true,
            unavailableReason: !p
                ? "removed"
                : p.deletedAt !== null || p.status !== "ACTIVE"
                  ? "unavailable"
                  : p.needsPriceReview
                    ? "price_check"
                    : p.shop.status !== "ACTIVE" || p.shop.deletedAt !== null
                      ? "shop_unavailable"
                      : p.stock <= 0
                        ? "out_of_stock"
                        : null,
        }
    })
    const total = lines.reduce((sum, l) => sum + (l.priceTtc ?? 0) * l.quantity, 0)
    return { lines, totalTtc: Math.round(total * 1000) / 1000, count: lines.reduce((n, l) => n + l.quantity, 0) }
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

        const body = (await req.json().catch(() => null)) as { productId?: unknown; quantity?: unknown } | null
        const publicProductId = typeof body?.productId === "string" ? body.productId : null
        const quantity = typeof body?.quantity === "number" ? body.quantity : NaN
        if (!publicProductId) return NextResponse.json({ error: "productId is required" }, { status: 400 })
        if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1_000_000) {
            return NextResponse.json({ error: "Quantity must be a whole number of at least 1" }, { status: 400 })
        }

        const product = await prisma.product.findFirst({
            where: {
                publicProductId,
                status: "ACTIVE",
                deletedAt: null,
                needsPriceReview: false,
                shop: { status: "ACTIVE", deletedAt: null },
            },
            select: { id: true, shopId: true, stock: true, minOrderQty: true, name: true },
        })
        if (!product) return NextResponse.json({ error: "This product cannot be ordered" }, { status: 404 })
        if (product.minOrderQty != null && quantity < product.minOrderQty) {
            return NextResponse.json({ error: `Minimum order is ${product.minOrderQty}` }, { status: 400 })
        }
        if (product.stock < quantity) {
            return NextResponse.json({ error: `Only ${product.stock} in stock` }, { status: 409 })
        }

        await withAudit(actorFromSession(session, requestMeta(req)), async (tx) => {
            const estimate = await tx.estimate.upsert({ where: { buyerId: userId }, create: { buyerId: userId }, update: {} })
            await tx.estimateLine.upsert({
                where: { estimateId_productId: { estimateId: estimate.id, productId: product.id } },
                create: { estimateId: estimate.id, productId: product.id, quantity },
                update: { quantity },
            })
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

        const body = (await req.json().catch(() => null)) as { productId?: unknown } | null
        const publicProductId = typeof body?.productId === "string" ? body.productId : null
        if (!publicProductId) return NextResponse.json({ error: "productId is required" }, { status: 400 })

        const product = await prisma.product.findUnique({ where: { publicProductId }, select: { id: true } })
        if (!product) return NextResponse.json({ error: "Product not found" }, { status: 404 })

        await withAudit(actorFromSession(session, requestMeta(req)), async (tx) => {
            const estimate = await tx.estimate.findUnique({ where: { buyerId: userId }, select: { id: true } })
            if (!estimate) return
            await tx.estimateLine.deleteMany({ where: { estimateId: estimate.id, productId: product.id } })
        })

        return NextResponse.json(present(await cartOf(userId)))
    } catch (error) {
        console.error("Remove from cart error:", error)
        return failed()
    }
}

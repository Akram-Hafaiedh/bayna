// app/api/shop/photos/route.ts
// POST one product photo of the shop: a form with a `small` and a `large` JPEG, made by the page. It answers with the
// key to save on the product. Needs the permission to add or to edit products.
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireShop } from "@/lib/access/guard"
import { shopFolder } from "@/lib/photos/photo-rules"
import { receivePhoto } from "@/lib/photos/photos"
import { RATE, rateLimit, tooManyRequests } from "@/lib/rate-limit"

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })

export async function POST(req: Request) {
    try {
        let guard = await requireShop("product.listing.edit", req)
        if (!guard.ok && guard.status === 403) guard = await requireShop("product.listing.create", req)
        if (!guard.ok) return bad(guard.error, guard.status)

        const limit = await rateLimit(RATE.photoShop, guard.shop.id)
        if (!limit.ok) return tooManyRequests(limit.retryAfterSec, "Too many photos at once. Please wait a few minutes and try again.")

        const { publicShopId } = await prisma.shop.findUniqueOrThrow({ where: { id: guard.shop.id }, select: { publicShopId: true } })
        const got = await receivePhoto(req, shopFolder(publicShopId))
        return got.ok ? NextResponse.json({ photo: got.photo }, { status: 201 }) : bad(got.error, got.status)
    } catch (error) {
        console.error("Upload product photo error:", error)
        return bad("Something went wrong", 500)
    }
}

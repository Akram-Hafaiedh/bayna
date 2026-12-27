// app/api/admin/products/[publicProductId]/block/route.ts
// The platform team blocks a product in one shop (see lib/products/product-status.ts). Needs product.listing.hide.
// The id is the listing's (one shop selling the product), so the company's other shops are not touched.
// A blocked product is out of sale and the shop cannot list it again; unblocking returns it as a draft.
import { NextResponse } from "next/server"
import { requirePlatform } from "@/lib/access/guard"
import { withAudit } from "@/lib/audit/run"
import { prisma } from "@/lib/prisma"
import { isPublicId } from "@/lib/shared/public-id"
import { platformMove } from "@/lib/products/product-status"

export async function POST(req: Request, { params }: { params: Promise<{ publicProductId: string }> }) {
    try {
        const guard = await requirePlatform("product.listing.hide", req)
        if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status })

        const { publicProductId: publicListingId } = await params
        if (!isPublicId(publicListingId)) return NextResponse.json({ error: "Product not found" }, { status: 404 })
        const product = await prisma.shopListing.findFirst({ where: { publicListingId, deletedAt: null }, select: { id: true, status: true } })
        if (!product) return NextResponse.json({ error: "Product not found" }, { status: 404 })

        const next = platformMove("block", product.status)
        if (!next) return NextResponse.json({ error: "block" === "block" ? "This product is already blocked" : "This product is not blocked" }, { status: 400 })

        const changed = await withAudit(guard.actor, (tx) =>
            tx.shopListing.updateMany({ where: { id: product.id, status: product.status }, data: { status: next } })
        )
        if (changed.count === 0) return NextResponse.json({ error: "The product was just changed by someone else. Refresh and try again." }, { status: 409 })

        return NextResponse.json({ status: next })
    } catch (error) {
        console.error("Product block error:", error)
        return NextResponse.json({ error: "Something went wrong" }, { status: 500 })
    }
}

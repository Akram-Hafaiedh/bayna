// app/api/shop/products/[publicProductId]/restore/route.ts
// POST: bring a product back from this shop's trash.
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getUnits } from "@/lib/catalogue/unit-store"
import { unitName } from "@/lib/catalogue/units"
import { requireShop } from "@/lib/access/guard"
import { withAudit } from "@/lib/audit/run"
import { isPublicId } from "@/lib/shared/public-id"
import { planRestore } from "@/lib/products/product-restore"

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })

export async function POST(
    req: Request,
    { params }: { params: Promise<{ publicProductId: string }> }
) {
    try {
        const { publicProductId } = await params
        const guard = await requireShop("product.listing.restore", req)
        if (!guard.ok) return bad(guard.error, guard.status)

        if (!isPublicId(publicProductId)) return bad("This product is not in your trash", 404)
        const listing = await prisma.shopListing.findFirst({
            where: { shopId: guard.shop.id, deletedAt: { not: null }, product: { publicProductId } },
            select: {
                id: true,
                needsPriceReview: true,
                product: {
                    select: {
                        id: true,
                        publicProductId: true,
                        name: true,
                        unit: true,
                        catalogItemId: true,
                        catalogItem: { select: { isActive: true, unit: true, categoryId: true } },
                    },
                },
            },
        })
        if (!listing) return bad("This product is not in your trash", 404)
        const { product } = listing

        const units = await getUnits()
        const plan = planRestore(product, product.catalogItem, (code) => unitName(units, code))
        if (!plan.ok) return bad(plan.error, 409)

        const { needsPriceReview, priceReviewReason, ...shared } = plan.changes
        await withAudit(guard.actor, async (tx) => {
            if (Object.keys(shared).length > 0) await tx.product.update({ where: { id: product.id }, data: shared })
            // A new unit makes the price of every shop that lists it doubtful, not only this one's
            if (needsPriceReview) await tx.shopListing.updateMany({ where: { productId: product.id }, data: { needsPriceReview, priceReviewReason } })
            await tx.shopListing.update({ where: { id: listing.id }, data: { deletedAt: null, deletedById: null } })
        })

        return NextResponse.json({
            product: { id: product.publicProductId, name: product.name },
            needsPriceReview: listing.needsPriceReview || needsPriceReview === true,
        })
    } catch (error) {
        console.error("Restore product error:", error)
        return bad("Something went wrong", 500)
    }
}

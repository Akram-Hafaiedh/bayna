// app/api/shop/products/[publicProductId]/restore/route.ts
// POST: bring a product back from the trash.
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
        const product = await prisma.product.findFirst({
            where: { publicProductId: publicProductId, shopId: guard.shop.id, deletedAt: { not: null } },
            select: {
                id: true,
                publicProductId: true,
                name: true,
                unit: true,
                catalogItemId: true,
                catalogItem: { select: { isActive: true, unit: true, categoryId: true } },
            },
        })
        if (!product) return bad("This product is not in your trash", 404)

        const units = await getUnits()
        const plan = planRestore(product, product.catalogItem, (code) => unitName(units, code))
        if (!plan.ok) return bad(plan.error, 409)

        await withAudit(guard.actor, (tx) =>
            tx.product.update({
                where: { id: product.id },
                data: { deletedAt: null, deletedById: null, ...plan.changes },
            })
        )

        return NextResponse.json({
            product: { id: product.publicProductId, name: product.name },
            needsPriceReview: plan.changes.needsPriceReview === true,
        })
    } catch (error) {
        console.error("Restore product error:", error)
        return bad("Something went wrong", 500)
    }
}

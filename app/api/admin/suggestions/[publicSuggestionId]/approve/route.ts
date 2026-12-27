// app/api/admin/suggestions/[id]/approve/route.ts
// POST { catalogItemId? } or { name, nameAr, brand, unit, categoryId, description }
//   without catalogItemId: creates a new catalogue item. Fields default to the request's
//   values; the admin can send corrected ones.
//   with catalogItemId:    merges the request into that existing item
// Either way the company's product is linked to the item, so it joins price comparisons.
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePlatform } from "@/lib/access/guard"
import { withAudit } from "@/lib/audit/run"
import { slugify } from "@/lib/shared/slug"
import { parseCatalogFields, uniqueCatalogSlug } from "@/lib/catalogue/catalog-input"
import { unitChangeReason } from "@/lib/products/price-review"
import { getUnits } from "@/lib/catalogue/unit-store"
import { unitName } from "@/lib/catalogue/units"
import { companyProductFor } from "@/lib/products/listings"
import { toQtyOrNull } from "@/lib/shared/quantity"
import { loadShopMembersWith } from "@/lib/access/members"
import { notifications, notify, shopPublicIds } from "@/lib/notifications"

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })

export async function POST(
    req: Request,
    { params }: { params: Promise<{ publicSuggestionId: string }> }
) {
    try {
        const guard = await requirePlatform("catalog.suggestion.review", req)
        if (!guard.ok) return bad(guard.error, guard.status)
        const { publicSuggestionId } = await params

        const body = await req.json().catch(() => ({}))
        const mergeId = typeof body.catalogItemId === "string" && body.catalogItemId ? body.catalogItemId : null

        const suggestion = await prisma.catalogSuggestion.findFirst({ where: { publicSuggestionId } })
        if (!suggestion) return bad("Request not found", 404)
        if (suggestion.status !== "PENDING") return bad("This request was already reviewed", 409)
        const id = suggestion.id

        let item: { id: string; name: string; unit: typeof suggestion.unit; categoryId: string }
        if (mergeId) {
            const existing = await prisma.catalogItem.findFirst({
                where: { id: mergeId, isActive: true },
                select: { id: true, name: true, unit: true, categoryId: true },
            })
            if (!existing) return bad("Catalogue item not found", 404)
            item = existing

            // The company may already have the target item, sold with the same content
            const own = suggestion.productId
                ? await prisma.product.findUnique({ where: { id: suggestion.productId }, select: { id: true, companyId: true, contentQty: true, contentUnit: true } })
                : null
            if (own && (await companyProductFor(prisma, own.companyId, existing.id, { contentQty: toQtyOrNull(own.contentQty), contentUnit: own.contentUnit }, own.id))) {
                return bad("This company already has that catalogue item. Ask them to sell that product instead of merging.", 409)
            }
        } else {
            // Corrected fields from the admin win over what the shop typed
            const fields = await parseCatalogFields({
                name: suggestion.name,
                nameAr: suggestion.nameAr,
                brand: suggestion.brand,
                unit: suggestion.unit,
                categoryId: suggestion.categoryId,
                ...body,
            }, { unit: suggestion.unit, compareUnit: null })
            if (!fields.ok) return bad(fields.error)

            const category = await prisma.category.findUnique({
                where: { id: fields.value.categoryId },
                select: { slug: true },
            })
            const slug = await uniqueCatalogSlug(slugify(`${category?.slug ?? ""}-${fields.value.name}`))
            item = await withAudit(guard.actor, (tx) =>
                tx.catalogItem.create({
                    data: { ...fields.value, slug },
                    select: { id: true, name: true, unit: true, categoryId: true },
                })
            )
        }

        const approved = item
        // The product takes the catalogue item's unit. If that differs from the unit the shop priced it
        // in, the price is doubtful, so it is flagged and the shop is told.
        const product = suggestion.productId
            ? await prisma.product.findUnique({
                where: { id: suggestion.productId },
                select: { unit: true, listings: { where: { deletedAt: null }, select: { shopId: true } } },
            })
            : null
        const units = await getUnits()
        const unitReason = (from: string) => unitChangeReason(unitName(units, from), unitName(units, approved.unit))
        const unitDiffers = !!product && product.unit !== approved.unit
        await withAudit(guard.actor, async (tx) => {
            await tx.catalogSuggestion.update({
                where: { id },
                data: { status: "APPROVED", catalogItemId: approved.id, reviewedAt: new Date() },
            })
            if (suggestion.productId) {
                await tx.product.update({
                    where: { id: suggestion.productId },
                    // Linked products inherit unit and category from the catalogue item
                    data: {
                        catalogItemId: approved.id,
                        unit: approved.unit,
                        categoryId: approved.categoryId,
                    },
                })
                if (unitDiffers && product) {
                    // Every shop that sells it priced the old unit
                    await tx.shopListing.updateMany({ where: { productId: suggestion.productId }, data: { needsPriceReview: true, priceReviewReason: unitReason(product.unit) } })
                    const shopIds = product.listings.map((l) => l.shopId)
                    const members = await loadShopMembersWith(tx, shopIds, "product.price.edit")
                    const publicIds = await shopPublicIds(tx, shopIds)
                    for (const shopId of shopIds) await notify(
                        tx,
                        members.get(shopId) ?? [],
                        notifications.priceReviewNeeded({
                            shop: publicIds.get(shopId)!,
                            itemName: approved.name,
                            reason: unitReason(product.unit),
                            count: 1,
                            from: product.unit,
                            to: approved.unit,
                        })
                    )
                }
            }
        })

        return NextResponse.json({ message: "Request approved", catalogItemId: item.id })
    } catch (error) {
        console.error("Approve suggestion error:", error)
        return bad("Something went wrong", 500)
    }
}
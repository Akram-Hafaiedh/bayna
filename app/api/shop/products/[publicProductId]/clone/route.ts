// app/api/shop/products/[publicProductId]/clone/route.ts
// POST make a draft copy of a product: the same name (with "(copy)"), price, packs, unit, content, category, brand,
// description, minimum order, images and taxes. Not copied: the SKU (a reference belongs to one product), the
// stock and its history (the copy starts empty), and the catalogue link (a company has a catalogue item once, so
// the copy is a custom product). The copy is a new product of the company, sold by this shop only, so it needs a
// company role with product.listing.create, and product.price.edit when it has a price,
// like creating a product does.
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireShop } from "@/lib/access/guard"
import { withAudit } from "@/lib/audit/run"
import { limitBlock } from "@/lib/plans/plan-limits"
import { PricingError, setListingPacks, setProductTaxes, SHARED_ONLY } from "@/lib/pricing/price-actions"
import { recordPriceHistory } from "@/lib/pricing/price-history"
import { productDto } from "@/lib/products/product-dto"
import { addListing } from "@/lib/products/listings"
import { isPublicId } from "@/lib/shared/public-id"
import { toQtyOrNull } from "@/lib/shared/quantity"
import { cloneName } from "@/lib/products/product-clone"

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })

export async function POST(req: Request, { params }: { params: Promise<{ publicProductId: string }> }) {
    try {
        const { publicProductId } = await params
        const guard = await requireShop("product.listing.create", req)
        if (!guard.ok) return bad(guard.error, guard.status)
        if (!guard.canCompany("product.listing.create")) return bad(SHARED_ONLY, 403)
        const { id: shopId, companyId } = guard.shop

        const blocked = await limitBlock(companyId, "products")
        if (blocked) return bad(blocked, 403)

        if (!isPublicId(publicProductId)) return bad("Product not found", 404)
        const listing = await prisma.shopListing.findFirst({
            where: { shopId, deletedAt: null, product: { publicProductId } },
            include: { product: { include: { taxes: { select: { taxRateId: true } } } }, packs: { orderBy: { pack: { sortOrder: "asc" } }, include: { pack: true } } },
        })
        if (!listing) return bad("Product not found", 404)
        const source = listing.product
        if (Number(listing.price) > 0 && !guard.can("product.price.edit")) {
            return bad("You do not have permission to set prices", 403)
        }

        const product = await withAudit(guard.actor, async (tx) => {
            const created = await tx.product.create({
                data: {
                    companyId,
                    catalogItemId: null,
                    name: cloneName(source.name),
                    nameAr: source.nameAr,
                    description: source.description,
                    brand: source.brand,
                    sku: null,
                    unit: source.unit,
                    contentQty: source.contentQty,
                    contentUnit: source.contentUnit,
                    costPrice: null,
                    categoryId: source.categoryId,
                    images: source.images,
                },
            })
            const copy = await addListing(tx, { shopId, productId: created.id, price: listing.price.toString(), minOrderQty: toQtyOrNull(listing.minOrderQty), status: "DRAFT" })
            if (listing.packs.length > 0) {
                await setListingPacks(tx, {
                    companyId, productId: created.id, listingId: copy.id, mayEditShared: true,
                    packs: listing.packs.map((p) => ({ id: null, name: p.pack.name, size: Number(p.pack.size), price: p.price.toString() })),
                })
            }
            const taxIds = source.taxes.map((t) => t.taxRateId)
            if (source.taxExempt) {
                await setProductTaxes(tx, { companyId, productId: created.id, exempt: true })
            } else if (taxIds.length > 0) {
                await setProductTaxes(tx, { companyId, productId: created.id, taxIds })
            }
            await recordPriceHistory(tx, companyId, [created.id]) // the first price (a no-op when the taxes above already did)
            return tx.shopListing.findUniqueOrThrow({ where: { id: copy.id }, include: { product: true } })
        })
        return NextResponse.json({ product: productDto(product) }, { status: 201 })
    } catch (error) {
        if (error instanceof PricingError) return bad(error.message, error.status)
        console.error("Clone product error:", error)
        return bad("Something went wrong", 500)
    }
}

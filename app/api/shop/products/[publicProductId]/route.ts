// app/api/shop/products/[publicProductId]/route.ts
// A product in one shop. Its details, taxes and cost belong to the company and show in every shop that sells it: changing
// them needs a company role. The price, packs' prices, minimum order, status and Trash are this shop's.
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import type { Prisma } from "@/app/generated/prisma/client"
import { findUnit, parseContent, parseUnit } from "@/lib/catalogue/units"
import { getUnits } from "@/lib/catalogue/unit-store"
import { toQty, toQtyOrNull } from "@/lib/shared/quantity"
import { requireShop } from "@/lib/access/guard"
import { withAudit } from "@/lib/audit/run"
import type { ShopPermission } from "@/lib/access/catalogue"
import { priceEffect } from "@/lib/products/price-review"
import { setTotalStock, StockError } from "@/lib/inventory/stock-actions"
import { PricingError, recomputeProducts, setListingPacks, setProductTaxes, SHARED_ONLY } from "@/lib/pricing/price-actions"
import { parseTaxChoice } from "@/lib/pricing/price-rules"
import {
    parseMinOrderQty,
    parsePrice,
    parseStock,
    parsePacks,
    parseText,
} from "@/lib/products/product-input"
import { isProductStatus, shopMayChange } from "@/lib/products/product-status"
import { deleteUnused } from "@/lib/photos/photos"
import { parsePhotos, shopFolder } from "@/lib/photos/photo-rules"
import { changedFields, refuseTwin } from "@/lib/products/listings"
import { productDto } from "@/lib/products/product-dto"
import { resolveTaxIds } from "@/lib/pricing/taxes"
import { isPublicId } from "@/lib/shared/public-id"

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })

async function getOwnedProduct(publicProductId: string, key: ShopPermission, req: Request) {
    const guard = await requireShop(key, req)
    if (!guard.ok) return { ok: false as const, error: guard.error, status: guard.status }

    if (!isPublicId(publicProductId)) return { ok: false as const, error: "Product not found", status: 404 as const }
    const listing = await prisma.shopListing.findFirst({
        where: { shopId: guard.shop.id, deletedAt: null, product: { publicProductId } },
        include: {
            shop: { select: { publicShopId: true } },
            packs: { orderBy: { pack: { sortOrder: "asc" } }, include: { pack: true } },
            product: {
                include: {
                    category: { select: { id: true, name: true } },
                    catalogItem: { select: { id: true, name: true, slug: true } },
                },
            },
        },
    })
    if (!listing) return { ok: false as const, error: "Product not found", status: 404 as const }

    return { ok: true as const, listing, product: listing.product, guard }
}

export async function GET(
    req: Request,
    { params }: { params: Promise<{ publicProductId: string }> }
) {
    try {
        const { publicProductId } = await params
        const result = await getOwnedProduct(publicProductId, "product.listing.view", req)
        if (!result.ok) return bad(result.error, result.status)
        const { shop: _shop, packs: _packs, ...listing } = result.listing
        void _shop
        void _packs
        return NextResponse.json({ product: productDto(listing) })
    } catch (error) {
        console.error("Get product error:", error)
        return bad("Something went wrong", 500)
    }
}

export async function PATCH(
    req: Request,
    { params }: { params: Promise<{ publicProductId: string }> }
) {
    try {
        const { publicProductId } = await params
        const result = await getOwnedProduct(publicProductId, "product.listing.edit", req)
        if (!result.ok) return bad(result.error, result.status)
        const { product: current, listing, guard } = result
        const { companyId, id: shopId } = guard.shop
        const isLinked = current.catalogItemId !== null

        const body = await req.json()
        // What every shop of the company shares, and what is this shop's
        const data: Prisma.ProductUncheckedUpdateInput = {}
        const offer: Prisma.ShopListingUncheckedUpdateInput = {}
        // Stock is not a plain column: it is the total of the warehouses, changed through the ledger (lib/inventory)
        let newStock: number | undefined

        // The unit first: quantities below follow it. Linked products take it from the catalogue.
        const units = await getUnits()
        let unit = current.unit
        if (body.unit !== undefined) {
            const r = parseUnit(body.unit, units, current.unit)
            if (!r.ok) return bad(r.error)
            if (isLinked && r.value !== current.unit) {
                return bad("The unit is defined by the catalogue item")
            }
            data.unit = unit = r.value
        }
        const soldIn = findUnit(units, unit)
        const decimals = soldIn?.decimals ?? 0
        if (body.contentQty !== undefined) {
            const r = parseContent(body.contentQty, body.contentUnit, unit, units)
            if (!r.ok) return bad(r.error)
            data.contentQty = r.value.contentQty
            data.contentUnit = r.value.contentUnit
        } else if (soldIn?.kind !== "COUNT") {
            data.contentQty = null // a ton holds nothing but itself
            data.contentUnit = null
        }
        const packs = body.packs === undefined ? null : parsePacks(body.packs, decimals)
        if (packs && !packs.ok) return bad(packs.error)

        if (body.name !== undefined) {
            const r = parseText(body.name, "Name", 200)
            if (!r.ok) return bad(r.error)
            if (!r.value) return bad("Product name is required")
            data.name = r.value
        }
        if (body.nameAr !== undefined) {
            const r = parseText(body.nameAr, "Arabic name", 200)
            if (!r.ok) return bad(r.error)
            data.nameAr = r.value
        }
        if (body.description !== undefined) {
            const r = parseText(body.description, "Description", 2000)
            if (!r.ok) return bad(r.error)
            data.description = r.value
        }
        if (body.brand !== undefined) {
            const r = parseText(body.brand, "Brand", 100)
            if (!r.ok) return bad(r.error)
            data.brand = r.value
        }
        if (body.sku !== undefined) {
            const r = parseText(body.sku, "SKU", 100)
            if (!r.ok) return bad(r.error)
            data.sku = r.value
        }
        if (body.price !== undefined) {
            const r = parsePrice(body.price)
            if (!r.ok) return bad(r.error)
            offer.price = r.value
        }
        if (body.costPrice !== undefined) {
            if (body.costPrice === null) {
                data.costPrice = null
            } else {
                const r = parsePrice(body.costPrice)
                if (!r.ok) return bad(r.error)
                data.costPrice = r.value
            }
        }
        if (body.stock !== undefined) {
            const r = parseStock(body.stock, decimals)
            if (!r.ok) return bad(r.error)
            newStock = r.value
        }
        if (body.minOrderQty !== undefined) {
            const r = parseMinOrderQty(body.minOrderQty, decimals)
            if (!r.ok) return bad(r.error)
            offer.minOrderQty = r.value
        }
        if (body.status !== undefined) {
            if (!isProductStatus(body.status)) return bad("Unknown status")
            if (!shopMayChange(listing.status, body.status)) {
                return bad(listing.status === "BLOCKED" ? "The platform team removed this product from sale" : "Only the platform team can block a product", 403)
            }
            offer.status = body.status
        }

        if (body.images !== undefined) {
            const photos = parsePhotos(body.images, shopFolder(listing.shop.publicShopId), current.images)
            if (!photos.ok) return bad(photos.error)
            data.images = photos.value
        }

        // The category comes from the catalogue for linked products
        if (body.categoryId !== undefined) {
            const categoryId = body.categoryId ? String(body.categoryId) : null
            if (isLinked && categoryId !== current.categoryId) {
                return bad("The category is defined by the catalogue item")
            }
            if (categoryId) {
                const exists = await prisma.category.findUnique({
                    where: { id: categoryId },
                    select: { id: true },
                })
                if (!exists) return bad("Category not found")
            }
            data.categoryId = categoryId
        }

        // Which taxes the product carries is part of its price: same permission, and only a real change is checked
        const taxChoice = parseTaxChoice(body)
        if (!taxChoice.ok) return bad(taxChoice.error)
        const carried = new Set((await prisma.productTax.findMany({ where: { productId: current.id }, select: { taxRateId: true } })).map((t) => t.taxRateId))
        // The form sends the taxes' public ids; only the company's own taxes are accepted
        let wanted: string[] | undefined
        if (taxChoice.value.taxIds !== undefined) {
            const resolved = await resolveTaxIds(companyId, taxChoice.value.taxIds)
            if (!resolved) return bad("Tax not found", 404)
            wanted = resolved
        }
        const taxesChanged =
            (wanted !== undefined && (wanted.length !== carried.size || wanted.some((t) => !carried.has(t)))) ||
            (taxChoice.value.taxExempt !== undefined && taxChoice.value.taxExempt !== current.taxExempt)
        if (taxesChanged && !guard.canCompany("product.price.edit")) return bad(SHARED_ONLY, 403)

        // The shared details: the cost follows the price permission, the rest the product permission
        const shared = changedFields(current, data)
        const { costPrice: newCost, ...details } = shared
        if (newCost !== undefined && !guard.canCompany("product.price.edit")) return bad(SHARED_ONLY, 403)
        if (Object.keys(details).length > 0 && !guard.canCompany("product.listing.edit")) return bad(SHARED_ONLY, 403)

        // Price and stock have their own permissions. Only a real change is checked, so an edit form
        // that resends the unchanged values still works for someone without them.
        const priceChanged = offer.price !== undefined && Number(offer.price) !== Number(listing.price)
        if (priceChanged && !guard.can("product.price.edit")) {
            return bad("You do not have permission to change prices", 403)
        }
        if (newStock !== undefined && newStock !== toQty(listing.stock) && !guard.can("product.stock.edit")) {
            return bad("You do not have permission to change stock", 403)
        }

        const packsChanged =
            packs?.ok === true &&
            JSON.stringify(packs.value.map((p) => [p.id, p.name, p.size, Number(p.price)])) !==
                JSON.stringify(listing.packs.map((p) => [p.pack.publicPackId, p.pack.name, toQtyOrNull(p.pack.size), Number(p.price)]))
        if (packsChanged && !guard.can("product.price.edit")) {
            return bad("You do not have permission to change prices", 403)
        }

        // Saving a different price, or choosing "keep this price", confirms the price: it stamps the
        // date and clears a pending price review. Sending the same price again changes nothing.
        const confirm = body.confirmPrice === true
        if (confirm && !guard.can("product.price.edit")) {
            return bad("You do not have permission to confirm prices", 403)
        }
        const effect = priceEffect({
            currentPrice: Number(listing.price),
            nextPrice: offer.price !== undefined ? Number(offer.price) : undefined,
            confirm,
        })
        if (effect.stampDate) offer.priceUpdatedAt = new Date()
        if (effect.clearReview && listing.needsPriceReview) {
            offer.needsPriceReview = false
            offer.priceReviewReason = null
        }

        const updated = await withAudit(guard.actor, async (tx) => {
            if (current.catalogItemId && ("contentQty" in shared || "contentUnit" in shared)) {
                const content = { contentQty: data.contentQty === undefined ? current.contentQty : data.contentQty, contentUnit: data.contentUnit === undefined ? current.contentUnit : data.contentUnit }
                await refuseTwin(tx, companyId, current.catalogItemId, { contentQty: toQtyOrNull(content.contentQty as number | null), contentUnit: content.contentUnit as string | null }, current.id)
            }
            if (Object.keys(shared).length > 0) await tx.product.update({ where: { id: current.id }, data: shared })
            await tx.shopListing.update({ where: { id: listing.id }, data: offer })
            // The price with tax follows the price; a tax change below does the same work, so one change is one history row
            if (priceChanged && !taxesChanged) await recomputeProducts(tx, companyId, [current.id])
            if (taxesChanged) await setProductTaxes(tx, { companyId, productId: current.id, taxIds: wanted, exempt: taxChoice.value.taxExempt })
            if (packs?.ok && packsChanged) {
                await setListingPacks(tx, { companyId, productId: current.id, listingId: listing.id, packs: packs.value, mayEditShared: guard.canCompany("product.listing.edit") })
            }
            if (newStock !== undefined && newStock !== toQty(listing.stock)) await setTotalStock(tx, { shopId, productId: current.id, target: newStock })
            return tx.shopListing.findUniqueOrThrow({ where: { id: listing.id }, include: { product: true } })
        })
        await deleteUnused(current.images, updated.product.images)
        return NextResponse.json({ product: productDto(updated) })
    } catch (error) {
        if (error instanceof StockError) return bad(error.message, error.status)
        if (error instanceof PricingError) return bad(error.message, error.status)
        console.error("Update product error:", error)
        return bad("Something went wrong", 500)
    }
}

export async function DELETE(
    req: Request,
    { params }: { params: Promise<{ publicProductId: string }> }
) {
    try {
        const { publicProductId } = await params
        const result = await getOwnedProduct(publicProductId, "product.listing.delete", req)
        if (!result.ok) return bad(result.error, result.status)

        // Soft delete, in this shop only: the row stays and the company's other shops keep selling the product,
        // and it disappears from every list of this one. It sits in the shop's Trash until someone with product.listing.restore brings it back.
        await withAudit(result.guard.actor, (tx) =>
            tx.shopListing.update({
                where: { id: result.listing.id },
                data: { deletedAt: new Date(), deletedById: result.guard.userId },
            })
        )
        return NextResponse.json({
            message: "Product moved to trash",
            // Lets the screen offer "Undo" only to people who may restore
            canRestore: result.guard.can("product.listing.restore"),
        })
    } catch (error) {
        console.error("Delete product error:", error)
        return bad("Something went wrong", 500)
    }
}

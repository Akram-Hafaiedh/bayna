// app/api/shop/products/route.ts
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getUnits } from "@/lib/catalogue/unit-store"
import { parseContent, parseUnit, unitDecimals } from "@/lib/catalogue/units"
import { requireShop } from "@/lib/access/guard"
import { withAudit } from "@/lib/audit/run"
import { parsePhotos, shopFolder } from "@/lib/photos/photo-rules"
import { listProducts } from "@/lib/shops/shop-products"
import { SHOP_CHOICES } from "@/lib/products/product-status"
import { limitBlock } from "@/lib/plans/plan-limits"
import { openingStock, StockError } from "@/lib/inventory/stock-actions"
import { PricingError, setProductPacks, setProductTaxes } from "@/lib/pricing/price-actions"
import { recordPriceHistory } from "@/lib/pricing/price-history"
import { parseTaxChoice } from "@/lib/pricing/price-rules"
import { resolveTaxIds } from "@/lib/pricing/taxes"
import { productDto } from "@/lib/products/product-dto"
import { parseProductFilters } from "@/lib/products/product-filters"
import {
    parseMinOrderQty,
    parsePrice,
    parseStock,
    parsePacks,
    parseText,
} from "@/lib/products/product-input"

const bad = (error: string, status = 400, extra?: Record<string, unknown>) =>
    NextResponse.json({ error, ...extra }, { status })

// GET /api/shop/products?q=&category=&status=&stock=&linked=&unit=&sort=&dir=&page=&pageSize=
export async function GET(req: Request) {
    try {
        const guard = await requireShop("product.listing.view", req)
        if (!guard.ok) return bad(guard.error, guard.status)

        const filters = parseProductFilters(new URL(req.url).searchParams)
        const result = await listProducts(guard.shop.id, filters)

        return NextResponse.json({
            products: result.items,
            total: result.total,
            page: result.page,
            pageSize: result.pageSize,
            pageCount: result.pageCount,
        })
    } catch (error) {
        console.error("List products error:", error)
        return bad("Something went wrong", 500)
    }
}

export async function POST(req: Request) {
    try {
        const guard = await requireShop("product.listing.create", req)
        if (!guard.ok) return bad(guard.error, guard.status)
        const shopId = guard.shop.id

        // The business's plan may cap how many products it can list (off until plans are switched on)
        if (guard.shop.businessId) {
            const blocked = await limitBlock(guard.shop.businessId, "products")
            if (blocked) return bad(blocked, 403)
        }

        const body = await req.json()

        // Setting a price or opening stock needs its own permission (an inventory clerk may not).
        if (Number(body.price) > 0 && !guard.can("product.price.edit")) {
            return bad("You do not have permission to set prices", 403)
        }
        if (Number(body.stock) > 0 && !guard.can("product.stock.edit")) {
            return bad("You do not have permission to set stock", 403)
        }

        // Optional link to the shared catalogue. A linked product inherits the
        // catalogue unit and category so prices stay comparable across shops.
        let catalog: { id: string; name: string; brand: string | null; unit: string; categoryId: string } | null = null
        if (body.catalogItemId) {
            catalog = await prisma.catalogItem.findFirst({
                where: { id: String(body.catalogItemId), isActive: true },
                select: { id: true, name: true, brand: true, unit: true, categoryId: true },
            })
            if (!catalog) return bad("Catalogue item not found")

        }

        // The unit first: it says how many decimals a quantity may have and whether the product is a package
        const units = await getUnits()
        const chosenUnit = catalog ? null : body.unit === undefined || body.unit === "" ? null : parseUnit(body.unit, units)
        if (chosenUnit && !chosenUnit.ok) return bad(chosenUnit.error)
        const unit = catalog?.unit ?? (chosenUnit?.ok ? chosenUnit.value : "PIECE")
        const decimals = unitDecimals(units, unit)
        const content = parseContent(body.contentQty, body.contentUnit, unit, units)
        if (!content.ok) return bad(content.error)
        const packs = parsePacks(body.packs ?? [], decimals)
        if (!packs.ok) return bad(packs.error)
        if (packs.value.length > 0 && !guard.can("product.price.edit")) return bad("You do not have permission to set prices", 403)

        if (catalog) {
            const existing = await prisma.product.findFirst({
                where: { shopId, catalogItemId: catalog.id, ...content.value },
                select: { publicProductId: true, deletedAt: true },
            })
            if (existing && !existing.deletedAt) {
                return bad(`You already list this catalogue item${content.value.contentQty === null ? "" : " with this content"}`, 409, { productId: existing.publicProductId })
            }
            // A shop lists a catalogue item once per content, so a removed listing blocks a new one.
            // It is restored from the Trash, never silently brought back by adding it again.
            if (existing) {
                return bad("You removed this item earlier. Restore it from your Trash instead of adding it again.", 409, {
                    inTrash: true,
                    productId: existing.publicProductId,
                })
            }
        }

        const name = parseText(body.name, "Name", 200)
        const nameAr = parseText(body.nameAr, "Arabic name", 200)
        const description = parseText(body.description, "Description", 2000)
        const brand = parseText(body.brand, "Brand", 100)
        const sku = parseText(body.sku, "SKU", 100)
        const price = parsePrice(body.price)
        const taxChoice = parseTaxChoice(body)
        if (!taxChoice.ok) return bad(taxChoice.error)
        // Choosing the taxes of a product is part of its price
        if ((taxChoice.value.taxIds !== undefined || taxChoice.value.taxExempt !== undefined) && !guard.can("product.price.edit")) {
            return bad("You do not have permission to set prices and taxes", 403)
        }
        let taxIds: string[] | undefined
        if (taxChoice.value.taxIds !== undefined) {
            const resolved = await resolveTaxIds(shopId, taxChoice.value.taxIds)
            if (!resolved) return bad("Tax not found", 404)
            taxIds = resolved
        }
        const stock = parseStock(body.stock, decimals)
        const minOrderQty = parseMinOrderQty(body.minOrderQty, decimals)
        for (const r of [name, nameAr, description, brand, sku, price, stock, minOrderQty]) {
            if (!r.ok) return bad(r.error)
        }

        const finalName = (name.ok && name.value) || catalog?.name
        if (!finalName) return bad("Product name is required")

        let categoryId: string | null
        if (catalog) {
            categoryId = catalog.categoryId
        } else {
            categoryId = body.categoryId ? String(body.categoryId) : null
            if (categoryId) {
                const exists = await prisma.category.findUnique({
                    where: { id: categoryId },
                    select: { id: true },
                })
                if (!exists) return bad("Category not found")
            }
        }

        // Optional: ask for the item to be added to the shared catalogue (custom products only)
        const wantsSuggestion = !catalog && body.suggestToCatalogue === true
        if (wantsSuggestion) {
            if (!categoryId) return bad("Choose a category to suggest this item for the catalogue")

            const match = await prisma.catalogItem.findFirst({
                where: { isActive: true, name: { equals: finalName, mode: "insensitive" } },
                select: { id: true, name: true },
            })
            if (match) {
                return bad("This item is already in the catalogue. Search for it and select it.", 409, {
                    catalogItemId: match.id,
                    catalogItemName: match.name,
                })
            }

            const pending = await prisma.catalogSuggestion.findFirst({
                where: {
                    shopId,
                    status: "PENDING",
                    name: { equals: finalName, mode: "insensitive" },
                },
                select: { id: true },
            })
            if (pending) return bad("You already suggested this item. It is waiting for review.", 409)
        }
        const note = parseText(body.suggestionNote, "Note", 500)
        if (!note.ok) return bad(note.error)

        // Active unless the shop chose to save it as a draft or hidden
        const status = body.status === undefined ? "ACTIVE" : SHOP_CHOICES.find((s) => s === body.status)
        if (!status) return bad("Status must be draft, active or hidden")

        let images: string[] = []
        if (body.images !== undefined) {
            const { publicShopId } = await prisma.shop.findUniqueOrThrow({ where: { id: shopId }, select: { publicShopId: true } })
            const photos = parsePhotos(body.images, shopFolder(publicShopId))
            if (!photos.ok) return bad(photos.error)
            images = photos.value
        }

        const product = await withAudit(guard.actor, async (tx) => {
            const created = await tx.product.create({
                data: {
                    shopId,
                    catalogItemId: catalog?.id ?? null,
                    name: finalName,
                    nameAr: nameAr.ok ? nameAr.value : null,
                    description: description.ok ? description.value : null,
                    brand: (brand.ok && brand.value) || catalog?.brand || null,
                    sku: sku.ok ? sku.value : null,
                    unit,
                    ...content.value,
                    price: price.ok ? price.value : "0.000",
                    // No taxes yet, so the price with tax is the price; setProductTaxes below works it out
                    priceTtc: price.ok ? price.value : "0.000",
                    // Opening stock goes through the ledger below; Product.stock is the total of the warehouses
                    stock: 0,
                    minOrderQty: minOrderQty.ok ? minOrderQty.value : null,
                    categoryId,
                    status,
                    priceUpdatedAt: new Date(),
                    images,
                    ...(wantsSuggestion && categoryId
                        ? {
                            suggestion: {
                                create: {
                                    shopId,
                                    name: finalName,
                                    nameAr: nameAr.ok ? nameAr.value : null,
                                    brand: brand.ok ? brand.value : null,
                                    unit,
                                    categoryId,
                                    note: note.value,
                                },
                            },
                        }
                        : {}),
                },
            })
            let touched = false
            if (taxChoice.value.taxIds !== undefined || taxChoice.value.taxExempt !== undefined) {
                await setProductTaxes(tx, { shopId, productId: created.id, taxIds, exempt: taxChoice.value.taxExempt })
                touched = true
            }
            if (packs.value.length > 0) await setProductPacks(tx, { shopId, productId: created.id, packs: packs.value.map((p) => ({ ...p, id: null })) })
            // The first price, with the price with tax the taxes above give it: one row, not an untaxed one then a taxed one
            await recordPriceHistory(tx, shopId, [created.id])
            if (stock.ok && stock.value > 0) {
                await openingStock(tx, { shopId, productId: created.id, quantity: stock.value })
                touched = true
            }
            return touched ? tx.product.findUniqueOrThrow({ where: { id: created.id } }) : created
        })

        return NextResponse.json({ product: productDto(product) }, { status: 201 })
    } catch (error) {
        if (error instanceof StockError) return bad(error.message, error.status)
        if (error instanceof PricingError) return bad(error.message, error.status)
        // Unique (shop, catalogue item, content) hit by a concurrent request
        if ((error as { code?: string })?.code === "P2002") {
            return bad("You already list this catalogue item", 409)
        }
        console.error("Create product error:", error)
        return bad("Something went wrong", 500)
    }
}

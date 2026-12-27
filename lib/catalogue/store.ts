// lib/catalogue/store.ts
// Reads for one shop's public page. Only what a buyer may see: an ACTIVE shop and its ACTIVE products.
// Every field is picked by hand, so cost prices and staff details can never reach the page.
import { photosOf } from "@/lib/photos/photos"
import { cache } from "react"
import { prisma } from "@/lib/prisma"
import { deliveryFeesOf } from "@/lib/shops/delivery"
import { toQty } from "@/lib/shared/quantity"
import { SOLD_LISTING, SOLD_PRODUCT, soldFields } from "./sold"
import type { Prisma } from "@/app/generated/prisma/client"
import { filterCategories, pathOfEach, STORE_PAGE_SIZE, type StoreQuery } from "./store-query"

/** The shop, or null when it is not live. Cached for the request: the page and its title both ask. */
export const getStore = cache(async (publicShopId: string) => {
    const shop = await prisma.shop.findFirst({
        where: { publicShopId, status: "ACTIVE", deletedAt: null },
        select: {
            id: true, publicShopId: true, name: true, description: true, phone: true, whatsapp: true,
            address: true, city: true, governorate: true, latitude: true, longitude: true,
            offersDelivery: true, deliveryFee: true, deliveryFees: true, deliveryGovernorates: true,
        },
    })
    if (!shop) return null
    const { offersDelivery, deliveryFee, deliveryFees, deliveryGovernorates, ...rest } = shop
    return { ...rest, deliveryFees: deliveryFeesOf({ offersDelivery, deliveryFee, deliveryFees, deliveryGovernorates }) }
})

export type Store = NonNullable<Awaited<ReturnType<typeof getStore>>>

const ORDER: Record<StoreQuery["sort"], Prisma.ShopListingOrderByWithRelationInput[]> = {
    name: [{ product: { name: "asc" } }, { id: "asc" }],
    price_asc: [{ priceTtc: "asc" }, { id: "asc" }],
    price_desc: [{ priceTtc: "desc" }, { id: "asc" }],
    newest: [{ createdAt: "desc" }, { id: "asc" }],
}

export async function listStoreProducts(shopId: string, query: StoreQuery) {
    const listed = { shopId, status: "ACTIVE", deletedAt: null } as const
    const [tree, perCategory] = await Promise.all([
        prisma.category.findMany({
            where: { deletedAt: null },
            orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
            select: { id: true, parentId: true, slug: true, name: true, nameAr: true },
        }),
        prisma.product.groupBy({ by: ["categoryId"], where: { listings: { some: listed } }, _count: { _all: true } }),
    ])

    const all = perCategory.reduce((sum, row) => sum + row._count._all, 0)
    // The chips: only categories this shop really sells in
    const paths = pathOfEach(tree)
    const offered = filterCategories(perCategory.map((row) => paths.get(row.categoryId ?? "")).filter((p) => p !== undefined))
    const categories = tree.filter((c) => offered.has(c.id)).map((c) => ({ slug: c.slug, name: c.name, nameAr: c.nameAr }))

    const chosen = query.category ? tree.find((c) => c.slug === query.category) : null
    const inCategory = chosen ? tree.filter((c) => paths.get(c.id)?.includes(chosen.id)).map((c) => c.id) : []
    const contains = { contains: query.q, mode: "insensitive" } as const
    const where: Prisma.ShopListingWhereInput = {
        ...listed,
        product: {
            ...(query.category ? { categoryId: { in: inCategory } } : {}),
            ...(query.q ? { OR: [{ name: contains }, { nameAr: contains }, { brand: contains }, { sku: contains }] } : {}),
        },
    }

    const total = await prisma.shopListing.count({ where })
    const pageCount = Math.max(1, Math.ceil(total / STORE_PAGE_SIZE))
    const page = Math.min(query.page, pageCount)
    const rows = await prisma.shopListing.findMany({
        where,
        orderBy: ORDER[query.sort],
        skip: (page - 1) * STORE_PAGE_SIZE,
        take: STORE_PAGE_SIZE,
        select: {
            publicListingId: true, price: true, priceTtc: true, stock: true, needsPriceReview: true, ...SOLD_LISTING,
            product: {
                select: {
                    name: true, nameAr: true, brand: true, images: true, ...SOLD_PRODUCT,
                    catalogItem: { select: { slug: true, isActive: true, deletedAt: true, images: true } },
                },
            },
        },
    })

    return {
        categories, all, total, page, pageCount,
        items: rows.map((p) => ({
            /** The product in this shop: what the cart is told */
            id: p.publicListingId,
            name: p.product.name,
            nameAr: p.product.nameAr,
            brand: p.product.brand,
            sold: soldFields(p),
            priceHt: Number(p.price),
            priceTtc: Number(p.priceTtc),
            stock: toQty(p.stock),
            needsPriceReview: p.needsPriceReview,
            photos: photosOf(p.product.images, p.product.catalogItem?.images),
            /** The "same product in every shop" page, when the product is linked to a live catalogue item */
            compareSlug: p.product.catalogItem?.isActive && !p.product.catalogItem.deletedAt ? p.product.catalogItem.slug : null,
        })),
    }
}

export type StoreProduct = Awaited<ReturnType<typeof listStoreProducts>>["items"][number]

// lib/catalogue/store.ts
// Reads for one shop's public page. Only what a buyer may see: an ACTIVE shop and its ACTIVE products.
// Every field is picked by hand, so cost prices and staff details can never reach the page.
import { photosOf } from "@/lib/photos/photos"
import { cache } from "react"
import { prisma } from "@/lib/prisma"
import { deliveryFeesOf } from "@/lib/shops/delivery"
import { toQty } from "@/lib/shared/quantity"
import { SOLD_SELECT, soldFields } from "./sold"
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

const ORDER: Record<StoreQuery["sort"], Prisma.ProductOrderByWithRelationInput[]> = {
    name: [{ name: "asc" }, { id: "asc" }],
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
        prisma.product.groupBy({ by: ["categoryId"], where: listed, _count: { _all: true } }),
    ])

    const all = perCategory.reduce((sum, row) => sum + row._count._all, 0)
    // The chips: only categories this shop really sells in
    const paths = pathOfEach(tree)
    const offered = filterCategories(perCategory.map((row) => paths.get(row.categoryId ?? "")).filter((p) => p !== undefined))
    const categories = tree.filter((c) => offered.has(c.id)).map((c) => ({ slug: c.slug, name: c.name, nameAr: c.nameAr }))

    const chosen = query.category ? tree.find((c) => c.slug === query.category) : null
    const inCategory = chosen ? tree.filter((c) => paths.get(c.id)?.includes(chosen.id)).map((c) => c.id) : []
    const contains = { contains: query.q, mode: "insensitive" } as const
    const where: Prisma.ProductWhereInput = {
        ...listed,
        ...(query.category ? { categoryId: { in: inCategory } } : {}),
        ...(query.q ? { OR: [{ name: contains }, { nameAr: contains }, { brand: contains }, { sku: contains }] } : {}),
    }

    const total = await prisma.product.count({ where })
    const pageCount = Math.max(1, Math.ceil(total / STORE_PAGE_SIZE))
    const page = Math.min(query.page, pageCount)
    const rows = await prisma.product.findMany({
        where,
        orderBy: ORDER[query.sort],
        skip: (page - 1) * STORE_PAGE_SIZE,
        take: STORE_PAGE_SIZE,
        select: {
            publicProductId: true, name: true, nameAr: true, brand: true, price: true, priceTtc: true, ...SOLD_SELECT,
            stock: true, needsPriceReview: true, images: true,
            catalogItem: { select: { slug: true, isActive: true, deletedAt: true, images: true } },
        },
    })

    return {
        categories, all, total, page, pageCount,
        items: rows.map((p) => ({
            id: p.publicProductId,
            name: p.name,
            nameAr: p.nameAr,
            brand: p.brand,
            sold: soldFields(p),
            priceHt: Number(p.price),
            priceTtc: Number(p.priceTtc),
            stock: toQty(p.stock),
            needsPriceReview: p.needsPriceReview,
            photos: photosOf(p.images, p.catalogItem?.images),
            /** The "same product in every shop" page, when the product is linked to a live catalogue item */
            compareSlug: p.catalogItem?.isActive && !p.catalogItem.deletedAt ? p.catalogItem.slug : null,
        })),
    }
}

export type StoreProduct = Awaited<ReturnType<typeof listStoreProducts>>["items"][number]

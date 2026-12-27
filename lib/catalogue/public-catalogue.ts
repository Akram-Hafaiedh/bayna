// lib/catalogue/public-catalogue.ts
// What buyers see: the public product search and the "same item, many shops" comparison.
// Everything here only shows what a buyer could actually order: ACTIVE products of ACTIVE shops,
// not deleted, price confirmed (needsPriceReview products are flagged and cannot be ordered).
// Server-only (imports prisma); the pure helpers it uses live in landed-cost.ts.
import { photosOf, type Photo } from "@/lib/photos/photos"
import { cache } from "react"
import { toQty } from "@/lib/shared/quantity"
import { SOLD_SELECT, soldFields, type SoldFields } from "./sold"
import { prisma } from "@/lib/prisma"
import { Prisma } from "@/app/generated/prisma/client"
import { deliveryFeeTo } from "@/lib/shops/delivery"
import { findGovernorate } from "@/lib/shared/governorates"
import type { LatLng } from "@/lib/shared/geo"
import { landedCost, offerDistanceKm, type LandedCost } from "./landed-cost"

export const SEARCH_PAGE_SIZE = 24

export type PublicSort = "price_asc" | "price_desc" | "newest" | "nearest"
export const PUBLIC_SORTS: readonly PublicSort[] = ["price_asc", "price_desc", "newest", "nearest"]

export type PublicSearch = {
    q: string
    /** Category slug from the URL */
    category: string | null
    /** The buyer's governorate: distances and travel costs are computed from its centre */
    near: string | null
    sort: PublicSort
    page: number
}

type RawParams = URLSearchParams | Record<string, string | string[] | undefined>

function pick(raw: RawParams, key: string): string | undefined {
    if (raw instanceof URLSearchParams) return raw.get(key) ?? undefined
    const v = raw[key]
    return Array.isArray(v) ? v[0] : v
}

export function parsePublicSearch(raw: RawParams): PublicSearch {
    const near = pick(raw, "near")?.trim() || null
    const sortRaw = pick(raw, "sort")
    let sort: PublicSort = "price_asc"
    if (sortRaw === "price_desc" || sortRaw === "newest" || sortRaw === "nearest") sort = sortRaw
    // "nearest" only makes sense with a location; without one it falls back to price
    if (sort === "nearest" && !findGovernorate(near)) sort = "price_asc"
    const page = Math.max(1, Math.floor(Number(pick(raw, "page")) || 1))
    return {
        q: (pick(raw, "q") ?? "").trim().slice(0, 100),
        category: pick(raw, "category")?.trim() || null,
        near: near && findGovernorate(near) ? findGovernorate(near)!.name : null,
        sort,
        page,
    }
}

/** Builds "/search?…" keeping the current filters unless overridden. */
export function searchHref(current: PublicSearch, overrides: Partial<PublicSearch> = {}): string {
    const next = { ...current, ...overrides }
    if (!("page" in overrides)) next.page = 1
    const p = new URLSearchParams()
    if (next.q) p.set("q", next.q)
    if (next.category) p.set("category", next.category)
    if (next.near) p.set("near", next.near)
    if (next.sort !== "price_asc") p.set("sort", next.sort)
    if (next.page > 1) p.set("page", String(next.page))
    const qs = p.toString()
    return `/search${qs ? `?${qs}` : ""}`
}

/** The buyer's location for distance maths: their governorate's centre and name, or null. */
export type BuyerPlace = { point: LatLng; governorate: string }

export function buyerPlace(near: string | null): BuyerPlace | null {
    const g = near ? findGovernorate(near) : undefined
    return g ? { point: { latitude: g.latitude, longitude: g.longitude }, governorate: g.name } : null
}

// ---- the queries -------------------------------------------------------------------------------

const SHOP_PUBLIC = {
    id: true,
    publicShopId: true,
    name: true,
    city: true,
    governorate: true,
    latitude: true,
    longitude: true,
    offersDelivery: true,
    deliveryFee: true,
    deliveryFees: true,
    deliveryGovernorates: true,
} as const

/** What a buyer may see and order. */
export function buyableWhere(): Prisma.ProductWhereInput {
    return {
        status: "ACTIVE",
        deletedAt: null,
        shop: { status: "ACTIVE", deletedAt: null },
    }
}

/** Ids of a category and all its descendants (for the category filter). */
async function categoryTreeIds(slug: string): Promise<string[] | null> {
    const root = await prisma.category.findFirst({
        where: { slug, deletedAt: null },
        select: { id: true },
    })
    if (!root) return null
    const all = await prisma.category.findMany({ where: { deletedAt: null }, select: { id: true, parentId: true } })
    const childrenOf = new Map<string | null, string[]>()
    for (const c of all) {
        const list = childrenOf.get(c.parentId) ?? []
        list.push(c.id)
        childrenOf.set(c.parentId, list)
    }
    const ids = [root.id]
    for (let i = 0; i < ids.length; i++) ids.push(...(childrenOf.get(ids[i]) ?? []))
    return ids
}

function searchWhere(s: PublicSearch, categoryIds: string[] | null): Prisma.ProductWhereInput {
    const where = buyableWhere()
    if (s.q) {
        where.OR = [
            { name: { contains: s.q, mode: "insensitive" } },
            { nameAr: { contains: s.q, mode: "insensitive" } },
            { brand: { contains: s.q, mode: "insensitive" } },
            { sku: { contains: s.q, mode: "insensitive" } },
            { description: { contains: s.q, mode: "insensitive" } },
            { catalogItem: { name: { contains: s.q, mode: "insensitive" } } },
        ]
    }
    if (categoryIds) where.categoryId = { in: categoryIds }
    return where
}

/** One page of matching product ids, nearest shop first. Distance is not a column, so all matches are sorted here. */
async function nearestIds(where: Prisma.ProductWhereInput, near: BuyerPlace, page: number): Promise<string[]> {
    const rows = await prisma.product.findMany({
        where,
        orderBy: [{ priceTtc: "asc" }, { id: "asc" }],
        select: { id: true, shop: { select: { latitude: true, longitude: true } } },
    })
    return rows
        .map((r) => ({ id: r.id, km: offerDistanceKm(near.point, r.shop) ?? Infinity }))
        .sort((a, b) => (a.km === b.km ? 0 : a.km - b.km))
        .slice((page - 1) * SEARCH_PAGE_SIZE, page * SEARCH_PAGE_SIZE)
        .map((r) => r.id)
}

export type PublicOffer = {
    publicProductId: string
    name: string
    nameAr: string | null
    brand: string | null
    sold: SoldFields
    /** Before tax */
    price: string
    priceTtc: string
    stock: number
    needsPriceReview: boolean
    /** The shop's own photos, else the catalogue's */
    photos: Photo[]
    /** False when `photos` are the catalogue's (or empty) */
    ownPhotos: boolean
    catalogItem: { slug: string; name: string } | null
    category: { slug: string; name: string } | null
    shop: {
        publicShopId: string
        name: string
        city: string
        governorate: string | null
        /** The shop's pin on the map */
        point: LatLng | null
        distanceKm: number | null
        offersDelivery: boolean
        deliversToGovernorate: boolean | null
        /** To the buyer's governorate, 0 = free; null when unknown or not delivered there */
        deliveryFee: number | null
    }
    cost: LandedCost
}

type ProductRow = Prisma.ProductGetPayload<{
    include: {
        shop: { select: typeof SHOP_PUBLIC }
        catalogItem: { select: { slug: true; name: true; images: true } }
        category: { select: { slug: true; name: true } }
        unitRef: (typeof SOLD_SELECT)["unitRef"]
        packs: (typeof SOLD_SELECT)["packs"]
    }
}>

function toOffer(p: ProductRow, near: BuyerPlace | null): PublicOffer {
    const distance = offerDistanceKm(near?.point ?? null, p.shop)
    const deliveryFee = deliveryFeeTo(p.shop, near?.governorate ?? null)
    const cost = landedCost({
        priceTtc: p.priceTtc.toString(),
        distanceKm: distance,
        offersDelivery: deliveryFee !== null,
        deliveryFee,
    })
    return {
        publicProductId: p.publicProductId,
        name: p.name,
        nameAr: p.nameAr,
        brand: p.brand,
        sold: soldFields(p),
        price: p.price.toString(),
        priceTtc: p.priceTtc.toString(),
        stock: toQty(p.stock),
        needsPriceReview: p.needsPriceReview,
        photos: photosOf(p.images, p.catalogItem?.images),
        ownPhotos: p.images.length > 0,
        catalogItem: p.catalogItem ? { slug: p.catalogItem.slug, name: p.catalogItem.name } : null,
        category: p.category ? { slug: p.category.slug, name: p.category.name } : null,
        shop: {
            publicShopId: p.shop.publicShopId,
            name: p.shop.name,
            city: p.shop.city,
            governorate: p.shop.governorate,
            point: p.shop.latitude !== null && p.shop.longitude !== null ? { latitude: p.shop.latitude, longitude: p.shop.longitude } : null,
            distanceKm: distance == null ? null : Math.round(distance * 10) / 10,
            offersDelivery: p.shop.offersDelivery,
            deliversToGovernorate:
                p.shop.offersDelivery && near ? deliveryFee !== null : null,
            deliveryFee,
        },
        cost,
    }
}

const INCLUDE = {
    shop: { select: SHOP_PUBLIC },
    catalogItem: { select: { slug: true, name: true, images: true } },
    category: { select: { slug: true, name: true } },
    unitRef: SOLD_SELECT.unitRef,
    packs: SOLD_SELECT.packs,
} as const

type SearchCategory = { slug: string; name: string; nameAr: string | null }
export type SearchPage = { offers: PublicOffer[]; total: number; categories: (SearchCategory & { children: SearchCategory[] })[] }

export async function searchProducts(s: PublicSearch): Promise<SearchPage> {
    const [categories, categoryIds] = await Promise.all([
        prisma.category.findMany({
            where: { deletedAt: null, parentId: null },
            orderBy: { sortOrder: "asc" },
            select: {
                slug: true, name: true, nameAr: true,
                children: { where: { deletedAt: null }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { slug: true, name: true, nameAr: true } },
            },
        }),
        s.category ? categoryTreeIds(s.category) : Promise.resolve(null),
    ])
    if (s.category && categoryIds === null) return { offers: [], total: 0, categories }

    const near = buyerPlace(s.near)
    const where = searchWhere(s, categoryIds)

    const ids = s.sort === "nearest" && near ? await nearestIds(where, near, s.page) : null
    const orderBy: Prisma.ProductOrderByWithRelationInput[] =
        s.sort === "price_desc" ? [{ priceTtc: "desc" }, { id: "asc" }]
        : s.sort === "newest" ? [{ createdAt: "desc" }, { id: "asc" }]
        : [{ priceTtc: "asc" }, { id: "asc" }]

    const rows = await prisma.product.findMany({
        where: ids ? { id: { in: ids } } : where,
        include: INCLUDE,
        orderBy,
        skip: ids ? 0 : (s.page - 1) * SEARCH_PAGE_SIZE,
        take: SEARCH_PAGE_SIZE,
    })
    const total = await prisma.product.count({ where })

    if (ids) rows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
    return { offers: rows.map((p) => toOffer(p, near)), total, categories }
}

/** A live catalogue item. Cached for the request: the page and its title both ask. */
export const getCatalogItem = cache((slug: string) =>
    prisma.catalogItem.findFirst({
        where: { slug, isActive: true, deletedAt: null },
        select: {
            id: true, slug: true, name: true, nameAr: true, brand: true, unit: true, compareUnit: true, description: true, images: true,
            category: { select: { slug: true, name: true, nameAr: true } },
        },
    })
)

/** Every offer of these catalogue items in a live shop. Which is cheapest for the buyer is decided in compare.ts. */
export async function listOffersOf(catalogItemIds: string[], nearName: string | null): Promise<PublicOffer[]> {
    const near = buyerPlace(nearName)
    const rows = await prisma.product.findMany({
        where: { ...buyableWhere(), catalogItemId: { in: catalogItemIds } },
        include: INCLUDE,
        orderBy: [{ priceTtc: "asc" }, { id: "asc" }],
        take: 100 * catalogItemIds.length,
    })
    return rows.map((p) => toOffer(p, near))
}

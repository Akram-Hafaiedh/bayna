// lib/shops/shop-products.ts
// Server-side querying for the shop's product list: search, filters, sort, pagination.
// Used by the API route today and by the products page (Server Component) next.
import type { Prisma } from "@/app/generated/prisma/client"
import type { ProductStatus, SuggestionStatus } from "@/app/generated/prisma/enums"
import { prisma } from "@/lib/prisma"
import { taxState, type TaxState } from "@/lib/pricing/price-rules"
import type { ProductFilters } from "@/lib/products/product-filters"
import { lowStockProductIds } from "@/lib/inventory/inventory-view"
import { editablePhotos, mainPhoto } from "@/lib/photos/photos"
import { isPublicId } from "@/lib/shared/public-id"
import { toQty, toQtyOrNull } from "@/lib/shared/quantity"

/** JSON-safe row (Decimal -> string, Date -> ISO) so it can cross into client components. */
export type ProductRow = {
    id: string
    name: string
    nameAr: string | null
    brand: string | null
    sku: string | null
    unit: string
    contentQty: number | null
    contentUnit: string | null
    price: string
    /** The price with tax: what a buyer sees */
    priceTtc: string
    /** What the shop pays per unit, before tax; null when not set. Back office only — never shown to buyers */
    costPrice: string | null
    taxState: TaxState
    stock: number
    /** At or below the reorder point in a warehouse (set from the Inventory page); false when no point is set */
    low: boolean
    /** Where the stock is, when it is in more than one place */
    warehouses: { name: string; quantity: number }[]
    /** The highest reorder point set in any warehouse; null when none is set */
    reorderPoint: number | null
    status: ProductStatus
    minOrderQty: number | null
    catalogItemId: string | null
    updatedAt: string
    /** When the shop last set or confirmed the price; null = from before this was tracked */
    priceUpdatedAt: string | null
    needsPriceReview: boolean
    priceReviewReason: string | null
    category: { id: string; name: string } | null
    /** The product's main photo, else the catalogue's */
    photo: string | null
}

export type ProductPage = {
    items: ProductRow[]
    total: number
    page: number
    pageSize: number
    pageCount: number
}

// ---------------------------------------------------------------------------
// Query
// ---------------------------------------------------------------------------
const rowSelect = {
    id: true,
    publicProductId: true,
    name: true,
    nameAr: true,
    brand: true,
    sku: true,
    unit: true,
    contentQty: true,
    contentUnit: true,
    price: true,
    priceTtc: true,
    costPrice: true,
    taxExempt: true,
    taxes: { where: { taxRate: { isActive: true } }, select: { taxRateId: true } },
    stock: true,
    stockLevels: { where: { warehouse: { archivedAt: null } }, select: { quantity: true, reorderPoint: true, warehouse: { select: { name: true } } } },
    status: true,
    minOrderQty: true,
    catalogItemId: true,
    updatedAt: true,
    priceUpdatedAt: true,
    needsPriceReview: true,
    priceReviewReason: true,
    category: { select: { id: true, name: true } },
    images: true,
    catalogItem: { select: { images: true } },
} satisfies Prisma.ProductSelect

type RowRecord = Prisma.ProductGetPayload<{ select: typeof rowSelect }>

function toRow(p: RowRecord, low: ReadonlySet<string>): ProductRow {
    const { stockLevels, taxes, taxExempt, publicProductId, images, catalogItem, ...rest } = p
    return {
        ...rest,
        stock: toQty(p.stock),
        minOrderQty: toQtyOrNull(p.minOrderQty),
        contentQty: toQtyOrNull(p.contentQty),
        photo: mainPhoto(images, catalogItem?.images),
        id: publicProductId, // the database id stays on the server
        priceTtc: p.priceTtc.toString(),
        taxState: taxState({ taxExempt, activeTaxCount: taxes.length }),
        low: low.has(p.id),
        warehouses: stockLevels.map((l) => ({ name: l.warehouse.name, quantity: toQty(l.quantity) })).filter((l) => l.quantity > 0),
        reorderPoint: stockLevels.reduce<number | null>((max, l) => (l.reorderPoint === null ? max : Math.max(max ?? 0, toQty(l.reorderPoint))), null),
        price: p.price.toString(),
        costPrice: p.costPrice === null ? null : p.costPrice.toString(),
        updatedAt: p.updatedAt.toISOString(),
        priceUpdatedAt: p.priceUpdatedAt ? p.priceUpdatedAt.toISOString() : null,
    }
}

/** Every word must match at least one of name, Arabic name, brand or SKU. */
function searchClauses(q: string): Prisma.ProductWhereInput[] {
    return q
        .split(/\s+/)
        .filter(Boolean)
        .map((term) => ({
            OR: [
                { name: { contains: term, mode: "insensitive" } },
                { nameAr: { contains: term, mode: "insensitive" } },
                { brand: { contains: term, mode: "insensitive" } },
                { sku: { contains: term, mode: "insensitive" } },
            ],
        }))
}

/** No active tax and not marked exempt: the shop has not said yet whether this product is taxed (see taxState) */
const TAX_TO_SET = { taxExempt: false, taxes: { none: { taxRate: { isActive: true } } } } satisfies Prisma.ProductWhereInput

async function buildWhere(
    shopId: string,
    f: ProductFilters
): Promise<Prisma.ProductWhereInput> {
    const and: Prisma.ProductWhereInput[] = searchClauses(f.q)
    // Deleted products are hidden everywhere here; they live in the Trash (listTrash)

    if (f.categoryId) {
        // Picking a parent category also matches its sub-categories
        const children = await prisma.category.findMany({
            where: { parentId: f.categoryId },
            select: { id: true },
        })
        and.push({ categoryId: { in: [f.categoryId, ...children.map((c) => c.id)] } })
    }

    if (f.status !== "all") and.push({ status: f.status.toUpperCase() as ProductStatus })

    if (f.stock === "out") and.push({ stock: { lte: 0 } })
    if (f.stock === "low") and.push({ id: { in: await lowStockProductIds(shopId, null) } })

    if (f.linked === "yes") and.push({ catalogItemId: { not: null } })
    if (f.linked === "no") and.push({ catalogItemId: null })
    if (f.review === "yes") and.push({ needsPriceReview: true })
    if (f.tax === "unset") and.push(TAX_TO_SET)

    if (f.unit) and.push({ unit: f.unit })

    return { shopId, deletedAt: null, AND: and }
}

export async function listProducts(
    shopId: string,
    filters: ProductFilters
): Promise<ProductPage> {
    const where = await buildWhere(shopId, filters)

    const total = await prisma.product.count({ where })
    const pageCount = Math.max(1, Math.ceil(total / filters.pageSize))
    const page = Math.min(filters.page, pageCount) // out-of-range page -> last page

    const rows = await prisma.product.findMany({
        where,
        select: rowSelect,
        // id as tie-breaker keeps pagination stable when sort values repeat
        orderBy: [{ [filters.sort]: filters.dir } as Prisma.ProductOrderByWithRelationInput, { id: "asc" }],
        skip: (page - 1) * filters.pageSize,
        take: filters.pageSize,
    })

    const low = new Set(await lowStockProductIds(shopId, null))
    return { items: rows.map((r) => toRow(r, low)), total, page, pageSize: filters.pageSize, pageCount }
}

// ---------------------------------------------------------------------------
// Header stats + filter options
// ---------------------------------------------------------------------------
export type ProductStats = {
    total: number
    hidden: number
    draft: number
    blocked: number
    lowStock: number
    outOfStock: number
    needsReview: number
    /** Products with no tax chosen and not marked exempt */
    taxToSet: number
    /** Products in the trash */
    trashed: number
}

/** Products with no tax chosen and not marked exempt */
export const countTaxToSet = (shopId: string) => prisma.product.count({ where: { shopId, deletedAt: null, ...TAX_TO_SET } })

export async function getProductStats(shopId: string): Promise<ProductStats> {
    const live = { shopId, deletedAt: null }
    const [total, hidden, draft, blocked, lowStock, outOfStock, needsReview, taxToSet, trashed] = await Promise.all([
        prisma.product.count({ where: live }),
        prisma.product.count({ where: { ...live, status: "HIDDEN" } }),
        prisma.product.count({ where: { ...live, status: "DRAFT" } }),
        prisma.product.count({ where: { ...live, status: "BLOCKED" } }),
        lowStockProductIds(shopId, null).then((ids) => ids.length),
        prisma.product.count({ where: { ...live, stock: { lte: 0 } } }),
        prisma.product.count({ where: { ...live, needsPriceReview: true } }),
        prisma.product.count({ where: { ...live, ...TAX_TO_SET } }),
        prisma.product.count({ where: { shopId, deletedAt: { not: null } } }),
    ])
    return { total, hidden, draft, blocked, lowStock, outOfStock, needsReview, taxToSet, trashed }
}

// ---------------------------------------------------------------------------
// Trash
// ---------------------------------------------------------------------------
export type TrashRow = {
    id: string
    name: string
    brand: string | null
    sku: string | null
    unit: string
    price: string
    stock: number
    catalogItemId: string | null
    deletedAt: string
    deletedByName: string | null
    category: { id: string; name: string } | null
}

export const TRASH_LIMIT = 200

/** Removed products, most recently removed first. */
export async function listTrash(shopId: string): Promise<{ items: TrashRow[]; total: number }> {
    const where = { shopId, deletedAt: { not: null } } satisfies Prisma.ProductWhereInput
    const [total, rows] = await Promise.all([
        prisma.product.count({ where }),
        prisma.product.findMany({
            where,
            orderBy: [{ deletedAt: "desc" }, { id: "asc" }],
            take: TRASH_LIMIT,
            select: {
                publicProductId: true,
                name: true,
                brand: true,
                sku: true,
                unit: true,
                price: true,
                stock: true,
                catalogItemId: true,
                deletedAt: true,
                deletedById: true,
                category: { select: { id: true, name: true } },
            },
        }),
    ])

    const ids = [...new Set(rows.map((r) => r.deletedById).filter((v): v is string => !!v))]
    const people = ids.length
        ? await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true } })
        : []
    const names = new Map(people.map((u) => [u.id, u.name || u.email]))

    return {
        total,
        items: rows.map((r) => ({
            id: r.publicProductId,
            name: r.name,
            brand: r.brand,
            sku: r.sku,
            unit: r.unit,
            price: r.price.toString(),
            stock: toQty(r.stock),
            catalogItemId: r.catalogItemId,
            deletedAt: (r.deletedAt as Date).toISOString(),
            deletedByName: r.deletedById ? names.get(r.deletedById) ?? null : null,
            category: r.category,
        })),
    }
}

export type CategoryOption = {
    id: string
    name: string
    count: number
    children: { id: string; name: string; count: number }[]
}

/** Only categories this shop actually uses, grouped root -> sub-categories, with counts. */
export async function getFilterCategories(shopId: string): Promise<CategoryOption[]> {
    const groups = await prisma.product.groupBy({
        by: ["categoryId"],
        where: { shopId, deletedAt: null, categoryId: { not: null } },
        _count: { _all: true },
    })
    const counts = new Map(groups.map((g) => [g.categoryId as string, g._count._all]))
    const usedIds = [...counts.keys()]
    if (usedIds.length === 0) return []

    const categories = await prisma.category.findMany({
        where: { OR: [{ id: { in: usedIds } }, { children: { some: { id: { in: usedIds } } } }] },
        select: { id: true, name: true, parentId: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    })

    const roots = new Map<string, CategoryOption>()
    for (const c of categories.filter((c) => !c.parentId)) {
        roots.set(c.id, { id: c.id, name: c.name, count: counts.get(c.id) ?? 0, children: [] })
    }
    for (const c of categories.filter((c) => c.parentId)) {
        const root = roots.get(c.parentId as string)
        const count = counts.get(c.id) ?? 0
        if (!root || count === 0) continue
        root.children.push({ id: c.id, name: c.name, count })
        root.count += count
    }
    return [...roots.values()].filter((r) => r.count > 0)
}

// ---------------------------------------------------------------------------
// Forms: full category tree + a single product for the edit page
// ---------------------------------------------------------------------------
export type CategoryTree = { id: string; name: string; children: { id: string; name: string }[] }

export async function getCategoryTree(): Promise<CategoryTree[]> {
    const categories = await prisma.category.findMany({
        select: { id: true, name: true, parentId: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    })
    const roots = new Map<string, CategoryTree>()
    for (const c of categories.filter((c) => !c.parentId)) {
        roots.set(c.id, { id: c.id, name: c.name, children: [] })
    }
    for (const c of categories.filter((c) => c.parentId)) {
        roots.get(c.parentId as string)?.children.push({ id: c.id, name: c.name })
    }
    return [...roots.values()]
}

/** A bigger lot at its own price: a pallet of 40 bags */
export type ProductPackRow = { id: string; name: string; size: number; price: string; priceTtc: string }

const PACKS = {
    orderBy: { sortOrder: "asc" },
    select: { publicPackId: true, name: true, size: true, price: true, priceTtc: true },
} satisfies Prisma.Product$packsArgs

const packRows = (packs: Prisma.ProductPackGetPayload<Pick<typeof PACKS, "select">>[]): ProductPackRow[] =>
    packs.map((k) => ({ id: k.publicPackId, name: k.name, size: toQty(k.size), price: k.price.toString(), priceTtc: k.priceTtc.toString() }))

export type ProductDetail = {
    id: string
    name: string
    nameAr: string | null
    description: string | null
    brand: string | null
    sku: string | null
    unit: string
    categoryId: string | null
    price: string
    priceTtc: string
    /** What the shop pays per unit, before tax; null when not set */
    costPrice: string | null
    taxExempt: boolean
    /** Ids of the taxes the product carries (active or not) */
    taxIds: string[]
    stock: number
    minOrderQty: number | null
    /** What one unit holds, when it is a package (a bag of 50 KILOGRAM) */
    contentQty: number | null
    contentUnit: string | null
    packs: ProductPackRow[]
    status: ProductStatus
    priceUpdatedAt: string | null
    needsPriceReview: boolean
    priceReviewReason: string | null
    catalogItem: { id: string; name: string } | null
    /** Latest request to add this product to the shared catalogue, if any. */
    suggestion: { status: SuggestionStatus; reviewNote: string | null } | null
    photos: { key: string; url: string }[]
}

/** Returns null when the product does not exist or belongs to another shop. */
export async function getShopProduct(
    shopId: string,
    publicProductId: string
): Promise<ProductDetail | null> {
    if (!isPublicId(publicProductId)) return null
    const p = await prisma.product.findFirst({
        where: { publicProductId, shopId, deletedAt: null },
        select: {
            publicProductId: true,
            name: true,
            nameAr: true,
            description: true,
            brand: true,
            sku: true,
            unit: true,
            categoryId: true,
            price: true,
            priceTtc: true,
            costPrice: true,
            taxExempt: true,
            taxes: { select: { taxRate: { select: { publicTaxId: true } } } },
            stock: true,
            minOrderQty: true,
            contentQty: true,
            contentUnit: true,
            packs: PACKS,
            status: true,
            priceUpdatedAt: true,
            needsPriceReview: true,
            priceReviewReason: true,
            catalogItem: { select: { id: true, name: true } },
            suggestion: { select: { status: true, reviewNote: true } },
            images: true,
        },
    })
    if (!p) return null
    const { taxes, images, publicProductId: id, ...rest } = p
    return { ...rest, id, stock: toQty(p.stock), minOrderQty: toQtyOrNull(p.minOrderQty), contentQty: toQtyOrNull(p.contentQty), packs: packRows(p.packs), photos: editablePhotos(images), taxIds: taxes.map((t) => t.taxRate.publicTaxId), price: p.price.toString(), priceTtc: p.priceTtc.toString(), costPrice: p.costPrice === null ? null : p.costPrice.toString(), priceUpdatedAt: p.priceUpdatedAt ? p.priceUpdatedAt.toISOString() : null }
}

// ---------------------------------------------------------------------------
// The side panel of the products board (?product=<publicProductId>)
// ---------------------------------------------------------------------------
export type ProductPanelData = {
    /** The public id — what links and the PATCH route use */
    id: string
    name: string
    nameAr: string | null
    brand: string | null
    sku: string | null
    unit: string
    category: { id: string; name: string } | null
    catalogItem: { name: string } | null
    price: string
    priceTtc: string
    /** What the shop pays per unit, before tax; null when not set */
    costPrice: string | null
    taxState: TaxState
    stock: number
    status: ProductStatus
    needsPriceReview: boolean
    priceReviewReason: string | null
    contentQty: number | null
    contentUnit: string | null
    packs: ProductPackRow[]
    /** Active taxes on the product, by name ("TVA 19%") */
    taxes: { name: string }[]
    /** When the price was last set or confirmed; null for products from before this was tracked */
    priceUpdatedAt: string | null
    /** Stock per live warehouse, with its reorder point */
    levels: { warehouse: string; quantity: number; reorderPoint: number | null }[]
    /** The product's main photo, else the catalogue's */
    photo: string | null
    /** How many photos the shop added itself */
    ownPhotos: number
}

/** The panel's data; null when the product is not this shop's. */
export async function getProductPanel(shopId: string, publicProductId: string): Promise<ProductPanelData | null> {
    if (!isPublicId(publicProductId)) return null
    const p = await prisma.product.findFirst({
        where: { publicProductId, shopId, deletedAt: null },
        select: {
            publicProductId: true,
            name: true,
            nameAr: true,
            brand: true,
            sku: true,
            unit: true,
            price: true,
            priceTtc: true,
            taxExempt: true,
            taxes: { where: { taxRate: { isActive: true } }, select: { taxRate: { select: { name: true } } } },
            costPrice: true,
            stock: true,
            contentQty: true,
            contentUnit: true,
            packs: PACKS,
            status: true,
            needsPriceReview: true,
            priceReviewReason: true,
            priceUpdatedAt: true,
            category: { select: { id: true, name: true } },
            images: true,
            catalogItem: { select: { name: true, images: true } },
            stockLevels: {
                where: { warehouse: { archivedAt: null } },
                select: { quantity: true, reorderPoint: true, warehouse: { select: { publicWarehouseId: true, name: true } } },
            },
        },
    })
    if (!p) return null
    // Every live warehouse gets a row, even at zero — the panel lists them all like the mockup
    const warehouses = await prisma.warehouse.findMany({
        where: { shopId, archivedAt: null },
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
        select: { publicWarehouseId: true, name: true },
    })
    const byWarehouse = new Map(p.stockLevels.map((l) => [l.warehouse.publicWarehouseId, l]))
    const { taxes, images, catalogItem, stockLevels: _levels, publicProductId: id, ...rest } = p
    void _levels
    return {
        ...rest,
        id,
        stock: toQty(p.stock),
        contentQty: toQtyOrNull(p.contentQty),
        packs: packRows(p.packs),
        catalogItem: catalogItem && { name: catalogItem.name },
        photo: mainPhoto(images, catalogItem?.images),
        ownPhotos: images.length,
        price: p.price.toString(),
        priceTtc: p.priceTtc.toString(),
        costPrice: p.costPrice === null ? null : p.costPrice.toString(),
        taxState: taxState({ taxExempt: p.taxExempt, activeTaxCount: taxes.length }),
        taxes: taxes.map((t) => ({ name: t.taxRate.name })),
        priceUpdatedAt: p.priceUpdatedAt ? p.priceUpdatedAt.toISOString() : null,
        levels: warehouses.map((w) => {
            const l = byWarehouse.get(w.publicWarehouseId)
            return { warehouse: w.name, quantity: toQty(l?.quantity), reorderPoint: toQtyOrNull(l?.reorderPoint) }
        }),
    }
}

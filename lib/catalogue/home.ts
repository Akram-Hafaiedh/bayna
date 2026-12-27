// lib/catalogue/home.ts
// What the public home page shows: categories, shops and one worked comparison, all from live offers.
// Server-only (imports prisma).
import { prisma } from "@/lib/prisma"
import { getUnits } from "./unit-store"
import { compareBasis, compareOffer, rankOffers, type RankedOffer } from "./compare"
import { buyableWhere, listOffersOf } from "./public-catalogue"

const EXAMPLE_NEAR = "Tunis"
const EXAMPLE_QUANTITY = 20
const SHOPS_SHOWN = 6

export type HomeCategory = { slug: string; name: string; nameAr: string | null; products: number; children: Omit<HomeCategory, "children">[] }

export async function homeCategories(): Promise<HomeCategory[]> {
    const [rows, counts] = await Promise.all([
        prisma.category.findMany({
            where: { deletedAt: null },
            orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
            select: { id: true, parentId: true, slug: true, name: true, nameAr: true },
        }),
        // Each shop's offer counts, like the results the category opens
        prisma.product.findMany({ where: { categoryId: { not: null }, listings: { some: buyableWhere() } }, select: { categoryId: true, _count: { select: { listings: { where: buyableWhere() } } } } }),
    ])
    const own = new Map<string | null, number>()
    for (const p of counts) own.set(p.categoryId, (own.get(p.categoryId) ?? 0) + p._count.listings)
    return rows
        .filter((r) => r.parentId === null)
        .map((root) => {
            const children = rows
                .filter((r) => r.parentId === root.id)
                .map((r) => ({ slug: r.slug, name: r.name, nameAr: r.nameAr, products: own.get(r.id) ?? 0 }))
                .filter((r) => r.products > 0)
            const products = (own.get(root.id) ?? 0) + children.reduce((sum, c) => sum + c.products, 0)
            return { slug: root.slug, name: root.name, nameAr: root.nameAr, products, children }
        })
        .filter((root) => root.products > 0)
}

/** The live shops with the most products to order. */
export async function homeShops() {
    const [shops, counts] = await Promise.all([
        prisma.shop.findMany({
            where: { status: "ACTIVE", deletedAt: null },
            select: { id: true, publicShopId: true, name: true, city: true, offersDelivery: true },
        }),
        prisma.shopListing.groupBy({ by: ["shopId"], where: buyableWhere(), _count: { _all: true } }),
    ])
    const own = new Map(counts.map((c) => [c.shopId, c._count._all]))
    const stocked = shops.map((s) => ({ ...s, products: own.get(s.id) ?? 0 })).filter((s) => s.products > 0)
    return {
        total: stocked.length,
        shops: stocked.sort((a, b) => b.products - a.products || a.name.localeCompare(b.name)).slice(0, SHOPS_SHOWN),
    }
}

type Offer = ReturnType<typeof compareOffer>
export type HomeExample = {
    item: { slug: string; name: string; nameAr: string | null }
    near: string
    quantity: number
    /** The unit of `quantity` when shops are compared by what a package holds (kg); null = the unit sold */
    basis: string | null
    rows: RankedOffer<Offer>[]
    /** The shop with the cheapest goods is not the one with the lowest total */
    surprising: boolean
}

/**
 * One product sold by several shops, with real prices. A product where the cheapest price is not the lowest
 * total is preferred, because that is the point of the comparison. Null when no two shops can be compared.
 */
export async function homeExample(): Promise<HomeExample | null> {
    const enough = { ...buyableWhere(), needsPriceReview: false, stock: { gte: EXAMPLE_QUANTITY } }
    const products = await prisma.product.findMany({
        where: { catalogItemId: { not: null }, listings: { some: enough } },
        select: { catalogItemId: true, _count: { select: { listings: { where: enough } } } },
    })
    const offered = new Map<string, number>()
    for (const p of products) offered.set(p.catalogItemId!, (offered.get(p.catalogItemId!) ?? 0) + p._count.listings)
    // The items most shops sell
    const ids = [...offered].filter(([, n]) => n > 1).sort(([a, n], [b, m]) => m - n || a.localeCompare(b)).slice(0, 24).map(([id]) => id)
    if (ids.length === 0) return null

    const [units, items, offers] = await Promise.all([
        getUnits(),
        prisma.catalogItem.findMany({ where: { id: { in: ids }, isActive: true, deletedAt: null }, select: { id: true, slug: true, name: true, nameAr: true, compareUnit: true } }),
        listOffersOf(ids, EXAMPLE_NEAR),
    ])
    const examples = ids.flatMap((id) => {
        const item = items.find((i) => i.id === id)
        if (!item) return []
        const own = offers.filter((o) => o.catalogItem?.slug === item.slug)
        const basis = compareBasis(item.compareUnit, own, units)
        const mine = own.map((o) => compareOffer(o, basis, units))
        // The same 20 packages, said in what they hold: 20 bags of 50 kg are 1000 kg
        const quantity = EXAMPLE_QUANTITY * Math.max(...mine.map((o) => o.holds ?? 0))
        const rows = rankOffers(mine, { near: EXAMPLE_NEAR, quantity }).filter((r) => r.extra !== null)
        if (rows.length < 2) return []
        const surprising = rows.some((r) => r.goodsTtc < rows[0].goodsTtc)
        return [{ item: { slug: item.slug, name: item.name, nameAr: item.nameAr }, near: EXAMPLE_NEAR, quantity, basis, rows, surprising }]
    })
    return examples.find((e) => e.surprising) ?? examples[0] ?? null
}

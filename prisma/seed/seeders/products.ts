// prisma/seed/seeders/products.ts
// The demo offers: each shop lists a share of the catalogue at its own price level, plus one product that is
// not in the catalogue. The product itself belongs to the company, so the two Carthage shops list the same one, each at
// its own price. Prices are INVENTED (the price model below), never market data. Products are matched by (company,
// catalogue item), so running twice updates in place and the ids stay stable.
import { ProductStatus } from "../../../app/generated/prisma/enums"
import { recomputeProducts } from "../../../lib/pricing/price-actions"
import { SeedError, Unit, type Seeder } from "../core"
import { SHOPS } from "./shops"

// ---------------------------------------------------------------------------
// Invented price model (TND). Orders of magnitude only, NOT market data.
// base price = unit range x category multiplier, shared by all shops so the same catalogue item is
// comparable; each shop then applies its own priceFactor. Deterministic: same inputs, same prices.
// ---------------------------------------------------------------------------

const UNIT_RANGE: Record<string, [number, number]> = {
    PIECE: [2, 60],
    BAG: [8, 35],
    METER: [1.5, 25],
    SQUARE_METER: [12, 90],
    CUBIC_METER: [35, 110],
    ROLL: [20, 85],
    LITER: [4, 30],
    TON: [300, 600],
    OTHER: [5, 40],
}

const CATEGORY_MULT: Record<string, number> = {
    "bricks-blocks-masonry": 0.12,
    "fixings-hardware": 0.08,
    "paint-decoration": 1.8,
    "plumbing-sanitary": 3,
    electrical: 1.5,
    "doors-windows-joinery": 12,
    "wood-site-carpentry": 1.4,
    "tools-site-equipment": 4,
    "waterproofing-insulation": 1.2,
    "tiles-coverings": 1.1,
    "roofing-facade-exterior": 1.3,
    "auto-brakes": 4,
    "auto-filters": 1.5,
    "auto-engine-timing": 5,
    "auto-cooling-heating": 6,
    "auto-oils-fluids": 1.2,
    "auto-suspension-steering": 7,
    "auto-clutch-transmission": 12,
    "auto-electrical-lighting": 3,
    "auto-exhaust": 8,
    "auto-tyres-wheels": 25,
    "auto-body-accessories": 7,
}

// Deterministic pseudo-randomness: same inputs always give the same demo data.
function hash(text: string): number {
    let h = 2166136261
    for (let i = 0; i < text.length; i++) {
        h ^= text.charCodeAt(i)
        h = Math.imul(h, 16777619)
    }
    return h >>> 0
}
const unit01 = (text: string) => hash(text) / 4294967295

function basePrice(item: { slug: string; name: string; unit: string }, categorySlug: string): number {
    let [min, max] = UNIT_RANGE[item.unit] ?? UNIT_RANGE.OTHER
    if (item.name.startsWith("Rebar")) [min, max] = [2000, 2600] // per ton
    else if (item.unit !== Unit.TON) {
        const mult = CATEGORY_MULT[categorySlug] ?? 1
        min *= mult
        max *= mult
    }
    return min + (max - min) * Math.pow(unit01(`price:${item.slug}`), 1.5)
}

function offerPrice(shop: { key: string; priceFactor: number }, base: number, itemSlug: string): string {
    const jitter = 0.96 + 0.08 * unit01(`${shop.key}:jitter:${itemSlug}`)
    const raw = base * shop.priceFactor * jitter
    const rounded = Math.max(0.05, Math.round(raw * 20) / 20) // 0.050 TND steps
    return rounded.toFixed(3) // Decimal(12,3)
}

// What the shop pays for one unit: ~80% of the catalogue price with its own jitter,
// so margins land mostly in the 10–27% band (a few below the mockup's 20% "low" mark).
function offerCost(shop: { key: string; priceFactor: number }, base: number, itemSlug: string): string {
    const jitter = 0.95 + 0.1 * unit01(`${shop.key}:costjitter:${itemSlug}`)
    const raw = base * shop.priceFactor * 0.8 * jitter
    return Math.max(0.05, Math.round(raw * 20) / 20).toFixed(3)
}

function minOrderFor(unit: string): number | null {
    if (unit === Unit.BAG) return 10
    if (unit === Unit.TON) return 1
    return null
}

// ---------------------------------------------------------------------------
// The seeder
// ---------------------------------------------------------------------------

export const products: Seeder = {
    name: "products",
    kind: "demo",
    description: "Demo product offers for every shop",
    needs: ["catalogue", "shops"],
    async run({ prisma, log }) {
        const [categories, items] = await Promise.all([
            prisma.category.findMany(),
            prisma.catalogItem.findMany({ where: { isActive: true } }),
        ])
        if (items.length === 0) throw new SeedError("The catalogue is empty. Run: npm run seed categories,catalogue")

        const catById = new Map(categories.map((c) => [c.id, c]))
        const meta = (categoryId: string) => {
            const cat = catById.get(categoryId)
            const root = cat?.parentId ? catById.get(cat.parentId) : cat
            return { slug: cat?.slug ?? "", rootSlug: root?.slug ?? "" }
        }

        const offersPerItem = new Map<string, number>()
        let totalOffers = 0
        // The first shop of a company to list an item sets what they share: its cost and SKU
        const setBy = new Set<string>()

        for (const p of SHOPS) {
            const shop = await prisma.shop.findFirst({
                where: { name: p.name, applicant: { email: p.ownerEmail }, deletedAt: null },
                select: { id: true, companyId: true },
            })
            if (!shop) throw new SeedError(`Shop "${p.name}" is missing. Run: npm run seed shops`)

            // Which catalogue items does this shop stock?
            const offers = items.flatMap((item) => {
                const { slug: categorySlug, rootSlug } = meta(item.categoryId)
                const coverage = p.coverage[rootSlug]
                if (coverage === undefined) return []
                if (unit01(`${p.key}:has:${item.slug}`) >= coverage) return []

                const outOfStock = unit01(`${p.key}:oos:${item.slug}`) < 0.08
                const base = basePrice(item, categorySlug)
                return [
                    {
                        catalogItemId: item.id,
                        name: item.name,
                        unit: item.unit,
                        categoryId: item.categoryId,
                        price: offerPrice(p, base, item.slug),
                        costPrice: offerCost(p, base, item.slug),
                        stock: outOfStock ? 0 : Math.floor(unit01(`${p.key}:stock:${item.slug}`) * 400) + 1,
                        minOrderQty: minOrderFor(item.unit),
                        // Short shop-prefixed reference, like the design mockups (CART-3K9F2)
                        sku: `${p.key.split("-")[0].slice(0, 4).toUpperCase()}-${hash(item.slug).toString(36).toUpperCase().slice(0, 5)}`,
                        status: ProductStatus.ACTIVE,
                    },
                ]
            })
            for (const o of offers) offersPerItem.set(o.catalogItemId, (offersPerItem.get(o.catalogItemId) ?? 0) + 1)

            const { id: shopId, companyId } = shop
            /** Lists the product in this shop, or refreshes its offer. Stock is not rewritten: it is the total of the warehouses (npm run seed inventory) */
            const list = async (productId: string, o: { price: string; minOrderQty: number | null; stock: number; status: ProductStatus }) => {
                const { stock, ...offer } = o
                await prisma.shopListing.upsert({
                    where: { shopId_productId: { shopId, productId } },
                    // No taxes yet, so the price with tax is the price (the taxes seeder works it out when it adds some)
                    create: { shopId, productId, ...offer, stock, priceTtc: offer.price, priceUpdatedAt: new Date() },
                    update: offer,
                })
            }

            const existing = await prisma.product.findMany({
                where: { companyId, catalogItemId: { not: null } },
                orderBy: { createdAt: "desc" }, // an item sold in two contents: the oldest wins below
                select: { id: true, catalogItemId: true },
            })
            const productOf = new Map(existing.map((e) => [e.catalogItemId!, e.id]))
            const sharedOf = (o: (typeof offers)[number]) => ({ name: o.name, unit: o.unit, categoryId: o.categoryId, costPrice: o.costPrice, sku: o.sku })
            for (const o of offers) {
                const key = `${companyId}:${o.catalogItemId}`
                const known = productOf.get(o.catalogItemId)
                if (known && !setBy.has(key)) await prisma.product.update({ where: { id: known }, data: sharedOf(o) })
                setBy.add(key)
            }
            const made = await prisma.product.createManyAndReturn({
                data: offers.filter((o) => !productOf.has(o.catalogItemId)).map((o) => ({ companyId, catalogItemId: o.catalogItemId, ...sharedOf(o) })),
                select: { id: true, catalogItemId: true },
            })
            for (const m of made) productOf.set(m.catalogItemId!, m.id)
            for (const o of offers) await list(productOf.get(o.catalogItemId)!, { price: o.price, minOrderQty: o.minOrderQty, stock: o.stock, status: o.status })

            // One free-form product (no catalogue link) to exercise the optional relation
            const firstRoot = Object.keys(p.coverage)[0]
            const customCategory = categories.find((c) => c.parentId && catById.get(c.parentId)?.slug === firstRoot)
            const custom = {
                name: "Non-catalogue product (demo)",
                description: "Example of a shop product that is not linked to the catalogue.",
                unit: Unit.PIECE,
                costPrice: "18.000",
                categoryId: customCategory?.id ?? null,
            }
            const same = { companyId, catalogItemId: null, name: custom.name }
            const customProduct =
                (await prisma.product.findFirst({ where: { ...same, listings: { some: { shopId } } }, select: { id: true } })) ??
                (await prisma.product.findFirst({ where: same, orderBy: { createdAt: "asc" }, select: { id: true } })) ??
                (await prisma.product.create({ data: { companyId, ...custom }, select: { id: true } }))
            await list(customProduct.id, { price: "25.000", minOrderQty: null, stock: 10, status: ProductStatus.ACTIVE })
            // A price that was changed by hand and put back by this run must not leave the price with tax behind
            await prisma.$transaction((tx) => recomputeProducts(tx, companyId), { timeout: 120_000 })

            totalOffers += offers.length
            log(`${p.name}: ${offers.length} catalogue offers + 1 free-form`)
        }

        const compared = [...offersPerItem.values()].filter((n) => n >= 2).length
        return `${totalOffers} offers; ${compared} of ${items.length} catalogue items have 2+ competing offers`
    },
}

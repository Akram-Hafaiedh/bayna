// lib/pricing/price-actions.ts
// The database side of taxes. Every function takes the transaction from withAudit, so a tax change and the
// prices it changes commit together. The arithmetic is in price-rules.ts.
//
// Taxes belong to the company and sit on its products; each shop has its own price (ShopListing.price).
// ShopListing.priceTtc is kept equal to computePrice(price, the product's active taxes in the company's order).
// Only this file writes it: after a price change call recomputeProducts, after a tax change the functions
// below do it themselves.
import type { Tx } from "@/lib/audit/run"
import { computePrice, type TaxData, type TaxInput } from "@/lib/pricing/price-rules"
import type { PackInput } from "@/lib/products/product-input"
import { recordPriceHistory } from "@/lib/pricing/price-history"

/** A refusal the person can fix. The API turns it into a response with this status. */
export class PricingError extends Error {
    status: number
    constructor(message: string, status = 409) {
        super(message)
        this.name = "PricingError"
        this.status = status
    }
}

/** Said when somebody without a company role changes what every shop of the company shares. */
export const SHARED_ONLY = "Only people with a company role can change what all the shops share"

/** The company's active taxes in the order they apply. */
async function activeTaxes(tx: Tx, companyId: string): Promise<TaxInput[]> {
    const rows = await tx.taxRate.findMany({
        where: { companyId, isActive: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
        select: { id: true, name: true, kind: true, value: true, appliesOn: true },
    })
    return rows.map((t) => ({ id: t.id, name: t.name, kind: t.kind, value: t.value.toString(), appliesOn: t.appliesOn }))
}

/**
 * Work out and store the price with tax of some products of a company, in every shop that sells them (all
 * products when no ids are given).
 * Returns how many rows changed. Listings in the Trash are kept in step too, so a restore needs nothing.
 * Also adds the price history rows (lib/pricing/price-history.ts), so a change made through here is always recorded.
 */
export async function recomputeProducts(tx: Tx, companyId: string, productIds?: string[]): Promise<number> {
    if (productIds && productIds.length === 0) return 0
    const taxes = await activeTaxes(tx, companyId)
    const listings = await tx.shopListing.findMany({
        where: { shop: { companyId }, ...(productIds ? { productId: { in: productIds } } : {}) },
        select: {
            id: true, price: true, priceTtc: true,
            product: { select: { taxExempt: true, taxes: { select: { taxRateId: true } } } },
            packs: { select: { id: true, price: true, priceTtc: true, pack: { select: { size: true } } } },
        },
    })
    let changed = 0
    for (const p of listings) {
        const carried = new Set(p.product.taxes.map((t) => t.taxRateId))
        const applying = p.product.taxExempt ? [] : taxes.filter((t) => carried.has(t.id))
        const next = computePrice(p.price.toString(), applying).total
        if (next !== p.priceTtc.toFixed(3)) {
            await tx.shopListing.update({ where: { id: p.id }, data: { priceTtc: next } })
            changed++
        }
        for (const pack of p.packs) {
            const ttc = computePrice(pack.price.toString(), applying, Number(pack.pack.size)).total
            if (ttc !== pack.priceTtc.toFixed(3)) await tx.listingPack.update({ where: { id: pack.id }, data: { priceTtc: ttc } })
        }
    }
    // The price history follows: a row for each listing whose price or price with tax now differs from its last row
    await recordPriceHistory(tx, companyId, productIds)
    return changed
}

/** The same packs, whatever their prices? Then a shop only changes its own prices, not what the company sells. */
async function samePacks(tx: Tx, productId: string, packs: readonly PackInput[]): Promise<boolean> {
    const have = await tx.productPack.findMany({ where: { productId }, orderBy: { sortOrder: "asc" }, select: { publicPackId: true, name: true, size: true } })
    const byId = new Map(have.map((p) => [p.publicPackId, p]))
    return packs.every((p) => {
        const h = p.id ? byId.get(p.id) : undefined
        return !!h && h.name === p.name && Number(h.size) === p.size
    })
}

/**
 * The packs this shop sells, from its product form. A pack's name and size belong to the company, so making, renaming
 * or resizing one needs `mayEditShared`. Its price is the shop's. A pack left out is no longer sold by this shop; the
 * company's pack goes when no shop sells it any more. A pack that stays keeps its rows, so carts holding it keep it.
 */
export async function setListingPacks(
    tx: Tx,
    a: { companyId: string; productId: string; listingId: string; packs: readonly PackInput[]; mayEditShared: boolean }
): Promise<void> {
    const have = await tx.productPack.findMany({ where: { productId: a.productId }, select: { id: true, publicPackId: true } })
    const known = new Map(have.map((p) => [p.publicPackId, p.id]))
    if (a.packs.some((p) => p.id !== null && !known.has(p.id))) throw new PricingError("Pack not found", 404)
    const kept = a.packs.flatMap((p) => (p.id ? [p.id] : []))
    if (new Set(kept).size !== kept.length) throw new PricingError("The same pack is listed twice", 400)
    if (!a.mayEditShared && !(await samePacks(tx, a.productId, a.packs))) throw new PricingError(SHARED_ONLY, 403)

    const packIds: string[] = []
    if (a.mayEditShared) {
        // Two packs can swap sizes, and a size is unique per product: park the kept ones on sizes nobody uses first
        for (const [i, id] of kept.entries()) await tx.productPack.update({ where: { publicPackId: id }, data: { size: 9_000_000_000 + i } })
        const others = await tx.productPack.findMany({ where: { productId: a.productId, publicPackId: { notIn: kept } }, select: { id: true, size: true } })
        for (const [i, p] of a.packs.entries()) {
            const data = { name: p.name, size: p.size, sortOrder: i }
            // A size another shop already sells is the same pack
            const same = others.find((o) => Number(o.size) === p.size)
            if (p.id && same) throw new PricingError("Another shop of the company already sells a pack of this size")
            if (p.id) packIds.push((await tx.productPack.update({ where: { publicPackId: p.id }, data })).id)
            else if (same) packIds.push((await tx.productPack.update({ where: { id: same.id }, data })).id)
            else packIds.push((await tx.productPack.create({ data: { ...data, productId: a.productId } })).id)
        }
    } else {
        for (const p of a.packs) packIds.push(known.get(p.id!)!)
    }
    await tx.listingPack.deleteMany({ where: { listingId: a.listingId, packId: { notIn: packIds } } })
    for (const [i, p] of a.packs.entries()) {
        await tx.listingPack.upsert({
            where: { listingId_packId: { listingId: a.listingId, packId: packIds[i] } },
            create: { listingId: a.listingId, packId: packIds[i], price: p.price },
            update: { price: p.price },
        })
    }
    if (a.mayEditShared) await tx.productPack.deleteMany({ where: { productId: a.productId, prices: { none: {} } } })
    await recomputeProducts(tx, a.companyId, [a.productId])
}

/** Product ids that carry a tax. */
async function productsWithTax(tx: Tx, taxRateId: string): Promise<string[]> {
    const rows = await tx.productTax.findMany({ where: { taxRateId }, select: { productId: true } })
    return rows.map((r) => r.productId)
}

/**
 * Choose the taxes of a product, or mark it exempt. `taxIds` and `exempt` exclude each other: exempt means
 * no tax, so choosing taxes clears it and marking exempt clears the taxes. Leave one of them undefined to leave
 * that part as it is.
 */
export async function setProductTaxes(tx: Tx, a: { companyId: string; productId: string; taxIds?: string[]; exempt?: boolean }): Promise<void> {
    const product = await tx.product.findFirst({ where: { id: a.productId, companyId: a.companyId }, select: { id: true } })
    if (!product) throw new PricingError("Product not found", 404)
    const ids = a.taxIds ? [...new Set(a.taxIds)] : undefined
    if (ids && a.exempt === true && ids.length > 0) throw new PricingError("A tax-exempt product cannot carry taxes", 400)
    if (ids && ids.length > 0) {
        const found = await tx.taxRate.count({ where: { companyId: a.companyId, id: { in: ids } } })
        if (found !== ids.length) throw new PricingError("Tax not found", 404)
    }
    if (a.exempt === true) {
        await tx.productTax.deleteMany({ where: { productId: a.productId } })
        await tx.product.update({ where: { id: a.productId }, data: { taxExempt: true } })
    } else if (ids !== undefined) {
        await tx.productTax.deleteMany({ where: { productId: a.productId, taxRateId: { notIn: ids } } })
        const have = new Set((await tx.productTax.findMany({ where: { productId: a.productId }, select: { taxRateId: true } })).map((r) => r.taxRateId))
        const add = ids.filter((id) => !have.has(id))
        if (add.length > 0) await tx.productTax.createMany({ data: add.map((taxRateId) => ({ productId: a.productId, taxRateId })) })
        if (ids.length > 0 || a.exempt === false) await tx.product.update({ where: { id: a.productId }, data: { taxExempt: false } })
    } else if (a.exempt === false) {
        await tx.product.update({ where: { id: a.productId }, data: { taxExempt: false } })
    }
    await recomputeProducts(tx, a.companyId, [a.productId])
}

// ---- the company's taxes ------------------------------------------------------------------------------

export async function createTax(tx: Tx, companyId: string, d: Required<Pick<TaxData, "name" | "kind" | "value">> & TaxData) {
    if (await tx.taxRate.findFirst({ where: { companyId, name: { equals: d.name, mode: "insensitive" } }, select: { id: true } })) {
        throw new PricingError("You already have a tax with this name")
    }
    const last = await tx.taxRate.aggregate({ where: { companyId }, _max: { sortOrder: true } })
    return tx.taxRate.create({
        data: {
            companyId, name: d.name, kind: d.kind, value: d.value, appliesOn: d.appliesOn ?? "BASE",
            isActive: d.isActive ?? true, sortOrder: (last._max.sortOrder ?? -1) + 1,
        },
    })
}

async function ownTax(tx: Tx, companyId: string, id: string) {
    const t = await tx.taxRate.findFirst({ where: { id, companyId } })
    if (!t) throw new PricingError("Tax not found", 404)
    return t
}

/** Edit a tax. Every product that carries it gets its price with tax worked out again. */
export async function updateTax(tx: Tx, companyId: string, id: string, d: TaxData) {
    await ownTax(tx, companyId, id)
    if (d.name !== undefined) {
        const same = await tx.taxRate.findFirst({ where: { companyId, id: { not: id }, name: { equals: d.name, mode: "insensitive" } }, select: { id: true } })
        if (same) throw new PricingError("You already have a tax with this name")
    }
    const updated = await tx.taxRate.update({ where: { id }, data: d })
    await recomputeProducts(tx, companyId, await productsWithTax(tx, id))
    return updated
}

/** Delete a tax; the products that carried it are worked out again without it. */
export async function deleteTax(tx: Tx, companyId: string, id: string): Promise<{ productsChanged: number }> {
    await ownTax(tx, companyId, id)
    const affected = await productsWithTax(tx, id)
    await tx.taxRate.delete({ where: { id } }) // its ProductTax rows go with it
    return { productsChanged: await recomputeProducts(tx, companyId, affected) }
}

/** Put the company's taxes in this order (every tax of the company, once). Prices that depend on the order change. */
export async function reorderTaxes(tx: Tx, companyId: string, orderedIds: string[]): Promise<void> {
    const all = await tx.taxRate.findMany({ where: { companyId }, select: { id: true } })
    const known = new Set(all.map((t) => t.id))
    if (orderedIds.length !== known.size || new Set(orderedIds).size !== orderedIds.length || orderedIds.some((id) => !known.has(id))) {
        throw new PricingError("Send every tax once, in the order you want", 400)
    }
    for (const [i, id] of orderedIds.entries()) await tx.taxRate.update({ where: { id }, data: { sortOrder: i } })
    await recomputeProducts(tx, companyId) // the order can change any product that has two or more taxes
}

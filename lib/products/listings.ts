// lib/products/listings.ts
// What a company sells and which of its shops sell it. A product (name, unit, content, taxes, cost, photos) belongs to
// the company and is entered once; a listing is one shop selling it, at that shop's price.
import type { Tx } from "@/lib/audit/run"
import { toQtyOrNull } from "@/lib/shared/quantity"
import { PricingError } from "@/lib/pricing/price-actions"
import { syncProductTotal } from "@/lib/inventory/stock-actions"
import type { ProductStatus } from "@/app/generated/prisma/enums"

type Content = { contentQty: number | null; contentUnit: string | null }

/** Serialises adding and linking products, so a company cannot end up with the same one twice. */
export async function lockCompanyProducts(tx: Tx, companyId: string): Promise<void> {
    await tx.$queryRaw`SELECT id FROM "Company" WHERE id = ${companyId} FOR NO KEY UPDATE`
}

/** The product a company already has for a catalogue item sold with this content (a bag of 25 kg is not a bag of 50 kg). */
export async function companyProductFor(db: Tx, companyId: string, catalogItemId: string, content: Content, exceptId?: string) {
    return db.product.findFirst({
        where: { companyId, catalogItemId, contentQty: content.contentQty, contentUnit: content.contentUnit, ...(exceptId ? { id: { not: exceptId } } : {}) },
        select: { id: true, publicProductId: true, name: true },
    })
}

/** Inside the transaction of a change: refuse a second product for the same catalogue item and content. */
export async function refuseTwin(tx: Tx, companyId: string, catalogItemId: string, content: Content, exceptId?: string): Promise<void> {
    await lockCompanyProducts(tx, companyId)
    const twin = await companyProductFor(tx, companyId, catalogItemId, content, exceptId)
    if (twin) throw new PricingError("Your company already has this product with this content")
}

/** Start selling a product of the company in a shop. Its stock is what the shop's warehouses already hold. */
export async function addListing(
    tx: Tx,
    a: { shopId: string; productId: string; price: string; minOrderQty: number | null; status: ProductStatus }
): Promise<{ id: string }> {
    const made = await tx.shopListing.create({
        data: {
            shopId: a.shopId, productId: a.productId, price: a.price, priceTtc: a.price, // recomputeProducts works the tax out
            stock: 0, minOrderQty: a.minOrderQty, status: a.status, priceUpdatedAt: new Date(),
        },
        select: { id: true },
    })
    await syncProductTotal(tx, a.productId)
    return made
}

const norm = (v: unknown): unknown => {
    if (v === undefined || v === null || v === "") return null
    if (typeof v === "object" && !Array.isArray(v)) return toQtyOrNull(v as { toString(): string })
    return Array.isArray(v) ? JSON.stringify(v) : v
}

/** The fields of `next` that differ from the row: a form resends everything, and only a real change needs a permission. */
export function changedFields<T extends Record<string, unknown>>(current: Record<string, unknown>, next: T): Partial<T> {
    return Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== undefined && norm(v) !== norm(current[k]))) as Partial<T>
}

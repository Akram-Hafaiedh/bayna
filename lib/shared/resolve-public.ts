// Turns a public id from a request into the database id, only if the row belongs to this shop.
// Null for a malformed id or one that is not the shop's, so routes answer "not found" the same way for both.
import { prisma } from "@/lib/prisma"
import { isPublicId } from "@/lib/shared/public-id"

/** A product, with the decimals the product's unit allows in a quantity. */
export async function productWithDecimals(shopId: string, publicProductId: unknown): Promise<{ id: string; decimals: number } | null> {
    if (!isPublicId(publicProductId)) return null
    const row = await prisma.product.findFirst({ where: { publicProductId, shopId }, select: { id: true, unitRef: { select: { decimals: true } } } })
    return row && { id: row.id, decimals: row.unitRef.decimals }
}

export async function warehouseIdOf(shopId: string, publicWarehouseId: unknown): Promise<string | null> {
    if (!isPublicId(publicWarehouseId)) return null
    const row = await prisma.warehouse.findFirst({ where: { publicWarehouseId, shopId }, select: { id: true } })
    return row?.id ?? null
}

export async function taxIdOf(shopId: string, publicTaxId: unknown): Promise<string | null> {
    if (!isPublicId(publicTaxId)) return null
    const row = await prisma.taxRate.findFirst({ where: { publicTaxId, shopId }, select: { id: true } })
    return row?.id ?? null
}

/** The database id of the shop or business a request names by its public id (null when there is none). */
export async function ownerIdOf(scope: "SHOP" | "BUSINESS", publicId: unknown): Promise<string | null> {
    if (typeof publicId !== "string" || publicId === "") return null
    if (scope === "SHOP") {
        const row = await prisma.shop.findFirst({ where: { publicShopId: publicId, deletedAt: null }, select: { id: true } })
        return row?.id ?? null
    }
    const row = await prisma.business.findFirst({ where: { publicBusinessId: publicId, deletedAt: null }, select: { id: true } })
    return row?.id ?? null
}

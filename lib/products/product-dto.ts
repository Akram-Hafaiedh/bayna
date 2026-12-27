// What an API response shows of a product in a shop: the company's product and the shop's offer as one object. `id` is
// the public id, and nothing names the database rows or who touched them. Use this for every product a route returns.
import type { Prisma } from "@/app/generated/prisma/client"
import { toQtyOrNull } from "@/lib/shared/quantity"

const HIDDEN = ["publicProductId", "companyId", "shopId", "productId", "product", "publicListingId", "createdById", "updatedById", "deletedById"] as const

type Listing = Prisma.ShopListingGetPayload<{ include: { product: true } }>
type Quantities = { stock: number; minOrderQty: number | null; contentQty: number | null }
export type ProductDto<L extends Listing> = Omit<L["product"] & L, (typeof HIDDEN)[number] | keyof Quantities | "id"> & Quantities & { id: string; listingId: string }

export function productDto<L extends Listing>(listing: L): ProductDto<L> {
    const out: Record<string, unknown> = { ...listing.product, ...listing, id: listing.product.publicProductId, listingId: listing.publicListingId }
    for (const k of HIDDEN) delete out[k]
    // Quantities go out as numbers (a Decimal would become text)
    for (const k of ["stock", "minOrderQty", "contentQty"]) if (k in out) out[k] = toQtyOrNull(out[k] as { toString(): string } | null)
    return out as ProductDto<L>
}

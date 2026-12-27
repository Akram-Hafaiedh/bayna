import { Suspense } from "react"
import Link from "next/link"
import { notFound } from "next/navigation"
import { requireShopPage } from "@/lib/shops/shop-auth"
import { getCategoryTree, getShopProduct } from "@/lib/shops/shop-products"
import ProductForm from "@/components/shop/ProductForm"
import ConfirmPriceButton from "@/components/shop/ConfirmPriceButton"
import { companyCan, shopCan } from "@/lib/access/page"
import { listTaxes } from "@/lib/pricing/taxes"
import { prisma } from "@/lib/prisma"
import { timeAgo } from "@/lib/shared/time-ago"
import { shopPath } from "@/lib/shops/shop-paths"

export default function EditProductPage({
    params,
}: {
    params: Promise<{ publicShopId: string; publicProductId: string }>
}) {
    return (
        <div className="max-w-2xl space-y-6">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
                Edit product
            </h1>

            <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-zinc-200" />}>
                <EditProductContent params={params} />
            </Suspense>
        </div>
    )
}

async function EditProductContent({ params }: { params: Promise<{ publicShopId: string; publicProductId: string }> }) {
    const { publicShopId, publicProductId } = await params
    const shop = await requireShopPage(publicShopId)
    if (shop?.status !== "ACTIVE") notFound()

    const [product, categories, perms, shared, warehouseCount, taxes] = await Promise.all([
        getShopProduct(shop.id, publicProductId),
        getCategoryTree(),
        shopCan(shop.id, ["product.price.edit"] as const),
        companyCan(shop.companyId, ["product.listing.edit", "product.price.edit"] as const),
        prisma.warehouse.count({ where: { shops: { some: { shopId: shop.id } }, archivedAt: null } }),
        listTaxes(shop.companyId),
    ])
    if (!product) notFound()

    // "Last changed by": the audit columns hold who and when (set by the database, not the app)
    // The product (shared) or this shop's offer, whichever changed last.
    const rows = await prisma.shopListing.findFirst({
        where: { shopId: shop.id, product: { publicProductId: product.id } },
        select: { updatedAt: true, updatedById: true, product: { select: { updatedAt: true, updatedById: true } } },
    })
    const stamp = rows && (rows.product.updatedAt > rows.updatedAt ? rows.product : rows)
    const changer = stamp?.updatedById
        ? await prisma.user.findUnique({ where: { id: stamp.updatedById }, select: { name: true, email: true } })
        : null

    return (
        <div className="space-y-6">
            {stamp && (
                <p className="text-xs text-zinc-500">
                    Last changed {timeAgo(stamp.updatedAt)}
                    {changer ? ` by ${changer.name || changer.email}` : stamp.updatedById ? "" : " (no person recorded)"}
                    {" · "}
                    <Link href={`${shopPath(publicShopId, "products")}/${product.id}/history`} className="underline hover:text-zinc-700">Price history</Link>
                </p>
            )}
            {product.needsPriceReview && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                    <p className="font-medium">Check the price of this product</p>
                    <p className="mt-0.5 text-amber-800">
                        {product.priceReviewReason ?? "The catalogue item changed."} The price below was set for the old
                        unit, so it may be wrong. Until it is confirmed, this product is left out of comparison.
                    </p>
                    <p className="mt-2 text-amber-800">
                        Enter the new price below and save, or keep the current one.
                    </p>
                    {perms["product.price.edit"] ? (
                        <ConfirmPriceButton productId={product.id} className="mt-2 inline-block" />
                    ) : (
                        <p className="mt-2 font-medium">Ask the owner or a manager to confirm the price.</p>
                    )}
                </div>
            )}
            <ProductForm
                mode="edit"
                categories={categories}
                product={product}
                taxes={taxes}
                canEditPrice={perms["product.price.edit"]}
                canEditShared={shared["product.listing.edit"]}
                canEditTaxes={shared["product.price.edit"]}
                stockManagedAt={warehouseCount > 1 ? `${shopPath(publicShopId, "inventory")}?q=${encodeURIComponent(product.name)}` : undefined}
            />
        </div>
    )
}

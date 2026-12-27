import { Suspense } from "react"
import { requireShopPage } from "@/lib/shops/shop-auth"
import { companyProductsToAdd, getCategoryTree, getProductToAdd } from "@/lib/shops/shop-products"
import CompanyPicker from "@/components/shop/CompanyPicker"
import ProductForm from "@/components/shop/ProductForm"
import { companyCan, shopCan } from "@/lib/access/page"
import { listTaxes } from "@/lib/pricing/taxes"

function Notice({ children }: { children: React.ReactNode }) {
    return <div className="rounded-lg border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-800">{children}</div>
}

type Props = {
    params: Promise<{ publicShopId: string }>
    /** ?product= a product the company already has, to sell in this shop too */
    searchParams: Promise<{ product?: string | string[] }>
}

export default function NewProductPage({ params, searchParams }: Props) {
    return (
        <div className="max-w-2xl space-y-6">
            <div>
                <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
                    Add product
                </h1>
                <p className="mt-1 text-sm text-zinc-500">
                    Sell a product in this shop
                </p>
            </div>

            <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-zinc-200" />}>
                <NewProductContent params={params} searchParams={searchParams} />
            </Suspense>
        </div>
    )
}

async function NewProductContent({ params, searchParams }: Props) {
    const { publicShopId } = await params
    const shop = await requireShopPage(publicShopId)
    if (shop?.status !== "ACTIVE") {
        return (
            <div className="rounded-lg border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                Your account is not verified yet. You can add products once an admin
                approves you.
            </div>
        )
    }
    const { product: wanted } = await searchParams
    const [categories, taxes, perms, shared, more, product] = await Promise.all([
        getCategoryTree(),
        listTaxes(shop.companyId),
        shopCan(shop.id, ["product.listing.create", "product.price.edit"] as const),
        companyCan(shop.companyId, ["product.listing.create", "product.listing.edit", "product.price.edit"] as const),
        companyProductsToAdd(shop.id, shop.companyId),
        typeof wanted === "string" ? getProductToAdd(shop.id, shop.companyId, wanted) : null,
    ])
    if (!perms["product.listing.create"]) return <Notice>You do not have permission to add products to this shop.</Notice>
    const rights = { canEditPrice: perms["product.price.edit"], canEditShared: shared["product.listing.edit"], canEditTaxes: shared["product.price.edit"] }

    if (product) return <ProductForm key={product.id} mode="add" product={product} categories={categories} taxes={taxes} {...rights} />
    return (
        <div className="space-y-6">
            {typeof wanted === "string" && <Notice>This product is not available to add. Your shop may already sell it, or have it in the Trash.</Notice>}
            {shared["product.listing.create"] ? (
                <ProductForm key="new" mode="create" categories={categories} taxes={taxes} companyHasMore={more.total > 0} {...rights} canEditShared />
            ) : (
                <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-6">
                    <p className="text-sm text-zinc-600">
                        Choose a product your company already has, then set this shop&apos;s price. To sell something new, ask a person with a company role to create it first.
                    </p>
                    <CompanyPicker />
                </div>
            )}
        </div>
    )
}

import { Suspense } from "react"
import Link from "next/link"
import { requireShopPage } from "@/lib/shops/shop-auth"
import { shopPath } from "@/lib/shops/shop-paths"
import { companyCan, shopCan } from "@/lib/access/page"
import {
    getFilterCategories,
    getProductPanel,
    getProductStats,
    listProducts,
} from "@/lib/shops/shop-products"
import {
    buildProductsHref,
    hasActiveFilters,
    parseProductFilters,
} from "@/lib/products/product-filters"
import { prisma } from "@/lib/prisma"
import ProductsToolbar from "@/components/shop/ProductsToolbar"
import ProductsTable from "@/components/shop/ProductsTable"
import ProductPanel from "@/components/shop/ProductPanel"
import Pagination from "@/components/shop/Pagination"
import { NavIcon } from "@/components/shell/NavIcon"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

type Params = Promise<{ publicShopId: string }>

export default function ShopProductsPage({
    params,
    searchParams,
}: {
    params: Params
    searchParams: SearchParams
}) {
    return (
        <Suspense fallback={<ListSkeleton />}>
            <ProductsContent params={params} searchParams={searchParams} />
        </Suspense>
    )
}

async function ProductsContent({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
    const { publicShopId } = await params
    const sp = await searchParams
    const base = shopPath(publicShopId, "")
    const shop = await requireShopPage(publicShopId)
    const filters = parseProductFilters(sp)
    const selectedId = typeof sp.product === "string" ? sp.product : null

    if (shop.status !== "ACTIVE") {
        return (
            <Notice>
                Your account is not verified yet. Product listing is available once an
                admin approves you.
            </Notice>
        )
    }

    const [result, stats, categories, perms, shared, warehouseCount] = await Promise.all([
        listProducts(shop.id, filters),
        getProductStats(shop.id),
        getFilterCategories(shop.id),
        shopCan(shop.id, ["product.listing.view", "product.price.edit", "product.stock.edit", "product.listing.edit", "product.listing.create", "product.listing.delete"] as const),
        companyCan(shop.companyId, ["product.listing.create", "product.listing.edit", "product.price.edit"] as const),
        prisma.warehouse.count({ where: { shops: { some: { shopId: shop.id } }, archivedAt: null } }),
    ])
    const panel = selectedId && perms["product.listing.view"] ? await getProductPanel(shop.id, selectedId) : null

    // "Live" for the tabs: everything that is not a draft, hidden or blocked.
    const liveCount = stats.total - stats.draft - stats.hidden - stats.blocked

    if (stats.total === 0) {
        return (
            <div className="rounded-[14px] border border-[#DAD4C6] bg-white">
                <EmptyState base={base} canCreate={perms["product.listing.create"]} trashed={stats.trashed} />
            </div>
        )
    }

    const tabs = [
        { key: "all", label: "All", count: stats.total, amber: false, active: filters.status === "all" && filters.stock === "all" && filters.review === "all", overrides: { status: "all", stock: "all", review: "all" } as const },
        { key: "live", label: "Live", count: liveCount, amber: false, active: filters.status === "active" && filters.stock === "all" && filters.review === "all", overrides: { status: "active", stock: "all", review: "all" } as const },
        { key: "draft", label: "Drafts", count: stats.draft, amber: false, active: filters.status === "draft", overrides: { status: "draft", stock: "all", review: "all" } as const },
        { key: "out", label: "Out of stock", count: stats.outOfStock, amber: stats.outOfStock > 0, active: filters.stock === "out", overrides: { status: "all", stock: "out", review: "all" } as const },
        { key: "low", label: "Low stock", count: stats.lowStock, amber: false, active: filters.stock === "low", overrides: { status: "all", stock: "low", review: "all" } as const },
        { key: "review", label: "Price to check", count: stats.needsReview, amber: stats.needsReview > 0, active: filters.review === "yes", overrides: { status: "all", stock: "all", review: "yes" } as const },
    ]

    return (
        <div className="flex flex-wrap overflow-hidden rounded-[14px] border border-[#DAD4C6] bg-white">
            <section className="min-w-0 flex-1 basis-[700px]">
                {/* Header */}
                <div className="flex flex-wrap items-center gap-3 px-5 pb-0 pt-4">
                    <h1 className="text-[22px] font-bold tracking-[-0.01em] text-[#0A2A30]">Products</h1>
                    <span className="font-mono text-[13px] text-[#5B6D6B]">
                        {stats.total} articles · {shop.name}
                    </span>
                    <div className="flex-1" />
                    {perms["product.listing.create"] && (
                        <Link
                            href={shopPath(publicShopId, "products/new")}
                            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#0E4F57] bg-[#0E4F57] px-3.5 text-[13px] font-semibold text-white hover:bg-[#0b3f45]"
                        >
                            <NavIcon name="plus" size={16} />
                            New product
                        </Link>
                    )}
                </div>

                {/* Tabs */}
                <div role="tablist" aria-label="Status" className="flex gap-0.5 overflow-x-auto overflow-y-hidden border-b border-[#DAD4C6] px-5 pt-2.5">
                    {tabs.map((t) => (
                        <Link
                            key={t.key}
                            href={buildProductsHref(filters, { ...t.overrides })}
                            role="tab"
                            aria-selected={t.active}
                            className={`-mb-px inline-flex h-9 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 text-[13.5px] font-semibold ${
                                t.active ? "border-[#0E4F57] text-[#0A2A30]" : "border-transparent text-[#5B6D6B] hover:text-[#0A2A30]"
                            }`}
                        >
                            {t.label}
                            <b
                                className={`rounded-full px-1.5 py-px font-mono text-[12px] font-medium ${
                                    t.amber && t.count > 0 ? "bg-[#E9A23B] text-[#3A2500]" : "bg-[#EFEADD] text-[#43524F]"
                                }`}
                            >
                                {t.count}
                            </b>
                        </Link>
                    ))}
                </div>

                <ProductsToolbar filters={filters} categories={categories} />

                {result.total === 0 ? (
                    <div className="px-5 py-12 text-center">
                        <p className="font-medium text-[#0A2A30]">No product matches</p>
                        <p className="mt-1 text-sm text-[#5B6D6B]">
                            {hasActiveFilters(filters) ? "Try a different search or clear the filters." : "Nothing to show."}
                        </p>
                    </div>
                ) : (
                    <>
                        <ProductsTable
                            items={result.items}
                            filters={filters}
                            canEditPrice={perms["product.price.edit"]}
                            canEditCost={shared["product.price.edit"]}
                            canEditStock={perms["product.stock.edit"]}
                            stockPerWarehouse={warehouseCount > 1}
                            shopBase={base}
                            selectedId={selectedId}
                            actions={{
                                edit: perms["product.listing.edit"],
                                clone: shared["product.listing.create"] && shared["product.price.edit"],
                                remove: perms["product.listing.delete"],
                            }}
                        />
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#DAD4C6] px-5 py-2 text-[12.5px] text-[#5B6D6B]">
                            <span>
                                {result.total} shown · {liveCount} live
                                {stats.trashed > 0 && (
                                    <>
                                        {" · "}
                                        <Link href={`${base}/products/trash`} className="font-medium text-[#0A2A30] underline">
                                            Trash ({stats.trashed})
                                        </Link>
                                    </>
                                )}
                            </span>
                            <span className="flex-1" />
                            <Pagination filters={filters} page={result.page} pageCount={result.pageCount} total={result.total} />
                        </div>
                    </>
                )}
            </section>

            {panel && (
                <ProductPanel
                    product={panel}
                    shopBase={base}
                    canEditPrice={perms["product.price.edit"]}
                    canEditStock={perms["product.stock.edit"]}
                    canEditListing={perms["product.listing.edit"]}
                    canEditCost={shared["product.price.edit"]}
                    canEditDetails={shared["product.listing.edit"]}
                    stockPerWarehouse={warehouseCount > 1}
                />
            )}
        </div>
    )
}

function EmptyState({ base, canCreate, trashed }: { base: string; canCreate: boolean; trashed: number }) {
    return (
        <div className="p-10 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#DCEBEA] text-[#0A3A41]">
                <NavIcon name="box" size={22} />
            </div>
            <p className="mt-4 font-semibold text-[#0A2A30]">No products yet</p>
            <p className="mt-1 text-sm text-[#5B6D6B]">Pick items from the shared catalogue or add your own.</p>
            {canCreate && (
                <Link
                    href={`${base}/products/new`}
                    className="mt-4 inline-flex h-11 items-center gap-2 rounded-[10px] border border-[#0E4F57] bg-[#0E4F57] px-[18px] text-sm font-semibold text-white hover:bg-[#0b3f45]"
                >
                    <NavIcon name="plus" size={16} />
                    Add your first product
                </Link>
            )}
            {trashed > 0 && (
                <p className="mt-4 text-sm text-[#5B6D6B]">
                    {trashed} removed product{trashed === 1 ? "" : "s"} in the{" "}
                    <Link href={`${base}/products/trash`} className="font-medium text-[#0A2A30] underline">Trash</Link>
                </p>
            )}
        </div>
    )
}

function Notice({ children }: { children: React.ReactNode }) {
    return (
        <div className="rounded-lg border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            {children}
        </div>
    )
}

function ListSkeleton() {
    return (
        <div className="space-y-4">
            <div className="h-10 w-full animate-pulse rounded-lg bg-zinc-200" />
            <div className="h-96 animate-pulse rounded-xl bg-zinc-200" />
        </div>
    )
}

import { Suspense } from "react"
import { prisma } from "@/lib/prisma"
import Link from "next/link"
import { requireShopPage } from "@/lib/shops/shop-auth"
import { shopPath } from "@/lib/shops/shop-paths"
import { shopCan } from "@/lib/access/page"
import { inventoryCounts } from "@/lib/inventory/inventory-view"

export default function ShopDashboardPage({ params }: { params: Promise<{ publicShopId: string }> }) {
    return (
        <div>
            <Suspense fallback={<DashboardSkeleton />}>
                <ShopToday params={params} />
            </Suspense>
        </div>
    )
}

function DashboardSkeleton() {
    return (
        <div className="mt-2 space-y-4">
            <div className="h-24 animate-pulse rounded-xl bg-zinc-200" />
            <div className="grid gap-4 sm:grid-cols-3">
                <div className="h-28 animate-pulse rounded-xl bg-zinc-200" />
                <div className="h-28 animate-pulse rounded-xl bg-zinc-200" />
                <div className="h-28 animate-pulse rounded-xl bg-zinc-200" />
            </div>
        </div>
    )
}

async function ShopToday({ params }: { params: Promise<{ publicShopId: string }> }) {
    const { publicShopId } = await params
    const shop = await requireShopPage(publicShopId)

    const perms = await shopCan(shop.id, [
        "order.request.view_all",
        "order.request.view_assigned",
        "order.request.accept",
        "order.request.update_status",
        "product.listing.view",
        "product.stock.edit",
        "inventory.movement.view",
        "product.price.edit",
        "shop.profile.edit",
    ] as const)

    const canSeeOrders = perms["order.request.view_all"] || perms["order.request.view_assigned"] || perms["order.request.accept"]
    const canSeeProducts = perms["product.listing.view"]
    const canSeeStock = perms["product.stock.edit"] || perms["inventory.movement.view"]

    const [pending, pendingCount, inProgress, productCount, lowStock, needsReview, profile] = await Promise.all([
        canSeeOrders
            ? prisma.orderShop.findFirst({
                  where: { shopId: shop.id, status: "REQUESTED" },
                  orderBy: { expiresAt: "asc" },
                  select: { expiresAt: true },
              })
            : Promise.resolve(null),
        canSeeOrders
            ? prisma.orderShop.count({ where: { shopId: shop.id, status: "REQUESTED" } })
            : Promise.resolve(0),
        canSeeOrders
            ? prisma.orderShop.count({ where: { shopId: shop.id, status: { in: ["ACCEPTED", "PREPARING", "READY"] } } })
            : Promise.resolve(0),
        canSeeProducts ? prisma.product.count({ where: { shopId: shop.id, deletedAt: null } }) : Promise.resolve(0),
        canSeeStock ? inventoryCounts(shop.id) : Promise.resolve({ products: 0, out: 0, low: 0 }),
        perms["product.price.edit"]
            ? prisma.product.count({ where: { shopId: shop.id, deletedAt: null, needsPriceReview: true } })
            : Promise.resolve(0),
        prisma.shop.findUnique({
            where: { id: shop.id },
            select: { description: true, phone: true, address: true, offersDelivery: true },
        }),
    ])

    const nextExpiry = pending?.expiresAt ?? null
    const expiryIn = nextExpiry ? Math.max(0, Math.round((nextExpiry.getTime() - Date.now()) / 3600_000)) : null

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">{shop.name}</h1>
                    <p className="mt-1 text-sm text-zinc-500">
                        {shop.status === "ACTIVE" ? "Here is what needs your attention." : "Finish setting up to start selling."}
                    </p>
                </div>
                {shop.status !== "ACTIVE" && (
                    <span className="rounded-full bg-amber-50 px-3 py-1 text-sm font-medium text-amber-700">
                        {shop.status === "PENDING" ? "Waiting for approval" : shop.status}
                    </span>
                )}
            </div>

            {shop.status !== "ACTIVE" && (
                <section className="rounded-xl border border-zinc-200 bg-white p-5">
                    <h2 className="text-sm font-semibold text-zinc-900">Getting started</h2>
                    <ol className="mt-3 space-y-2.5">
                        <SetupStep done={!!(profile?.description && profile?.phone && profile?.address)} label="Complete your shop profile" href={shopPath(publicShopId, "profile")} />
                        <SetupStep done={productCount > 0} label="Add your products" href={shopPath(publicShopId, "products")} />
                        <SetupStep
                            done={!!profile?.offersDelivery}
                            optional
                            label="Offer delivery (optional — pickup always works)"
                            href={shopPath(publicShopId, "profile")}
                        />
                        <SetupStep
                            done={shop.status === "PENDING"}
                            label={shop.status === "PENDING" ? "Bayna is reviewing your shop" : "Get approved by Bayna"}
                        />
                    </ol>
                </section>
            )}

            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {canSeeOrders && (
                    <Link
                        href={shopPath(publicShopId, "orders")}
                        className="rounded-xl border border-zinc-200 bg-white p-5 transition hover:border-zinc-300"
                    >
                        <h3 className="font-medium text-zinc-900">Orders waiting</h3>
                        <p className={`mt-2 text-3xl font-semibold ${pendingCount > 0 ? "text-amber-600" : "text-zinc-900"}`}>
                            {pendingCount}
                        </p>
                        <p className="mt-1 text-sm text-zinc-500">
                            {pendingCount > 0
                                ? expiryIn != null
                                    ? `Next one expires in ${expiryIn >= 48 ? `${Math.round(expiryIn / 24)}d` : `${expiryIn}h`} — answer soon`
                                    : "Answer before they expire"
                                : "Nothing waiting for an answer"}
                        </p>
                    </Link>
                )}

                {canSeeOrders && inProgress > 0 && (
                    <Link
                        href={shopPath(publicShopId, "orders")}
                        className="rounded-xl border border-zinc-200 bg-white p-5 transition hover:border-zinc-300"
                    >
                        <h3 className="font-medium text-zinc-900">In progress</h3>
                        <p className="mt-2 text-3xl font-semibold text-zinc-900">{inProgress}</p>
                        <p className="mt-1 text-sm text-zinc-500">Accepted, being prepared or ready</p>
                    </Link>
                )}

                {canSeeStock && (lowStock.low > 0 || lowStock.out > 0) && (
                    <Link
                        href={`${shopPath(publicShopId, "inventory")}?stock=${lowStock.low > 0 || lowStock.out === 0 ? "low" : "out"}`}
                        className="rounded-xl border border-zinc-200 bg-white p-5 transition hover:border-zinc-300"
                    >
                        <h3 className="font-medium text-zinc-900">Stock alerts</h3>
                        <p className="mt-2 text-3xl font-semibold text-amber-600">{lowStock.low + lowStock.out}</p>
                        <p className="mt-1 text-sm text-zinc-500">
                            {lowStock.out > 0 ? `${lowStock.out} out of stock` : ""}
                            {lowStock.out > 0 && lowStock.low > 0 ? " · " : ""}
                            {lowStock.low > 0 ? `${lowStock.low} at or below reorder point` : ""}
                        </p>
                    </Link>
                )}

                {needsReview > 0 && (
                    <Link
                        href={`${shopPath(publicShopId, "products")}?review=yes`}
                        className="rounded-xl border border-amber-200 bg-amber-50 p-5 transition hover:bg-amber-100"
                    >
                        <h3 className="font-medium text-amber-900">Price checks</h3>
                        <p className="mt-2 text-3xl font-semibold text-amber-700">{needsReview}</p>
                        <p className="mt-1 text-sm text-amber-800">A catalogue unit changed — confirm the price</p>
                    </Link>
                )}

                {canSeeProducts && (
                    <Link
                        href={shopPath(publicShopId, "products")}
                        className="rounded-xl border border-zinc-200 bg-white p-5 transition hover:border-zinc-300"
                    >
                        <h3 className="font-medium text-zinc-900">Products</h3>
                        <p className="mt-2 text-3xl font-semibold text-zinc-900">{productCount}</p>
                        <p className="mt-1 text-sm text-zinc-500">In your catalog</p>
                    </Link>
                )}
            </section>

            {shop.status === "ACTIVE" && pendingCount === 0 && inProgress === 0 && lowStock.low === 0 && lowStock.out === 0 && needsReview === 0 && (
                <p className="rounded-xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500">
                    All quiet — no orders waiting, no stock alerts, nothing to review.
                </p>
            )}
        </div>
    )
}

function SetupStep({ done, label, href, optional }: { done: boolean; label: string; href?: string; optional?: boolean }) {
    const inner = (
        <>
            <span
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs ${done ? "bg-emerald-100 text-emerald-700" : "border border-zinc-300 text-transparent"}`}
            >
                ✓
            </span>
            <span className={done ? "text-sm text-zinc-400 line-through" : "text-sm text-zinc-800"}>
                {label}
                {optional && <span className="ml-1.5 text-xs text-zinc-400">optional</span>}
            </span>
        </>
    )
    return (
        <li>
            {href && !done ? (
                <Link href={href} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-zinc-50">
                    {inner}
                </Link>
            ) : (
                <div className="flex items-center gap-3 px-2 py-1.5">{inner}</div>
            )}
        </li>
    )
}

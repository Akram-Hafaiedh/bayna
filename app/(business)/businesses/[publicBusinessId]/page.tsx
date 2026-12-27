import { Suspense } from "react"
import Link from "next/link"
import { requireBusinessArea } from "@/lib/businesses/business-auth"
import { businessCan } from "@/lib/access/page"
import { prisma } from "@/lib/prisma"
import StatusPill from "@/components/business/StatusPill"
import { shopPath } from "@/lib/shops/shop-paths"
import type { ShopStatusValue } from "@/lib/shops/shop-status"
import { stillWaiting } from "@/lib/orders/order-status"

export const metadata = { title: "Business" }

// /businesses/[publicBusinessId] is the company's home: every shop at a glance — status, orders
// waiting, products — with the way into each shop's own dashboard. The company-level pages
// (legal profile, subscription, business team and roles) sit next to it in the sidebar.
type Params = Promise<{ publicBusinessId: string }>

export default function BusinessOverviewPage({ params }: { params: Params }) {
    return (
        <div className="space-y-6">
            <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-zinc-200" />}>
                <Overview params={params} />
            </Suspense>
        </div>
    )
}

async function Overview({ params }: { params: Params }) {
    const { publicBusinessId } = await params
    const { business, access } = await requireBusinessArea(publicBusinessId)
    const base = `/businesses/${business.publicBusinessId}`

    const perms = await businessCan(business.id, [
        "business.profile.view",
        "business.team.view",
        "business.shop.create",
        "billing.subscription.view",
        "order.request.view_all",
        "order.request.view_assigned",
        "activity.log.view",
        "business.role.view",
    ] as const)
    const canSeeOrders = perms["order.request.view_all"] || perms["order.request.view_assigned"]

    const shops = await prisma.shop.findMany({
        where: { businessId: business.id, deletedAt: null },
        orderBy: { name: "asc" },
        select: {
            id: true,
            publicShopId: true,
            name: true,
            city: true,
            status: true,
            _count: { select: { products: { where: { deletedAt: null } } } },
        },
    })

    const [subscription, teamCount, pendingRows] = await Promise.all([
        prisma.subscription.findUnique({ where: { businessId: business.id }, include: { plan: { select: { name: true } } } }),
        prisma.accessAssignment.count({ where: { businessId: business.id, status: "ACTIVE" } }),
        canSeeOrders && shops.length > 0
            ? prisma.orderShop.groupBy({
                  by: ["shopId"],
                  where: { shopId: { in: shops.map((s) => s.id) }, ...stillWaiting() },
                  _count: { _all: true },
              })
            : Promise.resolve([]),
    ])

    const pendingByShop = new Map(pendingRows.map((r) => [r.shopId, r._count._all]))
    const reachable = new Set(access.businessShops[business.id] ?? [])
    const totalPending = pendingRows.reduce((a, r) => a + r._count._all, 0)
    const liveShops = shops.filter((s) => s.status === "ACTIVE")

    return (
        <>
            <div>
                <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">{business.name}</h1>
                <p className="mt-1 text-sm text-zinc-500">
                    {shops.length} shop{shops.length === 1 ? "" : "s"} · {liveShops.length} live
                    {subscription ? ` · ${subscription.plan.name} plan` : " · Free plan"}
                </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-zinc-200 bg-white p-5">
                    <h3 className="font-medium text-zinc-900">Orders waiting</h3>
                    <p className={`mt-2 text-3xl font-semibold ${totalPending > 0 ? "text-amber-600" : "text-zinc-900"}`}>
                        {canSeeOrders ? totalPending : "—"}
                    </p>
                    <p className="mt-1 text-sm text-zinc-500">Across all shops</p>
                </div>
                <div className="rounded-xl border border-zinc-200 bg-white p-5">
                    <h3 className="font-medium text-zinc-900">Business team</h3>
                    <p className="mt-2 text-3xl font-semibold text-zinc-900">{teamCount}</p>
                    <p className="mt-1 text-sm text-zinc-500">People with company-level access</p>
                </div>
                <div className="rounded-xl border border-zinc-200 bg-white p-5">
                    <h3 className="font-medium text-zinc-900">Plan</h3>
                    <p className="mt-2 text-xl font-semibold text-zinc-900">{subscription?.plan.name ?? "Free"}</p>
                    <p className="mt-1 text-sm text-zinc-500">
                        <Link href={`${base}/subscription`} className="underline underline-offset-2 hover:text-zinc-700">Subscription</Link>
                    </p>
                </div>
            </div>

            {shops.length === 0 ? (
                <p className="rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center text-sm text-zinc-500">
                    No shops yet — create the first one to start selling.
                </p>
            ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {shops.map((s) => {
                        const pending = pendingByShop.get(s.id) ?? 0
                        const openable = s.status === "ACTIVE" && reachable.has(s.id)
                        return (
                            <div key={s.id} className="rounded-xl border border-zinc-200 bg-white p-5">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <h3 className="truncate font-medium text-zinc-900">{s.name}</h3>
                                        <p className="text-xs text-zinc-500">{s.city}</p>
                                    </div>
                                    <StatusPill status={s.status as ShopStatusValue} />
                                </div>
                                <dl className="mt-3 space-y-1 text-sm">
                                    <div className="flex justify-between">
                                        <dt className="text-zinc-500">Products</dt>
                                        <dd className="tabular-nums text-zinc-800">{s._count.products}</dd>
                                    </div>
                                    {canSeeOrders && (
                                        <div className="flex justify-between">
                                            <dt className="text-zinc-500">Orders waiting</dt>
                                            <dd className={`tabular-nums font-medium ${pending > 0 ? "text-amber-600" : "text-zinc-800"}`}>{pending}</dd>
                                        </div>
                                    )}
                                </dl>
                                <div className="mt-4 flex gap-2">
                                    {openable && (
                                        <Link
                                            href={shopPath(s.publicShopId, "dashboard")}
                                            className="inline-flex h-8 flex-1 items-center justify-center rounded-lg bg-zinc-900 px-3 text-sm font-medium text-white hover:bg-zinc-800"
                                        >
                                            Open shop
                                        </Link>
                                    )}
                                    <Link
                                        href={`${base}/shops/${s.publicShopId}`}
                                        className={`inline-flex h-8 items-center justify-center rounded-lg border border-zinc-300 px-3 text-sm font-medium text-zinc-700 hover:bg-zinc-50 ${openable ? "" : "flex-1"}`}
                                    >
                                        Manage
                                    </Link>
                                </div>
                            </div>
                        )
                    })}
                </div>
            )}
        </>
    )
}

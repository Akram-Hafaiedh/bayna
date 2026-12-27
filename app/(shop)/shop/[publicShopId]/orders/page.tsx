// app/(shop)/shop/[publicShopId]/orders/page.tsx
// The shop's order inbox: status tabs, filters, the table, and one order open in a side panel (?order=).
import { Suspense } from "react"
import Link from "next/link"
import { connection } from "next/server"
import { requireShopPage } from "@/lib/shops/shop-auth"
import { shopPath } from "@/lib/shops/shop-paths"
import { shopCan } from "@/lib/access/page"
import type { ShopPermission } from "@/lib/access/catalogue"
import { prisma } from "@/lib/prisma"
import { actionsFor, type OrderShopStatusValue } from "@/lib/orders/order-status"
import { buildOrdersHref, ORDER_PAGE_SIZES, parseOrderFilters, statusesOfTab, type OrderTab } from "@/lib/orders/order-filters"
import { SHOP_ACTION_PERMISSION } from "@/lib/orders/order-permissions"
import { expireLateRequests } from "@/lib/orders/expire-orders"
import { getOrderPanel, listShopOrders, shopOrderCounts } from "@/lib/orders/shop-orders"
import { NavIcon } from "@/components/shell/NavIcon"
import Pager from "@/components/ui/Pager"
import ShopOrdersToolbar from "@/components/orders/ShopOrdersToolbar"
import ShopOrdersTable from "@/components/orders/ShopOrdersTable"
import ShopOrderPanel from "@/components/orders/ShopOrderPanel"
import { SHOP_ORDER_LABEL } from "@/components/orders/ShopOrderStatusPill"

type Params = Promise<{ publicShopId: string }>
type SearchParams = Promise<Record<string, string | string[] | undefined>>

const TABS: readonly OrderTab[] = ["", "REQUESTED", "ACCEPTED", "PREPARING", "READY", "COMPLETED", "CANCELLED"]

export default function ShopOrdersPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
    return (
        <Suspense fallback={<ListSkeleton />}>
            <OrdersContent params={params} searchParams={searchParams} />
        </Suspense>
    )
}

async function OrdersContent({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
    await connection()
    const { publicShopId } = await params
    const sp = await searchParams
    const shop = await requireShopPage(publicShopId)
    const perms = await shopCan(shop.id, [
        "order.request.view_all", "order.request.accept", "order.request.reject", "order.request.update_status",
        "order.request.cancel", "product.stock.edit", "product.listing.create",
    ] as const)
    if (!perms["order.request.view_all"]) {
        return <p className="text-sm text-[#5B6D6B]">You do not have access to orders.</p>
    }

    // So the tabs, their counts and the table agree about late requests
    await expireLateRequests({ shopId: shop.id })

    const filters = parseOrderFilters(sp)
    const selectedId = typeof sp.order === "string" ? sp.order : null
    const [result, counts, panel, warehouses] = await Promise.all([
        listShopOrders(shop.id, filters),
        shopOrderCounts(shop.id),
        selectedId ? getOrderPanel(shop.id, selectedId) : null,
        prisma.warehouse.findMany({
            where: { shopId: shop.id, archivedAt: null },
            orderBy: [{ isDefault: "desc" }, { name: "asc" }],
            select: { publicWarehouseId: true, name: true, isDefault: true },
        }),
    ])
    const all = Object.values(counts).reduce((a, n) => a + n, 0)

    if (all === 0) {
        return (
            <div className="rounded-[14px] border border-[#DAD4C6] bg-white p-10 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#DCEBEA] text-[#0A3A41]">
                    <NavIcon name="bag" size={22} />
                </div>
                <h1 className="mt-4 font-semibold text-[#0A2A30]">No orders yet</h1>
                <p className="mx-auto mt-1 max-w-[52ch] text-sm text-[#5B6D6B]">
                    When a buyer sends you a request, it shows up here, newest first.
                </p>
                {perms["product.listing.create"] && (
                    <Link
                        href={shopPath(publicShopId, "products/new")}
                        className="mt-4 inline-flex h-11 items-center gap-2 rounded-[10px] border border-[#0E4F57] bg-[#0E4F57] px-[18px] text-sm font-semibold text-white hover:bg-[#0b3f45]"
                    >
                        <NavIcon name="plus" size={16} />
                        Add products
                    </Link>
                )}
            </div>
        )
    }

    const countOf = (tab: OrderTab) =>
        statusesOfTab(tab)?.reduce((n, s: OrderShopStatusValue) => n + (counts[s] ?? 0), 0) ?? all
    // Disputes are rare: their tab only appears when there is one (or when the address asks for it)
    const tabs: OrderTab[] = [...TABS, ...(counts.DISPUTED || filters.status === "DISPUTED" ? (["DISPUTED"] as const) : [])]

    const actions =
        panel && !panel.lapsed
            ? actionsFor(panel.status, "SHOP").filter((m) => {
                  const key = SHOP_ACTION_PERMISSION[m.action] as ShopPermission | undefined
                  return key !== undefined && (perms as Partial<Record<ShopPermission, boolean>>)[key] === true
              })
            : []

    return (
        <div className="flex flex-wrap overflow-hidden rounded-[14px] border border-[#DAD4C6] bg-white">
            <section className="min-w-0 flex-1 basis-[640px]">
                <div className="flex flex-wrap items-center gap-3 px-5 pb-0 pt-4">
                    <h1 className="text-[22px] font-bold tracking-[-0.01em] text-[#0A2A30]">Orders</h1>
                    <span className="font-mono text-[13px] text-[#5B6D6B]">
                        {all} order{all === 1 ? "" : "s"} · {shop.name}
                    </span>
                </div>

                <nav aria-label="Status" className="flex gap-0.5 overflow-x-auto overflow-y-hidden border-b border-[#DAD4C6] px-5 pt-2.5">
                    {tabs.map((tab) => {
                        const active = filters.status === tab
                        const count = countOf(tab)
                        const amber = count > 0 && (tab === "REQUESTED" || tab === "DISPUTED")
                        return (
                            <Link
                                key={tab}
                                href={buildOrdersHref(filters, { status: tab })}
                                aria-current={active ? "page" : undefined}
                                className={`-mb-px inline-flex h-9 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 text-[13.5px] font-semibold ${
                                    active ? "border-[#0E4F57] text-[#0A2A30]" : "border-transparent text-[#5B6D6B] hover:text-[#0A2A30]"
                                }`}
                            >
                                {tab === "" ? "All" : SHOP_ORDER_LABEL[tab]}
                                <b className={`rounded-full px-1.5 py-px font-mono text-[12px] font-medium ${amber ? "bg-[#E9A23B] text-[#3A2500]" : "bg-[#EFEADD] text-[#43524F]"}`}>
                                    {count}
                                </b>
                            </Link>
                        )
                    })}
                </nav>

                <ShopOrdersToolbar filters={filters} />

                {result.total === 0 ? (
                    <div className="border-t border-[#DAD4C6] px-5 py-12 text-center">
                        <p className="font-medium text-[#0A2A30]">No order matches</p>
                        <p className="mt-1 text-sm text-[#5B6D6B]">Try another status, a different search, or clear the filters.</p>
                    </div>
                ) : (
                    <>
                        <ShopOrdersTable
                            items={result.items}
                            filters={filters}
                            selectedId={panel?.id ?? null}
                            canAccept={perms["order.request.accept"]}
                            canDecline={perms["order.request.reject"]}
                        />
                        <div className="border-t border-[#DAD4C6] px-5 py-2">
                            <Pager
                                page={result.page}
                                pageCount={result.pageCount}
                                total={result.total}
                                pageSize={filters.pageSize}
                                pageSizes={ORDER_PAGE_SIZES}
                                pageHref={(page) => buildOrdersHref(filters, { page })}
                                sizeHref={(pageSize) => buildOrdersHref(filters, { pageSize })}
                            />
                        </div>
                    </>
                )}
            </section>

            {panel && (
                <ShopOrderPanel
                    order={panel}
                    publicShopId={publicShopId}
                    orderHref={shopPath(publicShopId, `orders/${panel.id}`)}
                    actions={actions.map((m) => ({ action: m.action, label: m.label }))}
                    warehouses={warehouses}
                    showStock={perms["product.stock.edit"]}
                />
            )}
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

// app/(shop)/shop/[publicShopId]/dashboard/page.tsx
// The shop's home: what needs attention, recent orders, the week's numbers, stock watch and the plan.
import { Suspense } from "react"
import Link from "next/link"
import { prisma } from "@/lib/prisma"
import { auth } from "@/auth"
import { requireShopPage } from "@/lib/shops/shop-auth"
import { shopPath } from "@/lib/shops/shop-paths"
import { shopCan } from "@/lib/access/page"
import { inventoryCounts } from "@/lib/inventory/inventory-view"
import { ORDER_SHOP_STATUS_LABEL, type OrderShopStatusValue } from "@/lib/orders/order-status"
import { timeAgo } from "@/lib/shared/time-ago"
import { NavIcon } from "@/components/shell/NavIcon"
import type { IconName } from "@/lib/backoffice/sidebar-nav"
import { planForBusiness } from "@/lib/plans/plan-limits"
import { limitOf } from "@/lib/plans/plans"
import { effectiveLimit } from "@/lib/billing/addons"
import type { Prisma } from "@/app/generated/prisma/client"

type Params = Promise<{ publicShopId: string }>

// The mockup's palette, kept as constants so the page reads like the design.
const INK = "#0A2A30"
const CARD = "border border-[#DAD4C6] bg-white rounded-[14px]"
const BTN = "inline-flex h-11 items-center justify-center gap-2 rounded-[10px] border border-[#D3CCBB] bg-white px-[18px] text-sm font-semibold text-[#0A2A30] transition hover:bg-[#FBFAF6]"
const BTN_PRIMARY = "border-[#0E4F57] bg-[#0E4F57] text-white hover:bg-[#0b3f45]"
const TH = "px-5 py-2.5 text-left text-xs font-semibold uppercase tracking-[0.06em] text-[#5B6D6B] whitespace-nowrap border-b border-[#DAD4C6]"
const TD = "px-5 py-3.5 border-b border-[#F4F1EA] whitespace-nowrap"

const STATUS_PILL: Record<OrderShopStatusValue, string> = {
    REQUESTED: "bg-[#FFF1D6] text-[#7A4A00]",
    ACCEPTED: "bg-[#DCEBEA] text-[#0A3A41]",
    PREPARING: "bg-[#EEE9FA] text-[#4F34A0]",
    READY: "bg-[#E1F4E8] text-[#0E5C34]",
    COMPLETED: "bg-[#F4F1EA] text-[#5B6D6B]",
    CANCELLED: "bg-[#F4F1EA] text-[#5B6D6B]",
    DECLINED: "bg-[#FCE8E6] text-[#A3231B]",
    EXPIRED: "bg-[#F4F1EA] text-[#5B6D6B]",
    DISPUTED: "bg-[#FCE8E6] text-[#A3231B]",
}

const nf = new Intl.NumberFormat("fr-TN", { minimumFractionDigits: 3, maximumFractionDigits: 3 })
const fmtDt = (n: number) => `${nf.format(n).replace(/[\u00A0\u202F]/g, " ")} DT`

const DEAD = ["CANCELLED", "DECLINED", "EXPIRED"] as const
const SOLD = ["ACCEPTED", "PREPARING", "READY", "COMPLETED"] as const

export default function ShopDashboardPage({ params }: { params: Params }) {
    return (
        <Suspense fallback={<DashboardSkeleton />}>
            <ShopToday params={params} />
        </Suspense>
    )
}

function DashboardSkeleton() {
    return (
        <div className="space-y-7">
            <div className="h-28 animate-pulse rounded-[14px] bg-zinc-200" />
            <div className="flex flex-wrap items-start gap-6">
                <div className="min-w-0 flex-[2_1_560px] space-y-6">
                    <div className="h-56 animate-pulse rounded-[14px] bg-zinc-200" />
                    <div className="h-72 animate-pulse rounded-[14px] bg-zinc-200" />
                </div>
                <div className="min-w-0 flex-1 basis-80 space-y-6">
                    <div className="h-44 animate-pulse rounded-[14px] bg-zinc-200" />
                    <div className="h-56 animate-pulse rounded-[14px] bg-zinc-200" />
                </div>
            </div>
        </div>
    )
}

async function ShopToday({ params }: { params: Params }) {
    const { publicShopId } = await params
    const shop = await requireShopPage(publicShopId)
    const session = await auth()

    const perms = await shopCan(shop.id, [
        "order.request.view_all",
        "order.request.view_assigned",
        "order.request.accept",
        "order.request.update_status",
        "product.listing.view",
        "product.listing.create",
        "product.stock.edit",
        "inventory.movement.view",
        "inventory.adjustment.create",
        "product.price.edit",
        "shop.profile.edit",
    ] as const)

    const canSeeOrders = perms["order.request.view_all"] || perms["order.request.view_assigned"] || perms["order.request.accept"]
    const canSeeOrderTable = perms["order.request.view_all"]
    const canSeeProducts = perms["product.listing.view"]
    const canSeeStock = perms["product.stock.edit"] || perms["inventory.movement.view"]
    const canAddProduct = perms["product.listing.create"]
    const canAddStock = perms["inventory.adjustment.create"] || perms["product.stock.edit"]

    // Monday-start weeks, for the "This week" card and its comparison.
    const now = new Date()
    const sinceMonday = (now.getDay() + 6) % 7
    const weekStart = new Date(now)
    weekStart.setDate(now.getDate() - sinceMonday)
    weekStart.setHours(0, 0, 0, 0)
    const lastWeekStart = new Date(weekStart)
    lastWeekStart.setDate(weekStart.getDate() - 7)

    const liveWhere: Prisma.OrderShopWhereInput = { shopId: shop.id, status: { notIn: [...DEAD] } }
    const soldWhere: Prisma.OrderShopWhereInput = { shopId: shop.id, status: { in: [...SOLD] } }

    const [
        pending, pendingCount, readyCount, productCount, liveProducts, lowStock, needsReview,
        recent, weekOrders, lastWeekOrders, weekSalesAgg, lastWeekSalesAgg, business, profile,
    ] = await Promise.all([
        canSeeOrders
            ? prisma.orderShop.findFirst({
                  where: { shopId: shop.id, status: "REQUESTED" },
                  orderBy: { expiresAt: "asc" },
                  select: { expiresAt: true },
              })
            : Promise.resolve(null),
        canSeeOrders ? prisma.orderShop.count({ where: { shopId: shop.id, status: "REQUESTED" } }) : Promise.resolve(0),
        canSeeOrders ? prisma.orderShop.count({ where: { shopId: shop.id, status: "READY" } }) : Promise.resolve(0),
        canSeeProducts ? prisma.product.count({ where: { shopId: shop.id, deletedAt: null } }) : Promise.resolve(0),
        canSeeProducts
            ? prisma.product.count({ where: { shopId: shop.id, deletedAt: null, status: "ACTIVE" } })
            : Promise.resolve(0),
        canSeeStock ? inventoryCounts(shop.id) : Promise.resolve({ products: 0, out: 0, low: 0 }),
        perms["product.price.edit"]
            ? prisma.product.count({ where: { shopId: shop.id, deletedAt: null, needsPriceReview: true } })
            : Promise.resolve(0),
        canSeeOrderTable
            ? prisma.orderShop.findMany({
                  where: { shopId: shop.id },
                  orderBy: { createdAt: "desc" },
                  take: 6,
                  select: {
                      publicOrderShopId: true,
                      status: true,
                      totalTtc: true,
                      createdAt: true,
                      order: { select: { orderNumber: true, buyerName: true, buyerCompanyName: true } },
                      _count: { select: { items: true } },
                  },
              })
            : Promise.resolve([]),
        canSeeOrders
            ? prisma.orderShop.count({ where: { ...liveWhere, createdAt: { gte: weekStart } } })
            : Promise.resolve(0),
        canSeeOrders
            ? prisma.orderShop.count({ where: { ...liveWhere, createdAt: { gte: lastWeekStart, lt: weekStart } } })
            : Promise.resolve(0),
        canSeeOrders
            ? prisma.orderShop.aggregate({ _sum: { totalTtc: true }, where: { ...soldWhere, createdAt: { gte: weekStart } } })
            : Promise.resolve({ _sum: { totalTtc: null } }),
        canSeeOrders
            ? prisma.orderShop.aggregate({ _sum: { totalTtc: true }, where: { ...soldWhere, createdAt: { gte: lastWeekStart, lt: weekStart } } })
            : Promise.resolve({ _sum: { totalTtc: null } }),
        prisma.business.findUnique({ where: { id: shop.businessId }, select: { name: true, publicBusinessId: true } }),
        prisma.shop.findUnique({
            where: { id: shop.id },
            select: { description: true, phone: true, address: true, offersDelivery: true },
        }),
    ])

    // A name to quote in the stock alert ("3 are out, including …") — only fetched when it will show.
    const stockSample =
        canSeeStock && lowStock.out > 0
            ? await prisma.product.findFirst({
                  where: { shopId: shop.id, deletedAt: null, stock: { lte: 0 } },
                  orderBy: { name: "asc" },
                  select: { name: true },
              })
            : null

    // Stock watch: products out of stock, then the ones closest to (or under) their reorder point.
    const stockWatch = canSeeStock
        ? (
              await prisma.product.findMany({
                  where: {
                      shopId: shop.id,
                      deletedAt: null,
                      OR: [{ stock: { lte: 0 } }, { stockLevels: { some: { reorderPoint: { not: null } } } }],
                  },
                  select: { name: true, stock: true, stockLevels: { select: { reorderPoint: true } } },
                  take: 200,
              })
          )
              .map((p) => {
                  const point = Math.max(0, ...p.stockLevels.map((l) => l.reorderPoint ?? 0)) || null
                  const out = p.stock <= 0
                  const low = !out && point !== null && p.stock <= point
                  return { name: p.name, stock: p.stock, point, out, low, ratio: point ? p.stock / point : 0 }
              })
              .filter((i) => i.out || i.low)
              .sort((a, b) => Number(b.out) - Number(a.out) || a.ratio - b.ratio)
              .slice(0, 4)
        : []

    // Plan card: which plan the business is on and how many of its shops are in use.
    const planInfo = business
        ? await (async () => {
              const bp = await planForBusiness(shop.businessId)
              const [used, limit] = await Promise.all([
                  prisma.shop.count({ where: { businessId: shop.businessId, deletedAt: null, status: { not: "CLOSED" } } }),
                  effectiveLimit(shop.businessId, bp.plan.key, limitOf(bp.plan.limits, "shops"), "shops"),
              ])
              return { name: bp.plan.name, used, limit }
          })()
        : null

    // Greeting
    const hour = now.getHours()
    const daypart = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening"
    const firstName = session?.user?.name?.trim().split(/\s+/)[0]
    const dateLine = now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })

    // "Needs you" rows — only the ones that apply, each with its icon, colours and action.
    const nextExpiry = pending?.expiresAt ?? null
    const expiryHours = nextExpiry ? Math.max(0, Math.round((nextExpiry.getTime() - now.getTime()) / 3600_000)) : null
    const stockAlerts = lowStock.low + lowStock.out
    const stockHref = `${shopPath(publicShopId, "inventory")}?stock=${lowStock.out > 0 ? "out" : "low"}`

    type Need = { icon: IconName; box: string; title: string; sub: string; href: string; cta: string }
    const needs: Need[] = []
    if (canSeeOrders && pendingCount > 0) {
        needs.push({
            icon: "bag",
            box: "bg-[#FFF1D6] text-[#7A4A00]",
            title: `${pendingCount} order${pendingCount > 1 ? "s are" : " is"} waiting for an answer`,
            sub:
                expiryHours !== null
                    ? expiryHours < 1
                        ? "The next request expires within the hour."
                        : `The next request expires in ${expiryHours >= 48 ? `${Math.round(expiryHours / 24)} days` : `${expiryHours} hours`}.`
                    : "Answer before they expire.",
            href: shopPath(publicShopId, "orders"),
            cta: "Review orders",
        })
    }
    if (canSeeStock && stockAlerts > 0) {
        const parts: string[] = []
        if (lowStock.out > 0) parts.push(`${lowStock.out} out${stockSample ? `, including ${stockSample.name}` : ""}`)
        if (lowStock.low > 0) parts.push(`${lowStock.low} at or below reorder point`)
        needs.push({
            icon: "layers",
            box: "bg-[#FCE8E6] text-[#A3231B]",
            title: `${stockAlerts} product${stockAlerts > 1 ? "s are" : " is"} low or out of stock`,
            sub: parts.join(" · ") + ".",
            href: stockHref,
            cta: "Restock",
        })
    }
    if (perms["product.price.edit"] && needsReview > 0) {
        needs.push({
            icon: "percent",
            box: "bg-[#DCEBEA] text-[#0A3A41]",
            title: `${needsReview} price${needsReview > 1 ? "s need" : " needs"} a check`,
            sub: "The unit changed in the catalogue — confirm the price.",
            href: `${shopPath(publicShopId, "products")}?review=yes`,
            cta: "Confirm prices",
        })
    }

    const weekSales = Number(weekSalesAgg._sum.totalTtc ?? 0)
    const lastWeekSales = Number(lastWeekSalesAgg._sum.totalTtc ?? 0)
    const ordersDelta = weekOrders - lastWeekOrders
    const salesDeltaPct = lastWeekSales > 0 ? Math.round(((weekSales - lastWeekSales) / lastWeekSales) * 100) : null

    return (
        <div className="space-y-7">
            {/* Greeting */}
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <div className="font-mono text-[13px] text-[#5B6D6B]">{dateLine}</div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-3">
                        <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.02em]" style={{ color: INK }}>
                            Good {daypart}
                            {firstName ? `, ${firstName}` : ""}
                        </h1>
                        {shop.status === "ACTIVE" ? (
                            <span className="inline-flex h-6 items-center rounded-full bg-[#E1F4E8] px-2.5 text-xs font-semibold text-[#0E5C34]">
                                {shop.name} is live
                            </span>
                        ) : (
                            <span className="inline-flex h-6 items-center rounded-full bg-[#FFF1D6] px-2.5 text-xs font-semibold text-[#7A4A00]">
                                {shop.status === "PENDING" ? "Waiting for approval" : shop.status}
                            </span>
                        )}
                    </div>
                    <p className="mt-2 max-w-[60ch] text-[15px] leading-relaxed text-[#5B6D6B]">
                        {shop.status !== "ACTIVE"
                            ? "Finish setting up to start selling."
                            : needs.length > 0
                              ? `${needs.length} thing${needs.length > 1 ? "s" : ""} need${needs.length > 1 ? "" : "s"} you today. Everything else is running.`
                              : "Nothing needs you right now. Everything is running."}
                    </p>
                </div>
                {(canAddStock || canAddProduct) && (
                    <div className="flex gap-3">
                        {canAddStock && (
                            <Link href={shopPath(publicShopId, "inventory")} className={BTN}>
                                Add stock
                            </Link>
                        )}
                        {canAddProduct && (
                            <Link href={shopPath(publicShopId, "products/new")} className={`${BTN} ${BTN_PRIMARY}`}>
                                <NavIcon name="plus" size={18} />
                                Add product
                            </Link>
                        )}
                    </div>
                )}
            </div>

            {shop.status !== "ACTIVE" && (
                <section className={`${CARD} p-5`}>
                    <h2 className="text-sm font-semibold" style={{ color: INK }}>
                        Getting started
                    </h2>
                    <ol className="mt-3 space-y-2.5">
                        <SetupStep done={!!(profile?.description && profile?.phone && profile?.address)} label="Complete your shop profile" href={shopPath(publicShopId, "profile")} />
                        <SetupStep done={productCount > 0} label="Add your products" href={shopPath(publicShopId, "products")} />
                        <SetupStep done={!!profile?.offersDelivery} optional label="Offer delivery (optional — pickup always works)" href={shopPath(publicShopId, "profile")} />
                        <SetupStep done={shop.status === "PENDING"} label={shop.status === "PENDING" ? "Bayna is reviewing your shop" : "Get approved by Bayna"} />
                    </ol>
                </section>
            )}

            <div className="flex flex-wrap items-start gap-6">
                {/* Left column */}
                <div className="flex min-w-0 flex-[2_1_560px] flex-col gap-6">
                    {/* Needs you */}
                    <section className={CARD} aria-label="Needs you">
                        <div className="flex items-center justify-between gap-3 px-5 py-[18px]">
                            <h2 className="text-[17px] font-semibold" style={{ color: INK }}>
                                Needs you
                            </h2>
                            {needs.length > 0 ? (
                                <span className="inline-flex h-6 items-center rounded-full bg-[#FFF1D6] px-2.5 text-xs font-semibold text-[#7A4A00]">
                                    {needs.length} to do
                                </span>
                            ) : (
                                <span className="inline-flex h-6 items-center rounded-full bg-[#E1F4E8] px-2.5 text-xs font-semibold text-[#0E5C34]">
                                    All clear
                                </span>
                            )}
                        </div>
                        {needs.length === 0 ? (
                            <p className="border-t border-[#DAD4C6] px-5 py-4 text-sm text-[#5B6D6B]">
                                Nothing needs you right now — orders, stock and prices are all in order.
                            </p>
                        ) : (
                            needs.map((n) => (
                                <div
                                    key={n.cta}
                                    className="flex flex-wrap items-center gap-4 border-t border-[#DAD4C6] px-5 py-4"
                                >
                                    <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${n.box}`}>
                                        <NavIcon name={n.icon} size={22} />
                                    </div>
                                    <div className="min-w-0 flex-1 basis-64">
                                        <div className="text-[15px] font-semibold" style={{ color: INK }}>
                                            {n.title}
                                        </div>
                                        <div className="mt-0.5 text-sm leading-snug text-[#5B6D6B]">{n.sub}</div>
                                    </div>
                                    <Link href={n.href} className={`${BTN} h-11`}>
                                        {n.cta}
                                    </Link>
                                </div>
                            ))
                        )}
                    </section>

                    {/* Recent orders */}
                    {canSeeOrderTable && (
                        <section className={`${CARD} overflow-hidden`} aria-label="Recent orders">
                            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-[18px]">
                                <h2 className="text-[17px] font-semibold" style={{ color: INK }}>
                                    Recent orders
                                </h2>
                                <Link
                                    href={shopPath(publicShopId, "orders")}
                                    className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[#0A3A41] hover:underline"
                                >
                                    See all orders
                                    <NavIcon name="chevron" size={16} />
                                </Link>
                            </div>
                            <div className="overflow-x-auto border-t border-[#DAD4C6]">
                                <table className="w-full border-collapse text-sm">
                                    <thead>
                                        <tr>
                                            <th className={TH}>Order</th>
                                            <th className={TH}>Buyer</th>
                                            <th className={TH}>Items</th>
                                            <th className={`${TH} text-right`}>Total</th>
                                            <th className={TH}>Status</th>
                                            <th className={TH}>Received</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {recent.length === 0 ? (
                                            <tr>
                                                <td colSpan={6} className={`${TD} text-center text-[#5B6D6B]`}>
                                                    No orders yet.
                                                </td>
                                            </tr>
                                        ) : (
                                            recent.map((s) => (
                                                <tr key={s.publicOrderShopId} className="hover:bg-[#FBFAF6]">
                                                    <td className={`${TD} font-mono`}>
                                                        <Link
                                                            href={shopPath(publicShopId, `orders/${s.publicOrderShopId}`)}
                                                            className="text-[#0A3A41] hover:underline"
                                                        >
                                                            #{s.order.orderNumber}
                                                        </Link>
                                                    </td>
                                                    <td className={`${TD} font-semibold`} style={{ color: INK }}>
                                                        {s.order.buyerCompanyName ?? s.order.buyerName}
                                                    </td>
                                                    <td className={`${TD} text-[#5B6D6B]`}>{s._count.items}</td>
                                                    <td className={`${TD} text-right font-mono`}>{fmtDt(Number(s.totalTtc))}</td>
                                                    <td className={TD}>
                                                        <span
                                                            className={`inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap ${STATUS_PILL[s.status]}`}
                                                        >
                                                            {ORDER_SHOP_STATUS_LABEL[s.status]}
                                                        </span>
                                                    </td>
                                                    <td className={`${TD} text-[#5B6D6B]`}>{timeAgo(s.createdAt)}</td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </section>
                    )}
                </div>

                {/* Right column */}
                <div className="flex min-w-0 flex-1 basis-80 flex-col gap-6">
                    {/* This week */}
                    {(canSeeOrders || canSeeProducts) && (
                        <section className={`${CARD} p-5`} aria-label="This week">
                            <h2 className="mb-4 text-[17px] font-semibold" style={{ color: INK }}>
                                This week
                            </h2>
                            <div className="grid grid-cols-2 gap-x-4 gap-y-5">
                                {canSeeOrders && (
                                    <Stat
                                        label="Orders"
                                        value={String(weekOrders)}
                                        sub={
                                            ordersDelta > 0
                                                ? `${ordersDelta} more than last week`
                                                : ordersDelta < 0
                                                  ? `${-ordersDelta} fewer than last week`
                                                  : "same as last week"
                                        }
                                        subTone={ordersDelta > 0 ? "green" : ordersDelta < 0 ? "red" : "muted"}
                                    />
                                )}
                                {canSeeOrders && (
                                    <Stat
                                        label="Sales"
                                        value={fmtDt(weekSales)}
                                        sub={
                                            salesDeltaPct === null
                                                ? lastWeekSales > 0
                                                    ? "no sales last week"
                                                    : "first sales this week"
                                                : salesDeltaPct > 0
                                                  ? `${salesDeltaPct}% up`
                                                  : salesDeltaPct < 0
                                                    ? `${-salesDeltaPct}% down`
                                                    : "flat vs last week"
                                        }
                                        subTone={salesDeltaPct === null ? "muted" : salesDeltaPct > 0 ? "green" : salesDeltaPct < 0 ? "red" : "muted"}
                                    />
                                )}
                                {canSeeProducts && (
                                    <Stat
                                        label="Products live"
                                        value={String(liveProducts)}
                                        sub={`of ${productCount} listed`}
                                        subTone="muted"
                                    />
                                )}
                                {canSeeOrders && (
                                    <Stat
                                        label="Ready for pickup"
                                        value={String(readyCount)}
                                        sub="ready for pickup or delivery"
                                        subTone="muted"
                                    />
                                )}
                            </div>
                        </section>
                    )}

                    {/* Stock watch */}
                    {canSeeStock && stockWatch.length > 0 && (
                        <section className={`${CARD} p-5`} aria-label="Stock watch">
                            <div className="mb-1.5 flex items-center justify-between gap-3">
                                <h2 className="text-[17px] font-semibold" style={{ color: INK }}>
                                    Stock watch
                                </h2>
                                <Link
                                    href={shopPath(publicShopId, "inventory")}
                                    className="inline-flex min-h-11 items-center text-sm font-semibold text-[#0A3A41] hover:underline"
                                >
                                    Inventory
                                </Link>
                            </div>
                            <div className="mt-1.5 flex flex-col gap-4">
                                {stockWatch.map((i) => {
                                    const pct = i.out ? 2 : i.point ? Math.max(2, Math.min(100, (i.stock / i.point) * 100)) : 100
                                    return (
                                        <div key={i.name}>
                                            <div className="flex justify-between gap-3 text-sm">
                                                <span className="truncate font-semibold" style={{ color: INK }} title={i.name}>
                                                    {i.name}
                                                </span>
                                                <span
                                                    className={`font-mono font-semibold whitespace-nowrap ${i.out ? "text-[#A3231B]" : "text-[#7A4A00]"}`}
                                                >
                                                    {i.out ? `${Math.max(0, i.stock)} left` : `${i.stock} of ${i.point}`}
                                                </span>
                                            </div>
                                            <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#F4F1EA]">
                                                <div
                                                    className="h-full rounded-full"
                                                    style={{ width: `${pct}%`, background: i.out ? "#D9362B" : "#E0A21B" }}
                                                />
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>
                        </section>
                    )}

                    {/* Plan */}
                    {business && planInfo && (
                        <section
                            className="flex flex-col gap-3.5 rounded-[14px] p-5 text-[#CFC8B8]"
                            style={{ background: INK }}
                            aria-label="Plan"
                        >
                            <div className="flex items-center justify-between gap-3">
                                <h2 className="text-[17px] font-semibold text-white">{business.name}</h2>
                                <span className="inline-flex h-6 items-center rounded-full bg-[#124047] px-2.5 text-xs font-semibold text-white">
                                    {planInfo.name} plan
                                </span>
                            </div>
                            <p className="text-sm leading-relaxed">
                                {planInfo.limit !== null
                                    ? `${planInfo.used} of ${planInfo.limit} shops used. `
                                    : `${planInfo.used} shop${planInfo.used === 1 ? "" : "s"} on this plan. `}
                                Invoices, clients and team seats are managed at company level.
                            </p>
                            <Link
                                href={`/businesses/${business.publicBusinessId}`}
                                className="inline-flex h-11 items-center justify-center gap-2 self-start rounded-[10px] border border-[#2A5A61] bg-transparent px-[18px] text-sm font-semibold text-white transition hover:bg-[#12333a]"
                            >
                                Open company
                                <NavIcon name="chevron" size={16} />
                            </Link>
                        </section>
                    )}
                </div>
            </div>
        </div>
    )
}

function Stat({ label, value, sub, subTone }: { label: string; value: string; sub: string; subTone: "green" | "red" | "muted" }) {
    const subClass = subTone === "green" ? "text-[#0E5C34]" : subTone === "red" ? "text-[#A3231B]" : "text-[#5B6D6B]"
    return (
        <div className="min-w-0">
            <div className="text-[13px] text-[#5B6D6B]">{label}</div>
            <div className="mt-1 font-mono text-[30px] font-medium leading-none tracking-[-0.02em]" style={{ color: INK }}>
                {value}
            </div>
            <div className={`mt-1 truncate text-[13px] ${subClass}`} title={sub}>
                {sub}
            </div>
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

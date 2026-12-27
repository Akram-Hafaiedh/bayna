// app/(shop)/shop/[publicShopId]/orders/[publicOrderShopId]/page.tsx
// One order slice as the shop sees it: buyer, items, delivery details, timeline, and the actions
// the person's permissions allow (accept with a warehouse, decline, prepare, ready, hand over, cancel).
import { Suspense } from "react"
import Link from "next/link"
import { connection } from "next/server"
import { notFound } from "next/navigation"
import { requireShopPage } from "@/lib/shops/shop-auth"
import { shopPath } from "@/lib/shops/shop-paths"
import { shopCan } from "@/lib/access/page"
import { prisma } from "@/lib/prisma"
import { getUnits } from "@/lib/catalogue/unit-store"
import { packText, unitLabel } from "@/lib/catalogue/units"
import { formatQty, roundQty, toQty } from "@/lib/shared/quantity"
import { ORDER_SHOP_STATUS_LABEL, ORDER_SHOP_STATUS_TONE, actionsFor } from "@/lib/orders/order-status"
import type { StatusTone } from "@/lib/shops/shop-status"
import type { ShopPermission } from "@/lib/access/catalogue"
import { SHOP_ACTION_PERMISSION } from "@/lib/orders/order-permissions"
import ShopOrderActions from "@/components/orders/ShopOrderActions"
import { timeAgo } from "@/lib/shared/time-ago"

type Params = Promise<{ publicShopId: string; publicOrderShopId: string }>

const TONE_CLASS: Record<StatusTone, string> = {
    amber: "bg-amber-50 text-amber-700",
    green: "bg-emerald-50 text-emerald-700",
    zinc: "bg-zinc-100 text-zinc-600",
    red: "bg-red-50 text-red-600",
}

const ACTOR_LABEL: Record<string, string> = { BUYER: "Customer", SHOP: "Shop", PLATFORM: "Bayna", SYSTEM: "System" }

export default function ShopOrderPage({ params }: { params: Params }) {
    return (
        <div className="space-y-6">
            <Suspense fallback={<div className="h-40 animate-pulse rounded-xl bg-white" />}>
                <OrderContent params={params} />
            </Suspense>
        </div>
    )
}

async function OrderContent({ params }: { params: Params }) {
    await connection()
    const { publicShopId, publicOrderShopId } = await params
    const shop = await requireShopPage(publicShopId)
    const access = await shopCan(shop.id, ["order.request.view_all"] as const)
    if (!access["order.request.view_all"]) {
        return <p className="text-sm text-[#5B6D6B]">You do not have access to orders.</p>
    }

    const slice = await prisma.orderShop.findFirst({
        where: { publicOrderShopId, shopId: shop.id },
        include: {
            order: { select: { publicOrderId: true, orderNumber: true, buyerName: true, buyerPhone: true, buyerNote: true, deliveryAddress: true, deliveryCity: true, deliveryGovernorate: true, status: true } },
            items: { orderBy: { createdAt: "asc" }, include: { taxes: true } },
            history: { orderBy: { createdAt: "asc" } },
        },
    })
    if (!slice) notFound()

    const keys = Object.values(SHOP_ACTION_PERMISSION)
    const perms = await shopCan(shop.id, [...new Set(keys), "product.stock.edit"] as ShopPermission[])
    const warehouses = await prisma.warehouse.findMany({
        where: { shopId: shop.id, archivedAt: null },
        orderBy: [{ isDefault: "desc" }, { name: "asc" }],
        select: { publicWarehouseId: true, name: true, isDefault: true },
    })

    // Stock on hand across the live warehouses, so the person answering can see if the order can be filled
    const productIds = slice.items.map((i) => i.productId).filter((x): x is string => !!x)
    const stockRows = productIds.length
        ? await prisma.stockLevel.groupBy({
              by: ["productId"],
              where: { productId: { in: productIds }, warehouse: { shopId: shop.id, archivedAt: null } },
              _sum: { quantity: true },
          })
        : []
    const stockByProduct = new Map(stockRows.map((r) => [r.productId, toQty(r._sum.quantity)]))

    const units = await getUnits()

    const allowed = actionsFor(slice.status, "SHOP")
        .filter((m) => {
            const key = SHOP_ACTION_PERMISSION[m.action]
            return key ? perms[key] : false
        })
        .map((m) => ({ action: m.action, label: m.label }))

    return (
        <>
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <Link href={shopPath(publicShopId, "orders")} className="text-sm text-zinc-500 hover:text-zinc-800">← Orders</Link>
                    <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">
                        Order #{slice.order.orderNumber}
                    </h1>
                    <p className="mt-1 text-sm text-zinc-500">
                        {slice.order.buyerName} · {slice.order.buyerPhone} · {timeAgo(slice.createdAt)}
                    </p>
                </div>
                <span className={`rounded-full px-3 py-1 text-sm font-medium ${TONE_CLASS[ORDER_SHOP_STATUS_TONE[slice.status]]}`}>
                    {ORDER_SHOP_STATUS_LABEL[slice.status]}
                </span>
            </div>

            <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
                <div className="space-y-6">
                    <section className="rounded-xl border border-zinc-200 bg-white">
                        <h2 className="border-b border-zinc-100 px-5 py-3 text-sm font-semibold text-zinc-900">Items</h2>
                        <ul className="divide-y divide-zinc-100 px-5">
                            {slice.items.map((i) => (
                                <li key={i.id} className="flex justify-between py-3 text-sm">
                                    <span className="text-zinc-700">
                                        {i.productName} <span className="text-zinc-400">× {formatQty(toQty(i.quantity))} {i.packName ? packText(units, { name: i.packName, size: toQty(i.packSize) }, i.unit, "en") : unitLabel(units, i.unit)}</span>
                                        {i.sku && <span className="ml-2 text-xs text-zinc-400">{i.sku}</span>}
                                        {perms["product.stock.edit"] && i.productId && (
                                            <span className={`ml-2 text-xs ${(stockByProduct.get(i.productId) ?? 0) < roundQty(toQty(i.quantity) * toQty(i.packSize)) ? "text-red-600" : "text-emerald-700"}`}>
                                                · {formatQty(stockByProduct.get(i.productId) ?? 0)} {unitLabel(units, i.unit)} in stock
                                            </span>
                                        )}
                                    </span>
                                    <span className="text-zinc-900">{Number(i.lineTotalTtc).toFixed(3)} TND</span>
                                </li>
                            ))}
                        </ul>
                        <dl className="space-y-1 border-t border-zinc-100 px-5 py-3 text-sm">
                            <div className="flex justify-between"><dt className="text-zinc-500">Goods + tax</dt><dd>{(Number(slice.subtotalHt) + Number(slice.taxTotal)).toFixed(3)} TND</dd></div>
                            {slice.fulfilment === "DELIVERY" && (
                                <div className="flex justify-between"><dt className="text-zinc-500">Delivery fee</dt><dd>{Number(slice.deliveryFee).toFixed(3)} TND</dd></div>
                            )}
                            <div className="flex justify-between font-semibold"><dt>Total</dt><dd>{Number(slice.totalTtc).toFixed(3)} TND</dd></div>
                        </dl>
                    </section>

                    <section className="rounded-xl border border-zinc-200 bg-white p-5">
                        <h2 className="text-sm font-semibold text-zinc-900">Timeline</h2>
                        <ol className="mt-3 space-y-2">
                            {slice.history.map((h) => (
                                <li key={h.id} className="flex items-baseline gap-2 text-sm text-zinc-600">
                                    <span className="w-16 shrink-0 text-xs font-medium text-zinc-500">{ACTOR_LABEL[h.actor] ?? h.actor}</span>
                                    <span>
                                        {h.fromStatus ? `${ORDER_SHOP_STATUS_LABEL[h.fromStatus]} → ` : ""}
                                        {ORDER_SHOP_STATUS_LABEL[h.toStatus]}
                                        {h.note ? ` — ${h.note}` : ""}
                                    </span>
                                    <span className="ml-auto shrink-0 text-xs text-zinc-400">{timeAgo(h.createdAt)}</span>
                                </li>
                            ))}
                        </ol>
                    </section>
                </div>

                <aside className="space-y-6">
                    <section className="rounded-xl border border-zinc-200 bg-white p-5">
                        <h2 className="text-sm font-semibold text-zinc-900">Fulfilment</h2>
                        <dl className="mt-3 space-y-2 text-sm">
                            <div className="flex justify-between"><dt className="text-zinc-500">Method</dt><dd className="font-medium">{slice.fulfilment === "DELIVERY" ? "Delivery" : "Pickup"}</dd></div>
                            {slice.fulfilment === "DELIVERY" ? (
                                <>
                                    <div className="flex justify-between gap-4"><dt className="text-zinc-500">Deliver to</dt><dd className="text-right font-medium">{[slice.order.deliveryAddress, slice.order.deliveryCity, slice.order.deliveryGovernorate].filter(Boolean).join(", ")}</dd></div>
                                </>
                            ) : (
                                <div className="flex justify-between gap-4"><dt className="text-zinc-500">Collect at</dt><dd className="text-right font-medium">{slice.pickupAddress ?? slice.shopName}</dd></div>
                            )}
                            {slice.order.buyerNote && <div className="pt-1 text-xs text-zinc-500">Note: {slice.order.buyerNote}</div>}
                        </dl>
                    </section>

                    <ShopOrderActions
                        publicShopId={publicShopId}
                        sliceId={publicOrderShopId}
                        actions={allowed}
                        warehouses={warehouses}
                    />
                </aside>
            </div>
        </>
    )
}

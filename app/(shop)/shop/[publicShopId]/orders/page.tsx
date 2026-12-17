// app/(shop)/shop/[publicShopId]/orders/page.tsx
// The shop's order inbox: every order slice waiting for an answer or being prepared.
import { Suspense } from "react"
import Link from "next/link"
import { connection } from "next/server"
import { requireShopPage } from "@/lib/shops/shop-auth"
import { shopPath } from "@/lib/shops/shop-paths"
import { shopCan } from "@/lib/access/page"
import { prisma } from "@/lib/prisma"
import { ORDER_SHOP_STATUS_LABEL, ORDER_SHOP_STATUS_TONE, isOrderShopStatus } from "@/lib/orders/order-status"
import type { StatusTone } from "@/lib/shops/shop-status"
import { timeAgo } from "@/lib/shared/time-ago"

type Params = Promise<{ publicShopId: string }>
type SearchParams = Promise<Record<string, string | string[] | undefined>>

const TONE_CLASS: Record<StatusTone, string> = {
    amber: "bg-amber-50 text-amber-700",
    green: "bg-emerald-50 text-emerald-700",
    zinc: "bg-zinc-100 text-zinc-600",
    red: "bg-red-50 text-red-600",
}

const FILTERS = ["", "REQUESTED", "ACCEPTED", "PREPARING", "READY", "COMPLETED"] as const

export default function ShopOrdersPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
    return (
        <div className="space-y-6">
            <Suspense fallback={<div className="h-16 animate-pulse rounded-xl bg-white" />}>
                <OrdersList params={params} searchParams={searchParams} />
            </Suspense>
        </div>
    )
}

async function OrdersList({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
    await connection()
    const { publicShopId } = await params
    const sp = await searchParams
    const shop = await requireShopPage(publicShopId)
    const perms = await shopCan(shop.id, ["order.request.view_all"] as const)
    if (!perms["order.request.view_all"]) {
        return <p className="text-sm text-zinc-500">You do not have access to orders.</p>
    }

    const status = typeof sp.status === "string" && isOrderShopStatus(sp.status) ? sp.status : ""
    const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : ""

    const slices = await prisma.orderShop.findMany({
        where: {
            shopId: shop.id,
            ...(status ? { status } : {}),
            ...(q
                ? {
                      OR: [
                          { order: { publicOrderId: { contains: q, mode: "insensitive" } } },
                          { order: { buyerName: { contains: q, mode: "insensitive" } } },
                          { order: { buyerPhone: { contains: q, mode: "insensitive" } } },
                      ],
                  }
                : {}),
        },
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
        take: 100,
        select: {
            id: true,
            publicOrderShopId: true,
            status: true,
            fulfilment: true,
            totalTtc: true,
            createdAt: true,
            expiresAt: true,
            order: { select: { publicOrderId: true, orderNumber: true, buyerName: true, buyerPhone: true, deliveryCity: true, deliveryGovernorate: true } },
            items: { select: { productName: true, quantity: true, unit: true }, take: 3 },
            _count: { select: { items: true } },
        },
    })

    const base = shopPath(publicShopId, "orders")
    const href = (patch: Record<string, string>) => {
        const p = new URLSearchParams()
        const merged = { status, q, ...patch }
        for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v)
        const qs = p.toString()
        return `${base}${qs ? `?${qs}` : ""}`
    }

    return (
        <>
            <div>
                <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Orders</h1>
                <p className="mt-1 text-sm text-zinc-500">Orders waiting for your answer first, then the ones in progress</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
                {FILTERS.map((f) => (
                    <Link
                        key={f}
                        href={href({ status: f })}
                        className={`rounded-full px-3 py-1.5 text-sm ${status === f ? "bg-zinc-900 text-white" : "bg-white text-zinc-600 ring-1 ring-zinc-200 hover:bg-zinc-50"}`}
                    >
                        {f === "" ? "All" : ORDER_SHOP_STATUS_LABEL[f as keyof typeof ORDER_SHOP_STATUS_LABEL]}
                    </Link>
                ))}
                <form method="GET" action={base} className="ml-auto flex gap-2">
                    {status && <input type="hidden" name="status" value={status} />}
                    <input
                        type="search"
                        name="q"
                        defaultValue={q}
                        placeholder="Order #, buyer, product…"
                        className="h-9 w-56 rounded-lg border border-zinc-300 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                    />
                    <button className="h-9 rounded-lg bg-zinc-900 px-3 text-sm font-medium text-white hover:bg-zinc-800">Search</button>
                </form>
            </div>

            {slices.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center">
                    <p className="text-sm text-zinc-500">No orders{status ? " in this state" : " yet"}.</p>
                </div>
            ) : (
                <ul className="space-y-3">
                    {slices.map((s) => {
                        const expired = s.status === "REQUESTED" && s.expiresAt && s.expiresAt < new Date()
                        return (
                            <li key={s.id}>
                                <Link
                                    href={shopPath(publicShopId, `orders/${s.publicOrderShopId}`)}
                                    className="block rounded-xl border border-zinc-200 bg-white px-5 py-4 transition hover:border-zinc-300"
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="text-sm font-semibold text-zinc-900">
                                                Order #{s.order.orderNumber}
                                                <span className="ml-2 font-normal text-zinc-400">{s.order.buyerName}</span>
                                            </p>
                                            <p className="mt-0.5 truncate text-xs text-zinc-500">
                                                {s.items.map((i) => `${i.productName} ×${i.quantity}`).join(", ")}
                                                {s._count.items > s.items.length ? ` +${s._count.items - s.items.length} more` : ""}
                                            </p>
                                            <p className="mt-0.5 text-xs text-zinc-500">
                                                {s.fulfilment === "DELIVERY"
                                                    ? `Delivery → ${[s.order.deliveryCity, s.order.deliveryGovernorate].filter(Boolean).join(", ")}`
                                                    : "Pickup"}
                                                {" · "}
                                                {timeAgo(s.createdAt)}
                                                {s.status === "REQUESTED" && s.expiresAt && !expired && ` · answer by ${s.expiresAt.toLocaleString()}`}
                                                {expired && " · expired"}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${TONE_CLASS[ORDER_SHOP_STATUS_TONE[s.status]]}`}>
                                                {ORDER_SHOP_STATUS_LABEL[s.status]}
                                            </span>
                                            <span className="text-sm font-medium text-zinc-900">{Number(s.totalTtc).toFixed(3)} TND</span>
                                        </div>
                                    </div>
                                </Link>
                            </li>
                        )
                    })}
                </ul>
            )}
        </>
    )
}

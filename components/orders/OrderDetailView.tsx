"use client"
// components/orders/OrderDetailView.tsx
// One order as the buyer sees it: each shop's slice with its own status, items, delivery/pickup
// details, timeline, and the actions the buyer may still take (cancel, report a problem).
import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
    ORDER_SHOP_STATUS_TONE,
    ORDER_STATUS_TONE,
    type OrderShopStatusValue,
    type OrderStatusValue,
} from "@/lib/orders/order-status"
import type { StatusTone } from "@/lib/shops/shop-status"
import { formatMoney } from "@/lib/money"
import { useConfirm } from "@/components/ui/ConfirmDialog"
import { useToast } from "@/components/ui/Toast"
import { useAccountLocale } from "@/lib/i18n/use-account-locale"

type Tax = { name: string; amount: number }
type Item = { name: string; sku: string | null; unit: string; quantity: number; unitPriceTtc: number; lineTotalTtc: number; taxes: Tax[] }
type HistoryRow = { from: string | null; to: string; actor: string; note: string | null; at: string }
type Slice = {
    id: string
    shopName: string
    shopPhone: string | null
    pickupAddress: string | null
    status: OrderShopStatusValue
    fulfilment: "PICKUP" | "DELIVERY"
    subtotalHt: number
    taxTotal: number
    deliveryFee: number
    totalTtc: number
    expiresAt: string | null
    items: Item[]
    history: HistoryRow[]
    actions: string[]
}
type Order = {
    id: string
    number: number
    status: OrderStatusValue
    buyerName: string
    buyerPhone: string
    buyerNote: string | null
    deliveryAddress: string | null
    deliveryCity: string | null
    deliveryGovernorate: string | null
    subtotalHt: number
    taxTotal: number
    deliveryFee: number
    totalTtc: number
    createdAt: string
    shops: Slice[]
}

const TONE_CLASS: Record<StatusTone, string> = {
    amber: "bg-[#F5EBD8] text-[#8A6A1F]",
    green: "bg-[#E3F0E4] text-[#2E6B3A]",
    zinc: "bg-[#EFEAE0] text-[#5B6D6B]",
    red: "bg-red-50 text-red-600",
}

const sliceLabel = (status: string, t: (k: string) => string) => t(`od.slice.${status}`)

const ACTOR_KEYS = ["BUYER", "SHOP", "PLATFORM", "SYSTEM"] as const
const actorLabel = (actor: string, t: (k: string) => string) =>
    (ACTOR_KEYS as readonly string[]).includes(actor) ? t(`od.actor.${actor}`) : actor

export default function OrderDetailView({ publicOrderId }: { publicOrderId: string }) {
    const router = useRouter()
    const confirm = useConfirm()
    const toast = useToast()
    const { lang, t } = useAccountLocale()
    const [order, setOrder] = useState<Order | null>(null)
    const [error, setError] = useState("")
    const [busy, setBusy] = useState(false)
    const [disputeFor, setDisputeFor] = useState<string | null>(null)
    const [disputeNote, setDisputeNote] = useState("")

    useEffect(() => {
        fetch(`/api/orders/${publicOrderId}`, { cache: "no-store" })
            .then(async (res) => {
                if (res.status === 401) {
                    router.push(`/login?next=/orders/${publicOrderId}`)
                    return
                }
                const json = await res.json()
                if (res.ok) setOrder(json.order)
                else setError(json.error || t("od.notFound"))
            })
            .catch(() => setError(t("od.loadError")))
    }, [publicOrderId, router, t])

    async function act(action: string, slice?: string, note?: string) {
        if (busy) return
        setBusy(true)
        setError("")
        try {
            const res = await fetch(`/api/orders/${publicOrderId}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action, ...(slice ? { slice } : {}), ...(note ? { note } : {}) }),
            })
            const json = await res.json().catch(() => ({}))
            if (!res.ok) {
                setError(json.error || t("od.updateError"))
            } else {
                if (json.order) setOrder(json.order)
                if (action === "cancel") toast.success(t("od.cancelled"))
                else toast.info(t("od.disputeSent"))
            }
        } catch {
            setError(t("od.updateError"))
        } finally {
            setBusy(false)
        }
    }

    async function cancelSlice(s: Slice) {
        const ok = await confirm({
            title: t("od.cancelTitle", { shop: s.shopName }),
            message: t("od.cancelMsg"),
            confirmLabel: t("od.cancelConfirm"),
            tone: "danger",
        })
        if (ok) void act("cancel", s.id)
    }

    if (error && !order) return <div className="rounded-[10px] border border-red-100 bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</div>
    if (!order) return <p className="text-sm text-[#8A9794]">{t("od.loading")}</p>

    const tnd = (n: number) => formatMoney(n, true)
    const dateTag = lang === "ar" ? "ar-TN" : lang === "fr" ? "fr-FR" : "en-GB"

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-[#0A2A30]">
                        Order #{order.number}
                    </h1>
                    <p className="mt-1 text-sm text-[#5B6D6B]">
                        {t("od.placed", { date: new Date(order.createdAt).toLocaleString(dateTag) })} · {t(order.shops.length === 1 ? "od.shopsOne" : "od.shopsMany", { count: String(order.shops.length) })}
                    </p>
                </div>
                <span className={`rounded-full px-3 py-1 text-sm font-medium ${TONE_CLASS[ORDER_STATUS_TONE[order.status]]}`}>
                    {t(`orders.status.${order.status}`)}
                </span>
            </div>

            {order.shops.map((s) => (
                <section key={s.id} className="rounded-[14px] border border-[#DAD4C6] bg-white">
                    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFEAE0] px-5 py-4">
                        <div>
                            <h2 className="text-base font-semibold text-[#0A2A30]">{s.shopName}</h2>
                            <p className="text-xs text-[#5B6D6B]">
                                {s.fulfilment === "PICKUP"
                                    ? `${t("od.pickup")}${s.pickupAddress ? ` — ${s.pickupAddress}` : ""}`
                                    : t("od.deliveryTo", { address: [s.pickupAddress, order.deliveryCity, order.deliveryGovernorate].filter(Boolean).join(", ") || t("od.yourAddress") })}
                                {s.shopPhone ? ` · ${s.shopPhone}` : ""}
                            </p>
                        </div>
                        <div className="flex items-center gap-3">
                            <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${TONE_CLASS[ORDER_SHOP_STATUS_TONE[s.status]]}`}>
                                {sliceLabel(s.status, t)}
                            </span>
                            <span className="text-sm font-medium text-[#0A2A30]">{tnd(s.totalTtc)}</span>
                        </div>
                    </header>

                    <div className="px-5 py-4">
                        <ul className="divide-y divide-[#EFEAE0] text-sm">
                            {s.items.map((i, idx) => (
                                <li key={idx} className="flex justify-between py-2">
                                    <span className="text-[#0A2A30]">
                                        {i.name} <span className="text-[#8A9794]">× {i.quantity}</span>
                                    </span>
                                    <span className="text-[#0A2A30]">{tnd(i.lineTotalTtc)}</span>
                                </li>
                            ))}
                        </ul>
                        <dl className="mt-3 space-y-1 border-t border-[#EFEAE0] pt-3 text-xs text-[#5B6D6B]">
                            <div className="flex justify-between"><dt>{t("od.goods")}</dt><dd>{tnd(s.subtotalHt + s.taxTotal)}</dd></div>
                            {s.fulfilment === "DELIVERY" && <div className="flex justify-between"><dt>{t("od.deliveryFee")}</dt><dd>{tnd(s.deliveryFee)}</dd></div>}
                        </dl>

                        {s.history.length > 0 && (
                            <ol className="mt-4 space-y-1.5 border-t border-[#EFEAE0] pt-4">
                                {s.history.map((h, i) => (
                                    <li key={i} className="flex items-baseline gap-2 text-xs text-[#5B6D6B]">
                                        <span className="w-16 shrink-0 font-medium text-[#5B6D6B]">{actorLabel(h.actor, t)}</span>
                                        <span>
                                            {h.from ? `${sliceLabel(h.from, t)} → ` : ""}
                                            {sliceLabel(h.to, t)}
                                            {h.note ? ` — ${h.note}` : ""}
                                        </span>
                                        <span className="ml-auto shrink-0">{new Date(h.at).toLocaleString(dateTag)}</span>
                                    </li>
                                ))}
                            </ol>
                        )}

                        {s.actions.length > 0 && (
                            <div className="mt-4 space-y-3 border-t border-[#EFEAE0] pt-4">
                                <div className="flex flex-wrap gap-2">
                                    {s.actions.includes("cancel") && (
                                        <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => void cancelSlice(s)}
                                            className="rounded-[10px] border border-red-200 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
                                        >
                                            {t("od.cancelBtn")}
                                        </button>
                                    )}
                                    {s.actions.includes("dispute") && disputeFor !== s.id && (
                                        <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => setDisputeFor(s.id)}
                                            className="rounded-[10px] border border-amber-200 px-3 py-1.5 text-sm text-amber-700 hover:bg-amber-50 disabled:opacity-50"
                                        >
                                            {t("od.dispute")}
                                        </button>
                                    )}
                                </div>
                                {disputeFor === s.id && (
                                    <div className="flex flex-wrap items-center gap-2">
                                        <input
                                            type="text"
                                            value={disputeNote}
                                            onChange={(e) => setDisputeNote(e.target.value)}
                                            placeholder={t("od.disputePlaceholder")}
                                            className="h-9 min-w-0 flex-1 rounded-[10px] border border-[#D3CCBB] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#0E4F57]/20"
                                        />
                                        <button
                                            type="button"
                                            disabled={busy || !disputeNote.trim()}
                                            onClick={() => {
                                                void act("dispute", s.id, disputeNote.trim())
                                                setDisputeFor(null)
                                                setDisputeNote("")
                                            }}
                                            className="h-9 rounded-[10px] bg-[#E9A23B] px-3 text-sm font-semibold text-[#0A2A30] hover:bg-[#D49233] disabled:opacity-50"
                                        >
                                            {t("od.send")}
                                        </button>
                                        <button type="button" onClick={() => setDisputeFor(null)} className="text-sm text-[#5B6D6B] hover:text-[#0A2A30]">
                                            {t("od.back")}
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </section>
            ))}

            <section className="rounded-[14px] border border-[#DAD4C6] bg-white p-6">
                <h2 className="text-base font-semibold text-[#0A2A30]">{t("od.summary")}</h2>
                <dl className="mt-3 space-y-2 text-sm">
                    <div className="flex justify-between"><dt className="text-[#5B6D6B]">{t("od.goodsTax")}</dt><dd>{tnd(order.subtotalHt + order.taxTotal)}</dd></div>
                    {order.deliveryFee > 0 && <div className="flex justify-between"><dt className="text-[#5B6D6B]">{t("od.deliveryFees")}</dt><dd>{tnd(order.deliveryFee)}</dd></div>}
                    <div className="flex justify-between border-t border-[#EFEAE0] pt-2 font-semibold"><dt>{t("od.total")}</dt><dd>{tnd(order.totalTtc)}</dd></div>
                </dl>
                {order.buyerNote && <p className="mt-3 text-sm text-[#5B6D6B]">{t("od.yourNote", { note: order.buyerNote })}</p>}
            </section>

            {error && <div className="rounded-[10px] bg-red-50 border border-red-100 px-3.5 py-2.5 text-sm text-red-600">{error}</div>}

            <Link href="/orders" className="text-sm text-[#5B6D6B] underline hover:text-[#0A2A30]">{t("od.allOrders")}</Link>
        </div>
    )
}

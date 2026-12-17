"use client"
// components/orders/OrderDetailView.tsx
// One order as the buyer sees it: each shop's slice with its own status, items, delivery/pickup
// details, timeline, and the actions the buyer may still take (cancel, report a problem).
import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
    ORDER_SHOP_STATUS_LABEL,
    ORDER_SHOP_STATUS_TONE,
    ORDER_STATUS_LABEL,
    ORDER_STATUS_TONE,
} from "@/lib/orders/order-status"
import type { StatusTone } from "@/lib/shops/shop-status"
import { useConfirm } from "@/components/ui/ConfirmDialog"
import { useToast } from "@/components/ui/Toast"

type Tax = { name: string; amount: number }
type Item = { name: string; sku: string | null; unit: string; quantity: number; unitPriceTtc: number; lineTotalTtc: number; taxes: Tax[] }
type HistoryRow = { from: string | null; to: string; actor: string; note: string | null; at: string }
type Slice = {
    id: string
    shopName: string
    shopPhone: string | null
    pickupAddress: string | null
    status: keyof typeof ORDER_SHOP_STATUS_LABEL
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
    status: keyof typeof ORDER_STATUS_LABEL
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
    amber: "bg-amber-50 text-amber-700",
    green: "bg-emerald-50 text-emerald-700",
    zinc: "bg-zinc-100 text-zinc-600",
    red: "bg-red-50 text-red-600",
}

const ACTOR_LABEL: Record<string, string> = { BUYER: "You", SHOP: "Shop", PLATFORM: "Bayna", SYSTEM: "System" }

export default function OrderDetailView({ publicOrderId }: { publicOrderId: string }) {
    const router = useRouter()
    const confirm = useConfirm()
    const toast = useToast()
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
                else setError(json.error || "Order not found")
            })
            .catch(() => setError("Could not load the order"))
    }, [publicOrderId, router])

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
                setError(json.error || "Could not update the order")
            } else {
                if (json.order) setOrder(json.order)
                if (action === "cancel") toast.success("Order cancelled")
                else toast.info("Problem reported — Bayna will look into it")
            }
        } catch {
            setError("Could not update the order")
        } finally {
            setBusy(false)
        }
    }

    async function cancelSlice(s: Slice) {
        const ok = await confirm({
            title: `Cancel ${s.shopName}'s part?`,
            message: "The shop is told and the stock it reserved is released.",
            confirmLabel: "Cancel this part",
            tone: "danger",
        })
        if (ok) void act("cancel", s.id)
    }

    if (error && !order) return <div className="rounded-lg bg-red-50 border border-red-100 px-3.5 py-2.5 text-sm text-red-600">{error}</div>
    if (!order) return <p className="text-sm text-zinc-500">Loading...</p>

    const tnd = (n: number) => `${n.toFixed(3)} TND`

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
                        Order #{order.number}
                    </h1>
                    <p className="mt-1 text-sm text-zinc-500">
                        Placed {new Date(order.createdAt).toLocaleString()} · {order.shops.length} shop{order.shops.length === 1 ? "" : "s"}
                    </p>
                </div>
                <span className={`rounded-full px-3 py-1 text-sm font-medium ${TONE_CLASS[ORDER_STATUS_TONE[order.status]]}`}>
                    {ORDER_STATUS_LABEL[order.status]}
                </span>
            </div>

            {order.shops.map((s) => (
                <section key={s.id} className="rounded-xl border border-zinc-200 bg-white">
                    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-5 py-4">
                        <div>
                            <h2 className="text-base font-semibold text-zinc-900">{s.shopName}</h2>
                            <p className="text-xs text-zinc-500">
                                {s.fulfilment === "PICKUP" ? `Pickup${s.pickupAddress ? ` — ${s.pickupAddress}` : ""}` : `Delivery to ${[s.pickupAddress, order.deliveryCity, order.deliveryGovernorate].filter(Boolean).join(", ") || "your address"}`}
                                {s.shopPhone ? ` · ${s.shopPhone}` : ""}
                            </p>
                        </div>
                        <div className="flex items-center gap-3">
                            <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${TONE_CLASS[ORDER_SHOP_STATUS_TONE[s.status]]}`}>
                                {ORDER_SHOP_STATUS_LABEL[s.status]}
                            </span>
                            <span className="text-sm font-medium text-zinc-900">{tnd(s.totalTtc)}</span>
                        </div>
                    </header>

                    <div className="px-5 py-4">
                        <ul className="divide-y divide-zinc-100 text-sm">
                            {s.items.map((i, idx) => (
                                <li key={idx} className="flex justify-between py-2">
                                    <span className="text-zinc-700">
                                        {i.name} <span className="text-zinc-400">× {i.quantity}</span>
                                    </span>
                                    <span className="text-zinc-900">{tnd(i.lineTotalTtc)}</span>
                                </li>
                            ))}
                        </ul>
                        <dl className="mt-3 space-y-1 border-t border-zinc-100 pt-3 text-xs text-zinc-500">
                            <div className="flex justify-between"><dt>Goods</dt><dd>{tnd(s.subtotalHt + s.taxTotal)}</dd></div>
                            {s.fulfilment === "DELIVERY" && <div className="flex justify-between"><dt>Delivery fee</dt><dd>{tnd(s.deliveryFee)}</dd></div>}
                        </dl>

                        {s.history.length > 0 && (
                            <ol className="mt-4 space-y-1.5 border-t border-zinc-100 pt-4">
                                {s.history.map((h, i) => (
                                    <li key={i} className="flex items-baseline gap-2 text-xs text-zinc-500">
                                        <span className="w-16 shrink-0 font-medium text-zinc-600">{ACTOR_LABEL[h.actor] ?? h.actor}</span>
                                        <span>
                                            {h.from ? `${ORDER_SHOP_STATUS_LABEL[h.from as keyof typeof ORDER_SHOP_STATUS_LABEL]} → ` : ""}
                                            {ORDER_SHOP_STATUS_LABEL[h.to as keyof typeof ORDER_SHOP_STATUS_LABEL]}
                                            {h.note ? ` — ${h.note}` : ""}
                                        </span>
                                        <span className="ml-auto shrink-0">{new Date(h.at).toLocaleString()}</span>
                                    </li>
                                ))}
                            </ol>
                        )}

                        {s.actions.length > 0 && (
                            <div className="mt-4 space-y-3 border-t border-zinc-100 pt-4">
                                <div className="flex flex-wrap gap-2">
                                    {s.actions.includes("cancel") && (
                                        <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => void cancelSlice(s)}
                                            className="rounded-lg border border-red-200 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
                                        >
                                            Cancel this part
                                        </button>
                                    )}
                                    {s.actions.includes("dispute") && disputeFor !== s.id && (
                                        <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => setDisputeFor(s.id)}
                                            className="rounded-lg border border-amber-200 px-3 py-1.5 text-sm text-amber-700 hover:bg-amber-50 disabled:opacity-50"
                                        >
                                            Report a problem
                                        </button>
                                    )}
                                </div>
                                {disputeFor === s.id && (
                                    <div className="flex flex-wrap items-center gap-2">
                                        <input
                                            type="text"
                                            value={disputeNote}
                                            onChange={(e) => setDisputeNote(e.target.value)}
                                            placeholder="What went wrong?"
                                            className="h-9 min-w-0 flex-1 rounded-lg border border-zinc-300 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                                        />
                                        <button
                                            type="button"
                                            disabled={busy || !disputeNote.trim()}
                                            onClick={() => {
                                                void act("dispute", s.id, disputeNote.trim())
                                                setDisputeFor(null)
                                                setDisputeNote("")
                                            }}
                                            className="h-9 rounded-lg bg-amber-600 px-3 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-50"
                                        >
                                            Send
                                        </button>
                                        <button type="button" onClick={() => setDisputeFor(null)} className="text-sm text-zinc-500 hover:text-zinc-800">
                                            Back
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </section>
            ))}

            <section className="rounded-xl border border-zinc-200 bg-white p-6">
                <h2 className="text-base font-semibold text-zinc-900">Summary</h2>
                <dl className="mt-3 space-y-2 text-sm">
                    <div className="flex justify-between"><dt className="text-zinc-500">Goods + tax</dt><dd>{tnd(order.subtotalHt + order.taxTotal)}</dd></div>
                    {order.deliveryFee > 0 && <div className="flex justify-between"><dt className="text-zinc-500">Delivery fees</dt><dd>{tnd(order.deliveryFee)}</dd></div>}
                    <div className="flex justify-between border-t border-zinc-100 pt-2 font-semibold"><dt>Total</dt><dd>{tnd(order.totalTtc)}</dd></div>
                </dl>
                {order.buyerNote && <p className="mt-3 text-sm text-zinc-500">Your note: {order.buyerNote}</p>}
            </section>

            {error && <div className="rounded-lg bg-red-50 border border-red-100 px-3.5 py-2.5 text-sm text-red-600">{error}</div>}

            <Link href="/orders" className="text-sm text-zinc-600 underline hover:text-zinc-900">← All orders</Link>
        </div>
    )
}

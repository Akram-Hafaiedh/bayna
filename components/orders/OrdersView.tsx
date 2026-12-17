"use client"
// components/orders/OrdersView.tsx
// The buyer's order list.
import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ORDER_STATUS_LABEL, ORDER_STATUS_TONE } from "@/lib/orders/order-status"

type OrderRow = {
    id: string
    number: number
    status: keyof typeof ORDER_STATUS_LABEL
    totalTtc: number
    createdAt: string
    shops: { name: string; status: string }[]
}

const TONE_CLASS: Record<string, string> = {
    amber: "bg-amber-50 text-amber-700",
    green: "bg-emerald-50 text-emerald-700",
    zinc: "bg-zinc-100 text-zinc-600",
    red: "bg-red-50 text-red-600",
}

export default function OrdersView() {
    const router = useRouter()
    const [orders, setOrders] = useState<OrderRow[] | null>(null)
    const [error, setError] = useState("")

    useEffect(() => {
        fetch("/api/orders", { cache: "no-store" })
            .then(async (res) => {
                if (res.status === 401) {
                    router.push("/login?next=/orders")
                    return
                }
                const json = await res.json()
                if (res.ok) setOrders(json.orders)
                else setError(json.error || "Could not load orders")
            })
            .catch(() => setError("Could not load orders"))
    }, [router])

    if (error) return <div className="rounded-lg bg-red-50 border border-red-100 px-3.5 py-2.5 text-sm text-red-600">{error}</div>
    if (!orders) return <p className="text-sm text-zinc-500">Loading...</p>
    if (orders.length === 0)
        return (
            <div className="rounded-xl border border-zinc-200 bg-white p-10 text-center">
                <p className="text-sm text-zinc-500">No orders yet.</p>
                <Link href="/search" className="mt-4 inline-block rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800">
                    Find products
                </Link>
            </div>
        )

    return (
        <ul className="space-y-3">
            {orders.map((o) => (
                <li key={o.id}>
                    <Link
                        href={`/orders/${o.id}`}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-5 py-4 transition hover:border-zinc-300"
                    >
                        <div className="min-w-0">
                            <p className="text-sm font-semibold text-zinc-900">
                                Order #{o.number} <span className="font-normal text-zinc-400">· {new Date(o.createdAt).toLocaleDateString()}</span>
                            </p>
                            <p className="mt-0.5 truncate text-xs text-zinc-500">
                                {o.shops.map((s) => s.name).join(", ")}
                            </p>
                        </div>
                        <div className="flex items-center gap-3">
                            <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${TONE_CLASS[ORDER_STATUS_TONE[o.status]] ?? "bg-zinc-100 text-zinc-600"}`}>
                                {ORDER_STATUS_LABEL[o.status]}
                            </span>
                            <span className="text-sm font-medium text-zinc-900">{o.totalTtc.toFixed(3)} TND</span>
                        </div>
                    </Link>
                </li>
            ))}
        </ul>
    )
}

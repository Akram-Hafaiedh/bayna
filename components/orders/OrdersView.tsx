"use client"
// components/orders/OrdersView.tsx
// The buyer's order list.
import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ORDER_STATUS_TONE, type OrderStatusValue } from "@/lib/orders/order-status"
import { formatMoney } from "@/lib/money"
import { useAccountLocale } from "@/lib/i18n/use-account-locale"

type OrderRow = {
    id: string
    number: number
    status: OrderStatusValue
    totalTtc: number
    createdAt: string
    shops: { name: string; status: string }[]
}

const TONE_CLASS: Record<string, string> = {
    amber: "bg-[#F5EBD8] text-[#8A6A1F]",
    green: "bg-[#E3F0E4] text-[#2E6B3A]",
    zinc: "bg-[#EFEAE0] text-[#5B6D6B]",
    red: "bg-red-50 text-red-600",
}

export default function OrdersView() {
    const router = useRouter()
    const { lang, t } = useAccountLocale()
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
                else setError(json.error || t("orders.loadError"))
            })
            .catch(() => setError(t("orders.loadError")))
    }, [router, t])

    if (error) return <div className="rounded-[10px] border border-red-100 bg-red-50 px-3.5 py-2.5 text-sm text-red-600">{error}</div>
    if (!orders) return <p className="text-sm text-[#8A9794]">{t("orders.loading")}</p>
    if (orders.length === 0)
        return (
            <div className="rounded-[14px] border border-[#DAD4C6] bg-white p-10 text-center">
                <p className="text-sm text-[#5B6D6B]">{t("orders.empty")}</p>
                <Link href="/search" className="mt-4 inline-block h-11 rounded-[10px] bg-[#0E4F57] px-5 text-sm font-semibold text-white hover:bg-[#0A3A41]">
                    {t("orders.findProducts")}
                </Link>
            </div>
        )

    return (
        <ul className="space-y-3">
            {orders.map((o) => (
                <li key={o.id}>
                    <Link
                        href={`/orders/${o.id}`}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[#DAD4C6] bg-white px-5 py-4 transition hover:border-[#0E4F57]/40 hover:bg-[#FBFAF6]"
                    >
                        <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#0A2A30]">
                                Order #{o.number} <span className="font-normal text-[#8A9794]">· {new Date(o.createdAt).toLocaleDateString(lang === "ar" ? "ar-TN" : lang === "fr" ? "fr-FR" : "en-GB")}</span>
                            </p>
                            <p className="mt-0.5 truncate text-xs text-[#5B6D6B]">
                                {o.shops.map((s) => s.name).join(", ")}
                            </p>
                        </div>
                        <div className="flex items-center gap-3">
                            <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${TONE_CLASS[ORDER_STATUS_TONE[o.status]] ?? "bg-[#EFEAE0] text-[#5B6D6B]"}`}>
                                {ORDER_STATUS_TONE[o.status] ? t(`orders.status.${o.status}`) : o.status}
                            </span>
                            <span className="font-account-mono text-sm font-medium text-[#0A2A30]">{formatMoney(o.totalTtc, true)}</span>
                        </div>
                    </Link>
                </li>
            ))}
        </ul>
    )
}

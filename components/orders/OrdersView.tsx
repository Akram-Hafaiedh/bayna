"use client"
// components/orders/OrdersView.tsx
// The buyer's order list, following Account-Orders: tabs by status, one row per order.
import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ORDER_STATUS_TONE, type OrderStatusValue } from "@/lib/orders/order-status"
import { formatAmount } from "@/lib/money"
import { useAccountLocale } from "@/lib/i18n/use-account-locale"
import BuyerStatusPill from "./BuyerStatusPill"

type OrderRow = {
    id: string
    number: number
    status: OrderStatusValue
    subtotalHt: number
    totalTtc: number
    items: number
    createdAt: string
    shops: { name: string }[]
}

const TABS: { key: string; statuses: OrderStatusValue[] | null }[] = [
    { key: "all", statuses: null },
    { key: "waiting", statuses: ["OPEN"] },
    { key: "confirmed", statuses: ["CONFIRMED", "DISPUTED"] },
    { key: "completed", statuses: ["COMPLETED"] },
    { key: "closed", statuses: ["CANCELLED", "EXPIRED"] },
]
const button = "inline-flex h-11 items-center rounded-full bg-ink px-5 text-[14.5px] font-bold text-white hover:bg-teal"
const COLUMNS = "xl:grid xl:grid-cols-[80px_minmax(0,1fr)_90px_170px_170px_90px] xl:items-center xl:gap-4"

export default function OrdersView() {
    const router = useRouter()
    const { lang, t } = useAccountLocale()
    const [orders, setOrders] = useState<OrderRow[] | null>(null)
    const [error, setError] = useState("")
    const [tab, setTab] = useState(TABS[0])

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

    if (error) return <p role="alert" className="rounded-[14px] border border-line bg-white px-5 py-4 text-[15px] font-semibold text-danger">{error}</p>
    if (!orders) return <div role="status" aria-label={t("orders.loading")} className="h-72 animate-pulse rounded-[14px] bg-badge-mute-bg" />
    if (orders.length === 0)
        return (
            <div className="rounded-[14px] border border-line bg-white px-6 py-14 text-center">
                <p className="mb-5 text-[15px] text-muted">{t("orders.empty")}</p>
                <Link href="/search" className={button}>{t("orders.findProducts")}</Link>
            </div>
        )

    const inTab = (o: OrderRow, x: (typeof TABS)[number]) => x.statuses === null || x.statuses.includes(o.status)
    const shown = orders.filter((o) => inTab(o, tab))
    const date = new Intl.DateTimeFormat(lang === "ar" ? "ar-TN" : lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "short" })

    return (
        <section className="overflow-hidden rounded-[14px] border border-line bg-white">
            <div className="flex gap-1 overflow-x-auto [scrollbar-width:none] border-b border-row-line px-3">
                {TABS.map((x) => (
                    <button
                        key={x.key}
                        type="button"
                        aria-pressed={x === tab}
                        onClick={() => setTab(x)}
                        className={`shrink-0 whitespace-nowrap border-b-2 px-4 py-3 text-[14.5px] ${x === tab ? "border-teal font-semibold text-ink" : "border-transparent font-medium text-muted hover:text-ink"}`}
                    >
                        {t(`orders.tab.${x.key}`)} <span className="font-account-mono text-[12.5px] text-muted">{orders.filter((o) => inTab(o, x)).length}</span>
                    </button>
                ))}
            </div>
            <div aria-hidden="true" className={`hidden px-5 py-3 text-[12.5px] font-semibold text-muted ${COLUMNS}`}>
                <span>{t("orders.col.order")}</span>
                <span>{t("orders.col.shop")}</span>
                <span>{t("orders.col.items")}</span>
                <span className="text-end">{t("orders.col.total")}</span>
                <span>{t("orders.col.status")}</span>
                <span className="text-end">{t("orders.col.sent")}</span>
            </div>
            <ul>
                {shown.map((o) => (
                    <li key={o.id} className="border-t border-row-line first:border-t-0 xl:first:border-t">
                        <Link href={`/orders/${o.id}`} className={`flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 text-[14.5px] hover:bg-card ${COLUMNS}`}>
                            <span className="font-account-mono font-semibold" dir="ltr">#{o.number}</span>
                            <span className="min-w-0 basis-full truncate font-semibold max-xl:order-1">{o.shops.map((s) => s.name).join(", ")}</span>
                            <span className="text-muted max-xl:order-2">{t(o.items === 1 ? "orders.itemsOne" : "orders.itemsMany", { n: String(o.items) })}</span>
                            <span dir="ltr" className="font-account-mono text-end max-xl:order-4 max-xl:ms-auto">
                                <span className="font-semibold">{formatAmount(o.totalTtc)} DT</span> <span className="text-xs text-muted">TTC</span>
                                <span className="block text-[12.5px] text-muted">{formatAmount(o.subtotalHt)} HT</span>
                            </span>
                            <span><BuyerStatusPill tone={ORDER_STATUS_TONE[o.status]}>{t(`orders.status.${o.status}`)}</BuyerStatusPill></span>
                            <time dateTime={o.createdAt} className="text-end text-[13px] text-muted max-xl:ms-auto">{date.format(new Date(o.createdAt))}</time>
                        </Link>
                    </li>
                ))}
            </ul>
            {shown.length === 0 && <p className="px-5 py-12 text-center text-[15px] text-muted">{t("orders.noneInTab")}</p>}
        </section>
    )
}

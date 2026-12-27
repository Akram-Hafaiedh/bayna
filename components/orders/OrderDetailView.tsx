"use client"
// components/orders/OrderDetailView.tsx
// One order as the buyer sees it, following Account-Order. Each shop answers its own part, so each part has its
// own items, progress, address and actions (cancel, report a problem).
import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { countedParts, ORDER_SHOP_STATUS_TONE, ORDER_STATUS_TONE, stepsAhead, type OrderShopStatusValue, type OrderStatusValue } from "@/lib/orders/order-status"
import { storePath } from "@/lib/catalogue/store-query"
import { formatAmount } from "@/lib/money"
import { packText, unitLabel } from "@/lib/catalogue/units"
import { formatQty } from "@/lib/shared/quantity"
import { useUnits } from "@/components/units/UnitsProvider"
import { useConfirm } from "@/components/ui/ConfirmDialog"
import { useToast } from "@/components/ui/Toast"
import { useAccountLocale } from "@/lib/i18n/use-account-locale"
import BuyerStatusPill from "./BuyerStatusPill"

type Item = { name: string; unit: string; pack: { name: string; size: number } | null; quantity: number; unitPriceHt: number; lineSubtotalHt: number; taxes: { name: string; amount: number }[] }
type HistoryRow = { from: string | null; to: OrderShopStatusValue; actor: string; note: string | null; at: string }
type Slice = {
    id: string
    shopName: string
    shopPublicId: string | null
    shopPhone: string | null
    pickupAddress: string | null
    status: OrderShopStatusValue
    fulfilment: "PICKUP" | "DELIVERY"
    subtotalHt: number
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
    totalTtc: number
    createdAt: string
    shops: Slice[]
}

const card = "rounded-[14px] border border-line bg-white px-5 py-5 sm:px-6"
const h2 = "text-[17px] font-semibold"
const small = "inline-flex min-h-11 items-center justify-center rounded-full border-[1.5px] px-5 text-[14.5px] font-bold disabled:opacity-50"

/** "TVA 19%" of every line added up, in the order the taxes were applied */
function taxTotals(items: Item[]): [string, number][] {
    const sums = new Map<string, number>()
    for (const i of items) for (const t of i.taxes) sums.set(t.name, (sums.get(t.name) ?? 0) + t.amount)
    return [...sums]
}

export default function OrderDetailView({ publicOrderId }: { publicOrderId: string }) {
    const router = useRouter()
    const justSent = useSearchParams().get("sent") === "1"
    const { lang, t } = useAccountLocale()
    const [order, setOrder] = useState<Order | null>(null)
    const [error, setError] = useState("")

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

    const back = <Link href="/orders" className="text-[14px] font-semibold text-teal hover:underline">{t("od.allOrders")}</Link>
    if (error) return <div className="space-y-4">{back}<p role="alert" className={`${card} text-[15px] font-semibold text-danger`}>{error}</p></div>
    if (!order) return <div role="status" aria-label={t("od.loading")} className="h-96 animate-pulse rounded-[14px] bg-badge-mute-bg" />

    const counted = countedParts(order.shops, (s) => s.status)
    const dateTag = lang === "ar" ? "ar-TN" : lang === "fr" ? "fr-FR" : "en-GB"
    const when = (d: string) => new Intl.DateTimeFormat(dateTag, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(d))

    return (
        <div className="space-y-6">
            <div>
                {back}
                <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">
                    <h1 className="font-account-title text-[34px] font-extrabold leading-[1.05] tracking-[-0.03em]">{t("od.title", { n: String(order.number) })}</h1>
                    <BuyerStatusPill tone={ORDER_STATUS_TONE[order.status]}>{t(`orders.status.${order.status}`)}</BuyerStatusPill>
                </div>
                <p className="mt-2 text-[15px] text-muted">{t("od.placed", { date: when(order.createdAt) })}</p>
            </div>

            {justSent && order.status === "OPEN" && (
                <div role="status" className="rounded-[14px] bg-teal px-6 py-5 text-white">
                    <p className="font-account-title text-xl font-bold">{t("od.sentTitle")}</p>
                    <p className="mt-1 text-[15px] text-[#CFE4E3]">{t("od.sentText")}</p>
                </div>
            )}

            {order.shops.map((s) => <ShopPart key={s.id} slice={s} order={order} when={when} onChange={setOrder} />)}

            {(order.shops.length > 1 || order.buyerNote) && (
                <section className={`${card} flex flex-wrap items-start justify-between gap-x-10 gap-y-4`}>
                    <div className="min-w-0">
                        {order.buyerNote && (
                            <>
                                <h2 className={h2}>{t("od.note")}</h2>
                                <p className="mt-1.5 max-w-[60ch] whitespace-pre-line text-[14.5px] leading-relaxed text-muted">{order.buyerNote}</p>
                            </>
                        )}
                    </div>
                    {order.shops.length > 1 && (
                        <p className="ms-auto text-end">
                            <span className="block text-[14.5px] text-muted">{t(counted.length === 1 ? "od.totalLeft" : "od.totalAll", { n: String(counted.length) })}</span>
                            <span dir="ltr" className="font-account-mono text-xl font-semibold">{formatAmount(counted.reduce((sum, s) => sum + s.totalTtc, 0))} DT</span>
                        </p>
                    )}
                </section>
            )}
        </div>
    )
}

function ShopPart({ slice: s, order, when, onChange }: { slice: Slice; order: Order; when: (d: string) => string; onChange: (o: Order) => void }) {
    const confirm = useConfirm()
    const toast = useToast()
    const { lang, t } = useAccountLocale()
    const units = useUnits()
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState("")
    const [reporting, setReporting] = useState(false)
    const [note, setNote] = useState("")
    const amount = "font-account-mono whitespace-nowrap py-3.5 ps-4 text-end"

    async function act(action: "cancel" | "dispute", why?: string) {
        if (busy) return
        setBusy(true)
        setError("")
        try {
            const res = await fetch(`/api/orders/${order.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action, slice: s.id, ...(why ? { note: why } : {}) }),
            })
            const json = await res.json().catch(() => ({}))
            if (!res.ok || !json.order) {
                setError(json.error || t("od.updateError"))
                return
            }
            const now = (json.order as Order).shops.find((x) => x.id === s.id)?.status
            onChange(json.order)
            // The shop may have moved the order on in the meantime; then nothing was changed
            if (now !== (action === "cancel" ? "CANCELLED" : "DISPUTED")) setError(t("od.tooLate"))
            else {
                setReporting(false)
                toast.success(t(action === "cancel" ? "od.cancelled" : "od.disputeSent"))
            }
        } catch {
            setError(t("od.updateError"))
        } finally {
            setBusy(false)
        }
    }

    async function cancel() {
        const ok = await confirm({ title: t("od.cancelTitle", { shop: s.shopName }), message: t("od.cancelMsg"), confirmLabel: t("od.cancelConfirm"), tone: "danger" })
        if (ok) void act("cancel")
    }

    return (
        <div className="flex flex-col items-stretch gap-6 xl:flex-row xl:items-start">
            <section className={`${card} min-w-0 xl:flex-[2]`}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <h2 className="font-account-title text-xl font-bold">
                        {s.shopPublicId ? <Link href={storePath(s.shopPublicId)} className="hover:underline"><bdi>{s.shopName}</bdi></Link> : <bdi>{s.shopName}</bdi>}
                    </h2>
                    <BuyerStatusPill tone={ORDER_SHOP_STATUS_TONE[s.status]}>{t(`od.slice.${s.status}`)}</BuyerStatusPill>
                </div>
                <div className="mt-2 overflow-x-auto">
                    <table className="w-full border-collapse text-[14.5px]">
                        <thead>
                            <tr className="text-[12.5px] text-muted">
                                <th className="py-2.5 text-start font-semibold">{t("od.col.item")}</th>
                                <th className="ps-4 text-end font-semibold">{t("od.col.qty")}</th>
                                <th className="hidden ps-4 text-end font-semibold sm:table-cell">{t("od.col.unit")}</th>
                                <th className="ps-4 text-end font-semibold">{t("od.col.total")}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {s.items.map((i, n) => (
                                <tr key={n} className="border-t border-row-line">
                                    <td className="py-3.5 font-semibold">
                                        {i.name}
                                        <span className="block text-[13px] font-normal text-muted">{i.pack ? packText(units, i.pack, i.unit, lang) : unitLabel(units, i.unit, lang)}</span>
                                    </td>
                                    <td className={amount}>{formatQty(i.quantity)}</td>
                                    <td className={`${amount} hidden sm:table-cell`}>{formatAmount(i.unitPriceHt)}</td>
                                    <td className={`${amount} font-semibold`}>{formatAmount(i.lineSubtotalHt)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <dl className="ms-auto mt-1.5 max-w-[360px] border-t-2 border-ink pt-3 text-[15px]">
                    <Row label={t("od.totalHt")} value={s.subtotalHt} />
                    {taxTotals(s.items).map(([name, sum]) => <Row key={name} label={name} value={sum} />)}
                    {s.fulfilment === "DELIVERY" && <Row label={t("od.deliveryFee")} value={s.deliveryFee} free={t("od.free")} />}
                    <div className="flex items-baseline justify-between gap-6 pt-2 text-[19px] font-bold">
                        <dt>{t("od.totalTtc")}</dt>
                        <dd dir="ltr" className="font-account-mono whitespace-nowrap font-semibold">{formatAmount(s.totalTtc)} DT</dd>
                    </div>
                </dl>
            </section>

            <aside className="flex min-w-0 flex-col gap-5 xl:flex-1">
                <section className={card}>
                    <h3 className={h2}>{t("od.where")}</h3>
                    <ol className="mt-4">
                        {s.history.map((h, i) => (
                            <Step key={i} done last={i === s.history.length - 1 && stepsAhead(s.status).length === 0} title={t(`od.step.${h.to}`, { shop: s.shopName })}>
                                <span dir="auto">{when(h.at)}</span>
                                {h.note && <span className="mt-0.5 block text-ink">{h.note}</span>}
                            </Step>
                        ))}
                        {stepsAhead(s.status).map((next, i, all) => (
                            <Step key={next} last={i === all.length - 1} title={t(next === "READY" && s.fulfilment === "DELIVERY" ? "od.ahead.OUT" : `od.ahead.${next}`)}>
                                {next === "ACCEPTED" && s.expiresAt && t("od.answerBy", { date: when(s.expiresAt) })}
                            </Step>
                        ))}
                    </ol>
                </section>

                <section className={card}>
                    <h3 className={h2}>{t(s.fulfilment === "DELIVERY" ? "od.delivery" : "od.pickup")}</h3>
                    <p className="mt-2 text-[14.5px] leading-relaxed">
                        {s.fulfilment === "DELIVERY"
                            ? <bdi>{[order.deliveryAddress, order.deliveryCity, order.deliveryGovernorate].filter((x, i, all) => x && all.indexOf(x) === i).join(", ")}</bdi>
                            : <bdi>{s.pickupAddress ?? s.shopName}</bdi>}
                        {s.fulfilment === "DELIVERY" && <span className="block text-muted"><bdi>{order.buyerName}</bdi>, <bdi className="font-account-mono">{order.buyerPhone}</bdi></span>}
                    </p>
                    <p className="mt-3 border-t border-row-line pt-3 text-[14px] leading-relaxed text-muted">{t(s.fulfilment === "DELIVERY" ? "od.payDelivery" : "od.payPickup")}</p>
                </section>

                {(s.shopPhone || s.actions.length > 0) && (
                    <div className="flex flex-wrap gap-2.5">
                        {s.shopPhone && <a href={`tel:${s.shopPhone.replace(/[^\d+]/g, "")}`} className={`${small} border-ink hover:bg-white`}>{t("od.call")}</a>}
                        {s.actions.includes("dispute") && !reporting && (
                            <button type="button" disabled={busy} onClick={() => setReporting(true)} className={`${small} border-[#B9B4A4] hover:border-ink`}>{t("od.dispute")}</button>
                        )}
                        {s.actions.includes("cancel") && (
                            <button type="button" disabled={busy} onClick={() => void cancel()} className={`${small} border-transparent text-danger hover:border-danger`}>{t("od.cancelBtn")}</button>
                        )}
                    </div>
                )}
                {reporting && (
                    <form
                        onSubmit={(e) => {
                            e.preventDefault()
                            if (note.trim()) void act("dispute", note.trim())
                        }}
                        className={card}
                    >
                        <label className="text-[14.5px] font-bold">
                            {t("od.disputePlaceholder")}
                            <textarea rows={3} maxLength={300} required autoFocus value={note} onChange={(e) => setNote(e.target.value)} className="mt-1.5 w-full rounded-xl border-[1.5px] border-input-line bg-white px-3.5 py-2.5 text-[15px] font-medium focus:outline-none focus:ring-2 focus:ring-mint" />
                        </label>
                        <div className="mt-3 flex gap-2.5">
                            <button type="submit" disabled={busy || !note.trim()} className={`${small} border-ink bg-ink text-white hover:bg-teal`}>{t("od.send")}</button>
                            <button type="button" onClick={() => setReporting(false)} className={`${small} border-transparent hover:border-ink`}>{t("od.back")}</button>
                        </div>
                    </form>
                )}
                {error && <p role="alert" className="text-[14.5px] font-semibold text-danger">{error}</p>}
            </aside>
        </div>
    )
}

function Row({ label, value, free }: { label: string; value: number; free?: string }) {
    return (
        <div className="flex justify-between gap-6 py-1 text-muted">
            <dt>{label}</dt>
            <dd className="font-account-mono whitespace-nowrap"><bdi>{free && value === 0 ? free : `${formatAmount(value)} DT`}</bdi></dd>
        </div>
    )
}

function Step({ title, done = false, last, children }: { title: string; done?: boolean; last: boolean; children?: React.ReactNode }) {
    return (
        <li className="flex gap-3.5">
            <span aria-hidden="true" className="flex flex-col items-center">
                <span className={`flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full border-2 ${done ? "border-teal bg-teal text-white" : "border-[#C9C2B0] bg-white"}`}>
                    {done && <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5L20 7" /></svg>}
                </span>
                {!last && <span className="min-h-5 w-0.5 flex-1 bg-line" />}
            </span>
            <div className={`min-w-0 ${last ? "" : "pb-4"}`}>
                <p className={`pt-0.5 text-[15px] ${done ? "font-semibold" : "text-muted"}`}>{title}</p>
                <div className="mt-0.5 text-[13px] text-muted">{children}</div>
            </div>
        </li>
    )
}

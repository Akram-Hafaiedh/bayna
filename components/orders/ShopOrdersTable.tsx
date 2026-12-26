"use client"
// components/orders/ShopOrdersTable.tsx
// The orders board's table: dense rows, mono amounts, and a bulk bar to answer several requests at once.
import { useEffect, useRef, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import type { OrderRow } from "@/lib/orders/shop-orders"
import { buildOrdersHref, type OrderFilters } from "@/lib/orders/order-filters"
import { formatAmount } from "@/lib/money"
import { shopFetch } from "@/lib/shops/shop-fetch"
import { useConfirm } from "@/components/ui/ConfirmDialog"
import { useToast } from "@/components/ui/Toast"
import ShopOrderStatusPill from "./ShopOrderStatusPill"

const TH = "h-[34px] border-b border-[#DAD4C6] px-3 py-0 text-left text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#5B6D6B] whitespace-nowrap"
const TH_R = `${TH} text-right`
const TD = "h-[38px] border-b border-[#EFEADD] px-3 py-0 whitespace-nowrap align-middle"
const TD_R = `${TD} text-right`
const TF = "h-[42px] border-t-2 border-[#0A2A30] px-3 py-0 whitespace-nowrap"
const CHECKBOX = "h-5 w-5 shrink-0 cursor-pointer accent-[#0E4F57]"
const BULK = "font-semibold text-[#CFE8E9] hover:text-white disabled:opacity-50"

const plural = (n: number) => `${n} order${n === 1 ? "" : "s"}`
const sum = (items: OrderRow[], key: "subtotalHt" | "taxTotal" | "totalTtc") => items.reduce((t, o) => t + o[key], 0)

export default function ShopOrdersTable({
    items,
    filters,
    selectedId,
    canAccept,
    canDecline,
}: {
    items: OrderRow[]
    filters: OrderFilters
    /** The order open in the side panel (?order=), highlighted in the list */
    selectedId: string | null
    canAccept: boolean
    canDecline: boolean
}) {
    const router = useRouter()
    const confirm = useConfirm()
    const toast = useToast()
    const [, startTransition] = useTransition()
    const [checked, setChecked] = useState<ReadonlySet<string>>(new Set())
    const [busy, setBusy] = useState(false)
    const allRef = useRef<HTMLInputElement>(null)

    // Answering is the only thing done in bulk, so only requests that can still be answered are selectable
    const canAnswer = canAccept || canDecline
    const answerable = canAnswer ? items.filter((o) => o.status === "REQUESTED" && !o.lapsed) : []
    const selected = answerable.filter((o) => checked.has(o.id))
    const allChecked = answerable.length > 0 && selected.length === answerable.length
    const someChecked = selected.length > 0 && !allChecked

    useEffect(() => {
        if (allRef.current) allRef.current.indeterminate = someChecked
    }, [someChecked])

    // Esc clears the selection, except while a request runs or when it closes the confirm dialog
    useEffect(() => {
        if (selected.length === 0 || busy) return
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") setChecked(new Set())
        }
        window.addEventListener("keydown", onKey)
        return () => window.removeEventListener("keydown", onKey)
    }, [selected.length, busy])

    // The open panel shows HT and tax itself, so the table gives that room to the status
    const amounts = selectedId ? "hidden 2xl:table-cell" : "hidden lg:table-cell"

    function toggle(id: string) {
        setChecked((prev) => {
            const next = new Set(prev)
            if (next.has(id)) next.delete(id)
            else next.add(id)
            return next
        })
    }

    async function answer(action: "accept" | "decline") {
        const orders = selected
        setBusy(true)
        const ok = await confirm(
            action === "accept"
                ? {
                      title: `Accept ${plural(orders.length)}?`,
                      message: "The stock is taken from your default warehouse and the buyers are told.",
                      confirmLabel: "Accept",
                  }
                : {
                      title: `Decline ${plural(orders.length)}?`,
                      message: "The buyers are told. This cannot be undone.",
                      confirmLabel: "Decline",
                      tone: "danger",
                  }
        )
        if (!ok) {
            setBusy(false)
            return
        }

        let done = 0
        const failed: string[] = []
        const left = new Set<string>()
        // One at a time: two orders can want the same stock
        for (const o of orders) {
            let reason = "could not be updated"
            try {
                const res = await shopFetch(`/api/shop/orders/${o.id}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action }),
                })
                if (res.ok) {
                    done++
                    continue
                }
                const json = await res.json().catch(() => ({}))
                if (json.error) reason = json.error
            } catch {}
            failed.push(`#${o.number}: ${reason}`)
            left.add(o.id)
        }
        setBusy(false)
        setChecked(left) // the ones that failed stay selected
        if (done > 0) toast.success(`${plural(done)} ${action === "accept" ? "accepted" : "declined"}`)
        if (failed.length > 0) toast.error(failed.length === 1 ? failed[0] : `${plural(failed.length)} not updated. ${failed[0]}`)
        startTransition(() => router.refresh())
    }

    return (
        <div>
            {selected.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 bg-[#0A2A30] px-5 py-2 text-[13px] text-white">
                    <b className="font-mono">{selected.length} selected</b>
                    <span className="text-[#9DC9CB]">·</span>
                    {canAccept && (
                        <button type="button" disabled={busy} onClick={() => void answer("accept")} className={BULK}>
                            Accept
                        </button>
                    )}
                    {canDecline && (
                        <button type="button" disabled={busy} onClick={() => void answer("decline")} className={BULK}>
                            Decline
                        </button>
                    )}
                    <span className="flex-1" />
                    <span className="text-[#9DC9CB]">{busy ? "Working…" : "Esc to clear"}</span>
                </div>
            )}
            <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[13.5px]">
                    <thead>
                        <tr className="bg-[#F4F1EA]">
                            {canAnswer && (
                                <th className={`${TH} w-10 px-5`}>
                                    <input
                                        ref={allRef}
                                        type="checkbox"
                                        checked={allChecked}
                                        disabled={answerable.length === 0 || busy}
                                        onChange={() => setChecked(allChecked ? new Set() : new Set(answerable.map((o) => o.id)))}
                                        aria-label="Select all requests on this page"
                                        className={`${CHECKBOX} disabled:cursor-default disabled:opacity-40`}
                                    />
                                </th>
                            )}
                            <th scope="col" className={TH}>Order</th>
                            <th scope="col" className={TH}>Buyer</th>
                            <th scope="col" className={`${TH_R} hidden md:table-cell`}>Items</th>
                            <th scope="col" className={`${TH} hidden md:table-cell`}>Mode</th>
                            <th scope="col" className={`${TH_R} ${amounts}`}>HT</th>
                            <th scope="col" className={`${TH_R} ${amounts}`}>Tax</th>
                            <th scope="col" className={TH_R}>TTC</th>
                            <th scope="col" className={TH}>Status</th>
                            <th scope="col" className={TH}>Received</th>
                        </tr>
                    </thead>
                    <tbody>
                        {items.map((o) => {
                            const isChecked = selected.includes(o)
                            const href = buildOrdersHref(filters, {}, o.id)
                            return (
                                <tr key={o.id} className={isChecked || selectedId === o.id ? "bg-[#E4EFEE]" : "hover:bg-[#FBFAF6]"}>
                                    {canAnswer && (
                                        <td className={`${TD} w-10 px-5`}>
                                            {answerable.includes(o) && (
                                                <input
                                                    type="checkbox"
                                                    checked={isChecked}
                                                    disabled={busy}
                                                    onChange={() => toggle(o.id)}
                                                    aria-label={`Select order ${o.number}`}
                                                    className={CHECKBOX}
                                                />
                                            )}
                                        </td>
                                    )}
                                    <td className={`${TD} font-mono`}>
                                        <Link href={href} scroll={false} className="text-[#0A3A41] hover:underline">
                                            #{o.number}
                                        </Link>
                                    </td>
                                    <td className={`${TD} max-w-[200px] overflow-hidden text-ellipsis font-semibold text-[#0A2A30]`} title={o.buyer}>
                                        {o.buyer}
                                    </td>
                                    <td className={`${TD_R} hidden font-mono text-[#5B6D6B] md:table-cell`}>{o.items}</td>
                                    <td className={`${TD} hidden text-[#5B6D6B] md:table-cell`}>{o.fulfilment === "DELIVERY" ? "Delivery" : "Pickup"}</td>
                                    <td className={`${TD_R} ${amounts} font-mono text-[#0A2A30]`}>{formatAmount(o.subtotalHt)}</td>
                                    <td className={`${TD_R} ${amounts} font-mono text-[#5B6D6B]`}>{formatAmount(o.taxTotal)}</td>
                                    <td className={`${TD_R} font-mono font-semibold text-[#0A2A30]`}>{formatAmount(o.totalTtc)}</td>
                                    <td className={TD}>
                                        <ShopOrderStatusPill status={o.status} lapsed={o.lapsed} />
                                    </td>
                                    <td className={`${TD} text-[12.5px] text-[#5B6D6B]`}>{o.age}</td>
                                </tr>
                            )
                        })}
                    </tbody>
                    <tfoot>
                        <tr className="bg-[#F4F1EA] font-semibold text-[#0A2A30]">
                            {canAnswer && <td className={TF} />}
                            <td colSpan={2} className={TF}>Total of the {items.length} shown</td>
                            <td className={`${TF} hidden md:table-cell`} />
                            <td className={`${TF} hidden md:table-cell`} />
                            <td className={`${TF} ${amounts} text-right font-mono`}>{formatAmount(sum(items, "subtotalHt"))}</td>
                            <td className={`${TF} ${amounts} text-right font-mono`}>{formatAmount(sum(items, "taxTotal"))}</td>
                            <td className={`${TF} text-right font-mono font-bold`}>{formatAmount(sum(items, "totalTtc"))}</td>
                            <td colSpan={2} className={`${TF} font-normal text-[#5B6D6B]`}>DT, delivery included</td>
                        </tr>
                    </tfoot>
                </table>
            </div>
        </div>
    )
}

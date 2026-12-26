"use client"
// components/orders/ShopOrdersToolbar.tsx
// The filter row of the orders board: one search box and chip selects. The status lives on the tabs above.
import { useEffect, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { buildOrdersHref, hasOrderFilters, type OrderFilters } from "@/lib/orders/order-filters"

const selectClass =
    "h-[34px] rounded-[8px] border border-[#D3CCBB] bg-white px-3 text-[13px] font-medium text-[#0A2A30] focus:outline-none focus:ring-2 focus:ring-[#0E4F57]/30"

export default function ShopOrdersToolbar({ filters }: { filters: OrderFilters }) {
    const router = useRouter()
    const [isPending, startTransition] = useTransition()

    // Local text state so typing stays instant; the URL is updated after a pause.
    const [q, setQ] = useState(filters.q)
    const [prevUrlQ, setPrevUrlQ] = useState(filters.q)
    const [pushedQ, setPushedQ] = useState(filters.q)
    if (filters.q !== prevUrlQ) {
        // URL changed: if it was not our own push (back/forward), follow it
        setPrevUrlQ(filters.q)
        if (filters.q !== pushedQ) {
            setQ(filters.q)
            setPushedQ(filters.q)
        }
    }

    function go(overrides: Partial<OrderFilters>) {
        startTransition(() => {
            router.replace(buildOrdersHref(filters, overrides), { scroll: false })
        })
    }

    useEffect(() => {
        const next = q.trim()
        if (next === filters.q) return
        const timer = setTimeout(() => {
            setPushedQ(next)
            startTransition(() => {
                router.replace(buildOrdersHref(filters, { q: next }), { scroll: false })
            })
        }, 300)
        return () => clearTimeout(timer)
    }, [q, filters, router])

    function clearAll() {
        setQ("")
        setPushedQ("")
        go({ q: "", fulfilment: null, period: "all" })
    }

    return (
        <div className="flex flex-wrap items-center gap-2 px-5 py-2.5" aria-busy={isPending}>
            <label className="flex h-[34px] w-[260px] max-w-full items-center gap-2 rounded-[8px] border border-[#D3CCBB] bg-white px-2.5 text-[#5B6D6B] focus-within:ring-2 focus-within:ring-[#0E4F57]/30">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <circle cx="11" cy="11" r="7" />
                    <path d="m20 20-4-4" />
                </svg>
                <input
                    type="search"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Number, buyer or product"
                    aria-label="Search orders"
                    className="min-w-0 flex-1 border-0 bg-transparent text-[13px] text-[#0A2A30] outline-none placeholder:text-[#8A9794]"
                />
            </label>

            <select
                aria-label="Pickup or delivery"
                value={filters.fulfilment ?? ""}
                onChange={(e) => go({ fulfilment: (e.target.value || null) as OrderFilters["fulfilment"] })}
                className={selectClass}
            >
                <option value="">Pickup or delivery · All</option>
                <option value="PICKUP">Pickup</option>
                <option value="DELIVERY">Delivery</option>
            </select>

            <select
                aria-label="Date"
                value={filters.period}
                onChange={(e) => go({ period: e.target.value as OrderFilters["period"] })}
                className={selectClass}
            >
                <option value="all">Date · Any</option>
                <option value="today">Date · today</option>
                <option value="7d">Date · last 7 days</option>
                <option value="30d">Date · last 30 days</option>
            </select>

            {(hasOrderFilters(filters) || q) && (
                <button
                    type="button"
                    onClick={clearAll}
                    className="h-[34px] px-2 text-[13px] font-medium text-[#5B6D6B] hover:text-[#0A2A30]"
                >
                    Clear
                </button>
            )}
            <div className="flex-1" />
            <span className="hidden text-[12.5px] text-[#5B6D6B] md:inline">
                Sorted by <b className="text-[#0A2A30]">newest</b>
            </span>
            {isPending && <span className="text-xs text-[#8A9794]">Updating…</span>}
        </div>
    )
}

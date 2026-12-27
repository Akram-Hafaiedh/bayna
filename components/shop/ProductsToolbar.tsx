"use client"

import { useEffect, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import {
    buildProductsHref,
    hasActiveFilters,
    type ProductFilters,
} from "@/lib/products/product-filters"
import { useUnits } from "@/components/units/UnitsProvider"
import { unitOptions } from "@/lib/catalogue/units"
import type { CategoryOption } from "@/lib/shops/shop-products"

// The filter row of the products board: one search box and chip selects.
// Status and stock live on the tab bar above, so they are not repeated here.

const selectClass =
    "h-[34px] rounded-[8px] border border-[#D3CCBB] bg-white px-3 text-[13px] font-medium text-[#0A2A30] focus:outline-none focus:ring-2 focus:ring-[#0E4F57]/30"

export default function ProductsToolbar({
    filters,
    categories,
}: {
    filters: ProductFilters
    categories: CategoryOption[]
}) {
    const units = useUnits()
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

    function go(overrides: Partial<ProductFilters>) {
        startTransition(() => {
            router.replace(buildProductsHref(filters, overrides), { scroll: false })
        })
    }

    useEffect(() => {
        const next = q.trim()
        if (next === filters.q) return
        const timer = setTimeout(() => {
            setPushedQ(next)
            startTransition(() => {
                router.replace(buildProductsHref(filters, { q: next }), { scroll: false })
            })
        }, 300)
        return () => clearTimeout(timer)
    }, [q, filters, router])

    function clearAll() {
        setQ("")
        setPushedQ("")
        go({ q: "", categoryId: null, status: "all", stock: "all", linked: "all", review: "all", tax: "all", unit: null })
    }

    return (
        <div className="flex flex-wrap items-center gap-2 px-5 py-2.5" aria-busy={isPending}>
            <label className="flex h-[34px] w-[260px] max-w-full items-center gap-2 rounded-[8px] border border-[#D3CCBB] bg-white px-2.5 text-[#5B6D6B]">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <circle cx="11" cy="11" r="7" />
                    <path d="m20 20-4-4" />
                </svg>
                <input
                    type="search"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Name, reference or barcode"
                    aria-label="Search products"
                    className="min-w-0 flex-1 border-0 bg-transparent text-[13px] text-[#0A2A30] outline-none placeholder:text-[#8A9794]"
                />
            </label>

            <select
                aria-label="Category"
                value={filters.categoryId ?? ""}
                onChange={(e) => go({ categoryId: e.target.value || null })}
                className={selectClass}
            >
                <option value="">Category · All</option>
                {categories.map((root) =>
                    root.children.length > 0 ? (
                        <optgroup key={root.id} label={root.name}>
                            <option value={root.id}>
                                All {root.name} ({root.count})
                            </option>
                            {root.children.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.name} ({c.count})
                                </option>
                            ))}
                        </optgroup>
                    ) : (
                        <option key={root.id} value={root.id}>
                            {root.name} ({root.count})
                        </option>
                    )
                )}
            </select>

            <select
                aria-label="Tax"
                value={filters.tax}
                onChange={(e) => go({ tax: e.target.value as ProductFilters["tax"] })}
                className={selectClass}
            >
                <option value="all">Tax · Any</option>
                <option value="unset">Tax · to set</option>
            </select>

            <select
                aria-label="Catalogue link"
                value={filters.linked}
                onChange={(e) => go({ linked: e.target.value as ProductFilters["linked"] })}
                className={selectClass}
            >
                <option value="all">Source · All</option>
                <option value="yes">Source · catalogue</option>
                <option value="no">Source · custom</option>
            </select>

            <select
                aria-label="Unit"
                value={filters.unit ?? ""}
                onChange={(e) =>
                    go({ unit: (e.target.value || null) as ProductFilters["unit"] })
                }
                className={selectClass}
            >
                <option value="">Unit · Any</option>
                {unitOptions(units, filters.unit ?? undefined).map((u) => (
                    <option key={u.value} value={u.value}>
                        {u.label}
                    </option>
                ))}
            </select>

            {(hasActiveFilters(filters) || q) && (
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
                Prices in DT · <b className="text-[#0A2A30]">HT</b> and <b className="text-[#0A2A30]">TTC</b> shown together
            </span>
            {isPending && <span className="text-xs text-[#8A9794]">Updating…</span>}
        </div>
    )
}

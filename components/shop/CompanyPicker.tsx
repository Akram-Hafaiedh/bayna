"use client"
// components/shop/CompanyPicker.tsx
// The products the company already has and this shop does not sell yet. Choosing one opens the form that adds it with
// this shop's own price.
import { useEffect, useState } from "react"
import Link from "next/link"
import type { CompanyProduct } from "@/lib/shops/shop-products"
import { useUnits } from "@/components/units/UnitsProvider"
import { soldByEn } from "@/lib/catalogue/units"
import { shopFetch } from "@/lib/shops/shop-fetch"
import { useShopHref } from "@/lib/shops/use-shop"
import { inputClass } from "./ProductFormParts"

export default function CompanyPicker() {
    const units = useUnits()
    const shopHref = useShopHref()
    const [q, setQ] = useState("")
    const [found, setFound] = useState<{ items: CompanyProduct[]; total: number } | null>(null)
    const [error, setError] = useState("")

    useEffect(() => {
        const ctrl = new AbortController()
        const timer = setTimeout(
            async () => {
                try {
                    const res = await shopFetch(`/api/shop/products/company?q=${encodeURIComponent(q.trim())}`, { signal: ctrl.signal })
                    const data = await res.json()
                    if (!res.ok) {
                        setError(data.error || "Search failed")
                        return
                    }
                    setError("")
                    setFound(data)
                } catch (e) {
                    if ((e as Error).name !== "AbortError") setError("Search failed")
                }
            },
            q ? 250 : 0
        )
        return () => {
            clearTimeout(timer)
            ctrl.abort()
        }
    }, [q])

    return (
        <div className="space-y-3">
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your company's products" aria-label="Search your company's products" className={inputClass} />
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200">
                {found?.items.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                        <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-zinc-900">{p.name}</p>
                            <p className="text-xs text-zinc-500">{[p.brand, soldByEn(units, p)].filter(Boolean).join(" · ")}</p>
                            <p className="text-xs text-zinc-500">{p.shops.map((s) => `${s.name}: ${Number(s.price).toFixed(3)} TND`).join(" · ")}</p>
                        </div>
                        <Link href={shopHref(`products/new?product=${p.id}`)} className="inline-flex h-8 shrink-0 items-center rounded-lg border border-zinc-200 px-3 text-sm text-zinc-700 hover:border-zinc-400">
                            Select
                        </Link>
                    </li>
                ))}
                {found?.items.length === 0 && (
                    <li className="px-3.5 py-6 text-center text-sm text-zinc-500">
                        {q.trim() ? `No product found for “${q.trim()}”.` : "This shop already sells every product of your company."}
                    </li>
                )}
                {!found && !error && <li className="px-3.5 py-6 text-center text-sm text-zinc-400">Searching...</li>}
            </ul>
            {found && found.total > found.items.length && (
                <p className="text-xs text-zinc-500">Showing {found.items.length} of {found.total}. Search to find the others.</p>
            )}
        </div>
    )
}

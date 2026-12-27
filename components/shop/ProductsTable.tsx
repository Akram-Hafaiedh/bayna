"use client"

import { useEffect, useRef, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import type { ProductRow } from "@/lib/shops/shop-products"
import {
    buildProductsHref,
    defaultDir,
    type ProductFilters,
    type SortKey,
} from "@/lib/products/product-filters"
import { useUnits } from "@/components/units/UnitsProvider"
import { soldByEn } from "@/lib/catalogue/units"
import { formatQty } from "@/lib/shared/quantity"
import { formatMargin, marginPercent } from "@/lib/products/margin"
import { shopFetch } from "@/lib/shops/shop-fetch"
import { useToast } from "@/components/ui/Toast"
import ProductRowActions, { type ProductActions } from "./ProductRowActions"
import InlineEdit from "./InlineEdit"

// The products board's table, after the design mockup: checkbox column with a
// bulk-action bar, dense rows, mono numbers, a stock bar and status pills.

const TH = "px-3 py-0 text-left text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#5B6D6B] whitespace-nowrap"
const TH_R = `${TH} text-right`
const TD = "h-[38px] border-b border-[#EFEADD] px-3 py-0 whitespace-nowrap align-middle"
const TD_R = `${TD} text-right`

const nf = new Intl.NumberFormat("fr-TN", { minimumFractionDigits: 3, maximumFractionDigits: 3 })
const num = (n: number | string) => nf.format(Number(n)).replace(/[\u00A0\u202F]/g, " ")

// Pastel tile colours for the product avatar, picked deterministically from the name.
const AVATAR_COLORS = ["#DCEBEA", "#E6E1D3", "#F4DCCB", "#EFE6C8", "#D9E4EC", "#EDE3F4", "#FFF1D6"]
function avatarColor(name: string): string {
    let h = 0
    for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0
    return AVATAR_COLORS[h % AVATAR_COLORS.length]
}
function initialsOf(name: string): string {
    const words = name.trim().split(/\s+/).filter(Boolean)
    return words.slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?"
}

const STATUS_PILL: Record<string, { label: string; cls: string }> = {
    ACTIVE: { label: "Live", cls: "bg-[#E1F4E8] text-[#0E5C34]" },
    DRAFT: { label: "Draft", cls: "bg-[#EFEADD] text-[#5B6D6B]" },
    HIDDEN: { label: "Hidden", cls: "bg-[#EFEADD] text-[#5B6D6B]" },
    BLOCKED: { label: "Blocked", cls: "bg-[#FCE8E6] text-[#A3231B]" },
}

const CHECKBOX = "h-5 w-5 shrink-0 cursor-pointer accent-[#0E4F57]"

function SortHeader({
    label,
    sortKey,
    filters,
    className = "",
}: {
    label: string
    sortKey: SortKey
    filters: ProductFilters
    className?: string
}) {
    const active = filters.sort === sortKey
    const nextDir = active ? (filters.dir === "asc" ? "desc" : "asc") : defaultDir(sortKey)
    return (
        <th scope="col" aria-sort={active ? (filters.dir === "asc" ? "ascending" : "descending") : "none"} className={`${className} ${TH} ${active ? "text-[#0A2A30]" : ""}`}>
            <Link
                href={buildProductsHref(filters, { sort: sortKey, dir: nextDir })}
                className="inline-flex items-center gap-1 hover:text-[#0A2A30]"
            >
                {label}
                <span aria-hidden className="text-[10px]">
                    {active ? (filters.dir === "asc" ? "↑" : "↓") : ""}
                </span>
            </Link>
        </th>
    )
}

function StockCell({ p }: { p: ProductRow }) {
    const out = p.stock <= 0
    const point = p.reorderPoint
    const low = !out && point !== null && p.stock <= point
    const tone = out ? "#A3231B" : low ? "#7A4A00" : "#0E5C34"
    const bar = out ? "#D9362B" : low ? "#E0A21B" : "#0E5C34"
    const pct = point ? Math.max(0, Math.min(100, (p.stock / point) * 100)) : 100
    return (
        <span className="inline-flex items-center justify-end gap-2.5">
            <span className="font-mono font-semibold" style={{ color: tone }}>
                {formatQty(p.stock)}
            </span>
            {point !== null && <span className="font-mono text-[#8A9794]">/ {point}</span>}
            <span className="block h-1.5 w-[60px] rounded-[3px] bg-[#EFEADD]">
                <span className="block h-1.5 rounded-[3px]" style={{ width: `${pct}%`, background: bar }} />
            </span>
        </span>
    )
}

export default function ProductsTable({
    items,
    filters,
    canEditPrice,
    canEditCost,
    canEditStock,
    stockPerWarehouse,
    shopBase,
    selectedId,
    actions,
}: {
    /** the shop's address, "/shop/<publicShopId>" */
    shopBase: string
    items: ProductRow[]
    filters: ProductFilters
    canEditPrice: boolean
    /** The cost is the company's: it needs a company role */
    canEditCost: boolean
    canEditStock: boolean
    /** With several warehouses the total cannot be typed over: stock is changed per warehouse on the Inventory page */
    stockPerWarehouse: boolean
    /** The product open in the side panel (?product=), highlighted in the list */
    selectedId?: string | null
    /** Which actions the row menu offers: what the person may do */
    actions: ProductActions
}) {
    const units = useUnits()
    const router = useRouter()
    const toast = useToast()
    const [, startTransition] = useTransition()
    const [checked, setChecked] = useState<ReadonlySet<string>>(new Set())
    const [busy, setBusy] = useState(false)
    const allRef = useRef<HTMLInputElement>(null)

    // Only ids still on the page count (the list can refresh under the selection)
    const selected = items.filter((p) => checked.has(p.id))
    const allChecked = items.length > 0 && selected.length === items.length
    const someChecked = selected.length > 0 && !allChecked

    useEffect(() => {
        if (allRef.current) allRef.current.indeterminate = someChecked
    }, [someChecked])

    // Esc clears the selection, like the mockup's hint says
    useEffect(() => {
        if (selected.length === 0) return
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") setChecked(new Set())
        }
        window.addEventListener("keydown", onKey)
        return () => window.removeEventListener("keydown", onKey)
    }, [selected.length])

    function toggle(id: string) {
        setChecked((prev) => {
            const next = new Set(prev)
            if (next.has(id)) next.delete(id)
            else next.add(id)
            return next
        })
    }

    function toggleAll() {
        setChecked(allChecked ? new Set() : new Set(items.map((p) => p.id)))
    }

    async function bulkStatus(status: "ACTIVE" | "DRAFT") {
        setBusy(true)
        let done = 0
        let failed = 0
        for (const p of selected) {
            try {
                const res = await shopFetch(`/api/shop/products/${p.id}`, {
                    method: "PATCH",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ status }),
                })
                if (res.ok) done++
                else failed++
            } catch {
                failed++
            }
        }
        setBusy(false)
        setChecked(new Set())
        if (failed > 0) toast.error(`${failed} product${failed === 1 ? "" : "s"} could not be updated`)
        else toast.success(`${done} product${done === 1 ? "" : "s"} updated`)
        startTransition(() => router.refresh())
    }

    // Opens the side panel without losing the current filters.
    const productHref = (id: string) => {
        const qs = buildProductsHref(filters)
        return `${qs}${qs === "?" ? "" : "&"}product=${id}`
    }

    return (
        <div>
            {selected.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 bg-[#0A2A30] px-5 py-2 text-[13px] text-white">
                    <b className="font-mono">{selected.length} selected</b>
                    <span className="text-[#9DC9CB]">·</span>
                    {actions.edit && (
                        <>
                            <button
                                type="button"
                                disabled={busy}
                                onClick={() => bulkStatus("ACTIVE")}
                                className="font-semibold text-[#CFE8E9] hover:text-white disabled:opacity-50"
                            >
                                Publish
                            </button>
                            <button
                                type="button"
                                disabled={busy}
                                onClick={() => bulkStatus("DRAFT")}
                                className="font-semibold text-[#CFE8E9] hover:text-white disabled:opacity-50"
                            >
                                Move to draft
                            </button>
                        </>
                    )}
                    <span className="flex-1" />
                    <span className="text-[#9DC9CB]">Esc to clear</span>
                </div>
            )}
            <div className="relative overflow-x-auto">
                <table className="w-full border-collapse text-[13.5px]">
                    <thead>
                        <tr className="bg-[#F4F1EA]">
                            <th className={`${TH} h-[34px] w-10 border-b border-[#DAD4C6] px-5`}>
                                <input
                                    ref={allRef}
                                    type="checkbox"
                                    checked={allChecked}
                                    onChange={toggleAll}
                                    aria-label="Select all products on this page"
                                    className={CHECKBOX}
                                />
                            </th>
                            <SortHeader label="Product" sortKey="name" filters={filters} className="border-b border-[#DAD4C6] px-3" />
                            <th className={`${TH} border-b border-[#DAD4C6] px-3`}>Reference</th>
                            <th className={`${TH} hidden border-b border-[#DAD4C6] px-3 lg:table-cell`}>Category</th>
                            <th className={`${TH} hidden border-b border-[#DAD4C6] px-3 md:table-cell`}>Unit</th>
                            <th className={`${TH_R} hidden border-b border-[#DAD4C6] px-3 lg:table-cell`}>Cost HT</th>
                            <SortHeader label="Price HT" sortKey="price" filters={filters} className={`${TH_R} border-b border-[#DAD4C6]`} />
                            <th className={`${TH_R} hidden border-b border-[#DAD4C6] px-3 md:table-cell`}>Price TTC</th>
                            <th className={`${TH_R} hidden border-b border-[#DAD4C6] px-3 lg:table-cell`}>Margin</th>
                            <SortHeader label="Stock" sortKey="stock" filters={filters} className={`${TH_R} border-b border-[#DAD4C6]`} />
                            <th className={`${TH} border-b border-[#DAD4C6] px-3`}>Status</th>
                            <th className={`${TH} border-b border-[#DAD4C6] px-3`}>
                                <span className="sr-only">Actions</span>
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {items.map((p) => {
                            const out = p.stock <= 0
                            const pill = out ? { label: "Out of stock", cls: "bg-[#FCE8E6] text-[#A3231B]" } : STATUS_PILL[p.status]
                            const isChecked = checked.has(p.id)
                            const panelOpen = selectedId === p.id
                            return (
                                <tr
                                    key={p.id}
                                    className={isChecked || panelOpen ? "bg-[#E4EFEE]" : p.needsPriceReview ? "bg-[#FFF1D6]/40 hover:bg-[#FFF1D6]/70" : "hover:bg-[#FBFAF6]"}
                                >
                                    <td className={`${TD} w-10 px-5`}>
                                        <input
                                            type="checkbox"
                                            checked={isChecked}
                                            onChange={() => toggle(p.id)}
                                            aria-label={`Select ${p.name}`}
                                            className={CHECKBOX}
                                        />
                                    </td>
                                    <td className={TD}>
                                        <span className="flex items-center gap-2.5">
                                            {p.photo ? (
                                                // eslint-disable-next-line @next/next/no-img-element
                                                <img src={p.photo} alt="" loading="lazy" className="h-[26px] w-[26px] shrink-0 rounded-[7px] object-cover" />
                                            ) : (
                                                <span
                                                    className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[7px] text-[10px] font-bold text-[#0A3A41]"
                                                    style={{ background: avatarColor(p.name) }}
                                                    aria-hidden
                                                >
                                                    {initialsOf(p.name)}
                                                </span>
                                            )}
                                            <Link
                                                href={productHref(p.id)}
                                                className="font-semibold text-[#0A2A30] hover:underline"
                                            >
                                                {p.name}
                                            </Link>
                                            {p.needsPriceReview && (
                                                <span
                                                    title={p.priceReviewReason ?? "Price check needed"}
                                                    className="ml-1 inline-flex items-center rounded-full bg-[#FFF1D6] px-2 py-px text-[11.5px] font-semibold text-[#7A4A00]"
                                                >
                                                    Price to check
                                                </span>
                                            )}
                                        </span>
                                    </td>
                                    <td className={`${TD} font-mono text-[#5B6D6B]`}>{p.sku ?? "—"}</td>
                                    <td className={`${TD} hidden text-[#5B6D6B] lg:table-cell`}>{p.category?.name ?? "—"}</td>
                                    <td className={`${TD} hidden text-[#5B6D6B] md:table-cell`}>{soldByEn(units, p)}</td>
                                    <td className={`${TD_R} hidden lg:table-cell`}>
                                        <InlineEdit productId={p.id} field="costPrice" value={p.costPrice} canEdit={canEditCost}>
                                            {p.costPrice === null ? (
                                                <span className="font-mono text-[#8A9794]">—</span>
                                            ) : (
                                                <span className="font-mono text-[#0A2A30]">{num(p.costPrice)}</span>
                                            )}
                                        </InlineEdit>
                                    </td>
                                    <td className={TD_R}>
                                        <InlineEdit productId={p.id} field="price" value={p.price} canEdit={canEditPrice}>
                                            <span className="font-mono text-[#0A2A30]">{num(p.price)}</span>
                                        </InlineEdit>
                                    </td>
                                    <td className={`${TD_R} hidden font-mono font-semibold text-[#0A2A30] md:table-cell`}>{num(p.priceTtc)}</td>
                                    <td className={`${TD_R} hidden font-mono lg:table-cell`}>
                                        {(() => {
                                            const pct = marginPercent(p.costPrice, p.price)
                                            const label = formatMargin(p.costPrice, p.price)
                                            if (label === null) return <span className="text-[#8A9794]">—</span>
                                            return <span style={{ color: pct !== null && pct < 20 ? "#A3231B" : "#0A2A30" }}>{label}</span>
                                        })()}
                                    </td>
                                    <td className={TD_R}>
                                        <InlineEdit productId={p.id} field="stock" value={p.stock} canEdit={canEditStock && !stockPerWarehouse}>
                                            <StockCell p={p} />
                                        </InlineEdit>
                                    </td>
                                    <td className={TD}>
                                        <span className={`inline-flex h-[22px] items-center rounded-full px-2 text-xs font-semibold ${pill.cls}`}>
                                            {pill.label}
                                        </span>
                                    </td>
                                    <td className={`${TD} px-3`}>
                                        <div className="flex justify-end">
                                            <ProductRowActions id={p.id} name={p.name} status={p.status} shopBase={shopBase} actions={actions} />
                                        </div>
                                    </td>
                                </tr>
                            )
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    )
}

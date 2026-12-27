"use client"
// app/(admin)/admin/units/page.tsx
// The units products are sold by and compared in. A unit in use keeps its meaning; switch it off to retire it.
import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { inputClass } from "@/components/admin/catalog-shared"
import { formatQty } from "@/lib/shared/quantity"
import { UNIT_KINDS, type UnitKindValue } from "@/lib/catalogue/units"

type AdminUnit = {
    code: string
    name: string
    labelEn: string
    labelFr: string
    labelAr: string
    kind: UnitKindValue
    factor: number
    decimals: number
    isActive: boolean
    itemCount: number
    productCount: number
    inUse: boolean
}
type Draft = { name: string; labelEn: string; labelFr: string; labelAr: string; kind: UnitKindValue; factor: string; decimals: string; isActive: boolean }

const KIND: Record<UnitKindValue, { label: string; base: string }> = {
    COUNT: { label: "Packages and pieces", base: "" },
    WEIGHT: { label: "Weight", base: "kg" },
    LENGTH: { label: "Length", base: "m" },
    AREA: { label: "Area", base: "m²" },
    VOLUME: { label: "Volume", base: "m³" },
}
const BLANK: Draft = { name: "", labelEn: "", labelFr: "", labelAr: "", kind: "COUNT", factor: "1", decimals: "0", isActive: true }

function Editor({ unit, onSave, onCancel }: { unit: AdminUnit | null; onSave: (code: string | null, d: Draft) => Promise<string | null>; onCancel: () => void }) {
    const [d, setD] = useState<Draft>(unit ? { ...unit, factor: String(unit.factor), decimals: String(unit.decimals) } : BLANK)
    const [err, setErr] = useState("")
    const [busy, setBusy] = useState(false)
    const locked = unit?.inUse ?? false
    return (
        <form
            onSubmit={async (e) => {
                e.preventDefault()
                setBusy(true)
                setErr("")
                const r = await onSave(unit?.code ?? null, d)
                if (r) setErr(r)
                setBusy(false)
            }}
            className="space-y-3 rounded-lg bg-zinc-50 p-4 m-3"
        >
            <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                    <span className="block text-xs font-medium text-zinc-600">Name *</span>
                    <input required maxLength={60} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} className={inputClass} />
                </label>
                <label className="block space-y-1">
                    <span className="block text-xs font-medium text-zinc-600">Short label (English) *</span>
                    <input required maxLength={20} value={d.labelEn} onChange={(e) => setD({ ...d, labelEn: e.target.value })} className={inputClass} />
                </label>
                <label className="block space-y-1">
                    <span className="block text-xs font-medium text-zinc-600">Short label (French) *</span>
                    <input required maxLength={20} value={d.labelFr} onChange={(e) => setD({ ...d, labelFr: e.target.value })} className={inputClass} />
                </label>
                <label className="block space-y-1">
                    <span className="block text-xs font-medium text-zinc-600">Short label (Arabic) *</span>
                    <input required maxLength={20} dir="rtl" value={d.labelAr} onChange={(e) => setD({ ...d, labelAr: e.target.value })} className={inputClass} />
                </label>
                <label className="block space-y-1">
                    <span className="block text-xs font-medium text-zinc-600">Measures</span>
                    <select value={d.kind} disabled={locked} onChange={(e) => setD({ ...d, kind: e.target.value as UnitKindValue })} className={inputClass}>
                        {UNIT_KINDS.map((k) => (
                            <option key={k} value={k}>{KIND[k].label}</option>
                        ))}
                    </select>
                    {locked && <span className="block text-xs text-zinc-400">In use, so what it measures and its size stay the same.</span>}
                </label>
                {d.kind !== "COUNT" && (
                    <label className="block space-y-1">
                        <span className="block text-xs font-medium text-zinc-600">One is worth ({KIND[d.kind].base}) *</span>
                        <input required inputMode="decimal" disabled={locked} value={d.factor} onChange={(e) => setD({ ...d, factor: e.target.value })} className={inputClass} />
                    </label>
                )}
                <label className="block space-y-1">
                    <span className="block text-xs font-medium text-zinc-600">Quantities</span>
                    <select value={d.decimals} onChange={(e) => setD({ ...d, decimals: e.target.value })} className={inputClass}>
                        {["Whole numbers only", "1 decimal", "2 decimals", "3 decimals"].map((label, n) => (
                            <option key={n} value={n} disabled={locked && n < unit!.decimals}>{label}</option>
                        ))}
                    </select>
                </label>
                <label className="flex items-center gap-2 self-end pb-2 text-sm text-zinc-700">
                    <input type="checkbox" checked={d.isActive} onChange={(e) => setD({ ...d, isActive: e.target.checked })} />
                    Can be chosen for new products
                </label>
            </div>
            {err && (
                <div role="alert" className="rounded-lg bg-red-50 border border-red-100 px-3.5 py-2 text-sm text-red-600">
                    {err}
                </div>
            )}
            <div className="flex items-center gap-3">
                <button type="submit" disabled={busy} className="h-9 px-4 rounded-lg bg-zinc-900 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-40">
                    {busy ? "Saving..." : unit ? "Save changes" : "Add unit"}
                </button>
                <button type="button" onClick={onCancel} className="text-sm text-zinc-500 hover:text-zinc-900">
                    Cancel
                </button>
            </div>
        </form>
    )
}

export default function AdminUnitsPage() {
    const router = useRouter()
    const [units, setUnits] = useState<AdminUnit[] | null>(null)
    // "new", or the code of the unit being edited
    const [editing, setEditing] = useState<string | null>(null)
    const [error, setError] = useState("")

    const load = useCallback(async () => {
        try {
            const res = await fetch("/api/admin/units")
            const data = await res.json()
            if (!res.ok) return setError(data.error || "Failed to load units")
            setError("")
            setUnits(data.units)
        } catch {
            setError("Failed to load units")
        }
    }, [])
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- the state is set after the request, not during the effect
        void load()
    }, [load])

    async function save(code: string | null, d: Draft): Promise<string | null> {
        try {
            const res = await fetch(code ? `/api/admin/units/${code}` : "/api/admin/units", {
                method: code ? "PATCH" : "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(d),
            })
            const data = await res.json()
            if (!res.ok) return data.error || "Failed to save"
        } catch {
            return "Failed to save"
        }
        setEditing(null)
        await load()
        router.refresh() // the other pages read the units from the layout
        return null
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Units</h1>
                    <p className="mt-1 text-sm text-zinc-500">What products are sold by and compared in. Shops choose from this list.</p>
                </div>
                <button type="button" onClick={() => setEditing("new")} className="h-10 px-4 rounded-lg bg-zinc-900 text-sm font-medium text-white hover:bg-zinc-800 self-start">
                    Add unit
                </button>
            </div>

            {error && (
                <div role="alert" className="rounded-lg bg-red-50 border border-red-100 px-3.5 py-2.5 text-sm text-red-600">
                    {error}
                </div>
            )}

            {editing === "new" && (
                <div className="rounded-xl border border-zinc-200 bg-white">
                    <Editor unit={null} onSave={save} onCancel={() => setEditing(null)} />
                </div>
            )}

            <div className="rounded-xl border border-zinc-200 bg-white divide-y divide-zinc-200 overflow-hidden">
                {units === null && !error && <p className="p-8 text-center text-sm text-zinc-500">Loading...</p>}
                {units?.map((u) => (
                    <div key={u.code}>
                        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
                            <div className="min-w-0">
                                <p className="font-medium text-zinc-900">
                                    {u.name}
                                    <span className="ml-2 text-sm font-normal text-zinc-400">
                                        {u.labelEn} · {u.labelFr} · <bdi>{u.labelAr}</bdi>
                                    </span>
                                    {!u.isActive && <span className="ml-2 rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600">Off</span>}
                                </p>
                                <p className="text-xs text-zinc-400">
                                    {KIND[u.kind].label}
                                    {u.kind !== "COUNT" && `, 1 = ${formatQty(u.factor)} ${KIND[u.kind].base}`} · {u.decimals === 0 ? "whole numbers" : `${u.decimals} ${u.decimals === 1 ? "decimal" : "decimals"}`} · {u.itemCount} catalogue{" "}
                                    {u.itemCount === 1 ? "item" : "items"} · {u.productCount} {u.productCount === 1 ? "product" : "products"}
                                </p>
                            </div>
                            <button type="button" onClick={() => setEditing(editing === u.code ? null : u.code)} className="text-xs font-medium text-zinc-700 hover:underline">
                                {editing === u.code ? "Close" : "Edit"}
                            </button>
                        </div>
                        {editing === u.code && <Editor unit={u} onSave={save} onCancel={() => setEditing(null)} />}
                    </div>
                ))}
            </div>
        </div>
    )
}

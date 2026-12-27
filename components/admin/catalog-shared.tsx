"use client"

// Shared pieces for the admin catalogue screens: category loading, a grouped category
// select, and one form used to create, edit and approve catalogue items.
import { useEffect, useState } from "react"
import PhotosField, { sendPhotos, type PhotoDraft } from "@/components/photos/PhotosField"
import { useUnits } from "@/components/units/UnitsProvider"
import { convert, findUnit, unitOptions } from "@/lib/catalogue/units"

export type AdminCategory = {
    id: string
    publicId: string
    name: string
    nameAr: string | null
    slug: string
    description: string | null
    parentId: string | null
    sortOrder: number
    itemCount: number
    productCount: number
}

export function useAdminCategories() {
    const [categories, setCategories] = useState<AdminCategory[]>([])
    const [error, setError] = useState("")

    async function reload() {
        try {
            const res = await fetch("/api/admin/categories")
            const data = await res.json()
            if (!res.ok) {
                setError(data.error || "Failed to load categories")
                return
            }
            setCategories(data.categories)
        } catch {
            setError("Failed to load categories")
        }
    }

    useEffect(() => {
        reload()
    }, [])

    return { categories, error, reload }
}

export const inputClass =
    "w-full h-10 px-3 rounded-lg border border-zinc-200 bg-white text-zinc-900 placeholder:text-zinc-400 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:border-transparent"

/** Roots with children become optgroups; roots without children are plain options. */
export function CategorySelect({
    categories,
    value,
    onChange,
    allowEmpty,
    emptyLabel = "Choose a category",
    id,
}: {
    categories: AdminCategory[]
    value: string
    onChange: (v: string) => void
    allowEmpty?: boolean
    emptyLabel?: string
    id?: string
}) {
    const roots = categories.filter((c) => !c.parentId)
    return (
        <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={inputClass}>
            {(allowEmpty || !value) && <option value="">{emptyLabel}</option>}
            {roots.map((root) => {
                const children = categories.filter((c) => c.parentId === root.id)
                return children.length > 0 ? (
                    <optgroup key={root.id} label={root.name}>
                        {children.map((c) => (
                            <option key={c.id} value={c.id}>
                                {c.name}
                            </option>
                        ))}
                    </optgroup>
                ) : (
                    <option key={root.id} value={root.id}>
                        {root.name}
                    </option>
                )
            })}
        </select>
    )
}

export type ItemValues = {
    name: string
    nameAr: string
    brand: string
    description: string
    unit: string
    /** "" = compare in the unit sold */
    compareUnit: string
    categoryId: string
}

export const EMPTY_ITEM: ItemValues = {
    name: "",
    nameAr: "",
    brand: "",
    description: "",
    unit: "PIECE",
    compareUnit: "",
    categoryId: "",
}

function L({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <label className="block space-y-1">
            <span className="block text-xs font-medium text-zinc-600">{label}</span>
            {children}
        </label>
    )
}

/** onSubmit returns an error message to show, or null on success. */
export function CatalogItemForm({
    categories,
    initial,
    photos: startPhotos,
    submitLabel,
    hint,
    onSubmit,
    onCancel,
}: {
    categories: AdminCategory[]
    initial: ItemValues
    /** The item's standard photos; leave out where photos are not edited */
    photos?: PhotoDraft[]
    submitLabel: string
    hint?: string
    onSubmit: (values: ItemValues & { images?: string[] }) => Promise<string | null>
    onCancel: () => void
}) {
    const [v, setV] = useState<ItemValues>(initial)
    const [photos, setPhotos] = useState(startPhotos ?? [])
    const units = useUnits()
    // A package (bag) can be compared in any measure it may hold; a ton only in another weight
    const comparable = units.filter((u) => u.code !== v.unit && (u.isActive || u.code === v.compareUnit) && (findUnit(units, v.unit)?.kind === "COUNT" || convert(units, v.unit, u.code) !== null))
    const [error, setError] = useState("")
    const [busy, setBusy] = useState(false)
    const set = <K extends keyof ItemValues>(k: K, val: ItemValues[K]) => setV((x) => ({ ...x, [k]: val }))

    async function submit(e: React.FormEvent) {
        e.preventDefault()
        setBusy(true)
        setError("")
        try {
            const images = startPhotos && (await sendPhotos(photos, "/api/admin/catalog/photos", fetch)).map((p) => p.key)
            const err = await onSubmit(images ? { ...v, images } : v)
            if (err) setError(err)
        } catch (e) {
            setError(e instanceof Error && e.message ? e.message : "Failed to save")
        }
        setBusy(false)
    }

    return (
        <form onSubmit={submit} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
                <L label="Name *">
                    <input required value={v.name} onChange={(e) => set("name", e.target.value)} className={inputClass} />
                </L>
                <L label="Name (Arabic)">
                    <input dir="rtl" value={v.nameAr} onChange={(e) => set("nameAr", e.target.value)} className={inputClass} />
                </L>
                <L label="Category *">
                    <CategorySelect categories={categories} value={v.categoryId} onChange={(x) => set("categoryId", x)} />
                </L>
                <L label="Sold by *">
                    <select value={v.unit} onChange={(e) => setV((x) => ({ ...x, unit: e.target.value, compareUnit: "" }))} className={inputClass}>
                        {unitOptions(units, v.unit).map((u) => (
                            <option key={u.value} value={u.value}>
                                {u.label}
                            </option>
                        ))}
                    </select>
                </L>
                <L label="Compare shops by">
                    <select value={v.compareUnit} onChange={(e) => set("compareUnit", e.target.value)} className={inputClass}>
                        <option value="">The unit sold</option>
                        {comparable.map((u) => (
                            <option key={u.code} value={u.code}>
                                {u.name}
                            </option>
                        ))}
                    </select>
                </L>
                <L label="Brand">
                    <input value={v.brand} onChange={(e) => set("brand", e.target.value)} className={inputClass} />
                </L>
                <L label="Description">
                    <input value={v.description} onChange={(e) => set("description", e.target.value)} className={inputClass} />
                </L>
            </div>
            {startPhotos && (
                <div className="space-y-1">
                    <span className="block text-xs font-medium text-zinc-600">Photos</span>
                    <PhotosField photos={photos} onChange={setPhotos} disabled={busy} hint="Shown for every shop that sells this item and has no photo of its own." />
                </div>
            )}
            {hint && <p className="text-xs text-zinc-400">{hint}</p>}
            {error && (
                <div role="alert" className="rounded-lg bg-red-50 border border-red-100 px-3.5 py-2 text-sm text-red-600">
                    {error}
                </div>
            )}
            <div className="flex items-center gap-3">
                <button
                    type="submit"
                    disabled={busy || !v.categoryId}
                    className="h-9 px-4 rounded-lg bg-zinc-900 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-40"
                >
                    {busy ? "Saving..." : submitLabel}
                </button>
                <button type="button" onClick={onCancel} className="text-sm text-zinc-500 hover:text-zinc-900">
                    Cancel
                </button>
            </div>
        </form>
    )
}

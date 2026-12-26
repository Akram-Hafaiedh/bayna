"use client"
// components/shop/InlineEdit.tsx
// Edit one number (price, cost or stock) in place, in the products table. Enter saves, Escape cancels.
// It sends only that field, so it needs only that field's permission (product.price.edit or
// product.stock.edit); the server checks it again.
import { useState } from "react"
import { useRouter } from "next/navigation"
import { useToast } from "@/components/ui/Toast"
import { shopFetch } from "@/lib/shops/shop-fetch"

type Field = "price" | "costPrice" | "stock"

type Props = {
    productId: string
    field: Field
    /** The current value as shown: a price string like "12.500" or a whole number; null = not set */
    value: string | number | null
    canEdit: boolean
    /** What to show when not editing */
    children: React.ReactNode
    /** Stretch to the container's width (the panel's field boxes); tables leave it off */
    fill?: boolean
}

const LABELS: Record<Field, { title: string; aria: string; done: (v: string) => string }> = {
    price: { title: "Edit price", aria: "New price in TND", done: (v) => `Price set to ${v} TND` },
    costPrice: { title: "Edit cost price", aria: "New cost price in TND", done: (v) => `Cost set to ${v} TND` },
    stock: { title: "Edit stock", aria: "New stock", done: (v) => `Stock set to ${v}` },
}

export default function InlineEdit({ productId, field, value, canEdit, children, fill = false }: Props) {
    const router = useRouter()
    const toast = useToast()
    const [editing, setEditing] = useState(false)
    const [draft, setDraft] = useState(String(value ?? ""))
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState("")
    const label = LABELS[field]
    const isDecimal = field !== "stock"

    if (!canEdit) return <>{children}</>

    function open() {
        setDraft(isDecimal ? (value === null || value === "" ? "" : Number(value).toFixed(3)) : String(value ?? 0))
        setError("")
        setEditing(true)
    }

    async function save() {
        const next = draft === "" ? null : draft
        const unchanged = next !== null && Number(next) === Number(value ?? NaN)
        if (unchanged) {
            setEditing(false)
            return
        }
        setSaving(true)
        setError("")
        try {
            const res = await shopFetch(`/api/shop/products/${productId}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ [field]: next }),
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) {
                setError(data.error || "Could not save")
                return
            }
            setEditing(false)
            toast.success(next === null ? `${label.title.replace("Edit ", "")} cleared` : label.done(Number(next).toFixed(isDecimal ? 3 : 0)))
            router.refresh()
        } catch {
            setError("Something went wrong")
        } finally {
            setSaving(false)
        }
    }

    if (!editing) {
        return (
            <button
                type="button"
                onClick={open}
                title={label.title}
                className={`group inline-flex items-baseline gap-1 rounded text-left hover:bg-[#F4F1EA] -mx-1 px-1 ${fill ? "w-full" : ""}`}
            >
                <span className={fill ? "flex w-full min-w-0" : undefined}>{children}</span>
            </button>
        )
    }

    return (
        <div className={fill ? "w-full" : "min-w-28"}>
            <input
                autoFocus
                type="number"
                inputMode={isDecimal ? "decimal" : "numeric"}
                step={isDecimal ? "0.001" : "1"}
                min={isDecimal ? "0" : "0"}
                value={draft}
                disabled={saving}
                aria-label={label.aria}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === "Enter") save()
                    if (e.key === "Escape") setEditing(false)
                }}
                className={`h-8 rounded-md border border-[#D3CCBB] bg-white px-2 font-mono text-sm text-[#0A2A30] focus:outline-none focus:ring-2 focus:ring-[#0E4F57]/30 ${fill ? "w-full" : "w-28"}`}
            />
            <div className="mt-1 flex items-center gap-2 text-xs">
                <button type="button" onClick={save} disabled={saving} className="font-medium text-[#0A2A30] hover:underline disabled:opacity-50">
                    {saving ? "Saving..." : "Save"}
                </button>
                <button type="button" onClick={() => setEditing(false)} disabled={saving} className="text-[#5B6D6B] hover:text-[#0A2A30]">
                    Cancel
                </button>
            </div>
            {error && <p className="mt-1 max-w-48 text-xs text-[#A3231B]">{error}</p>}
        </div>
    )
}

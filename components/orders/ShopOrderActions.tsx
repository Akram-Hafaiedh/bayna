"use client"
// components/orders/ShopOrderActions.tsx
// The buttons a shop person sees on an order slice, limited to what their role allows.
// Accepting asks which warehouse the stock comes from; declining and cancelling take an
// optional note the buyer will see in the timeline.
import { useState } from "react"
import { useRouter } from "next/navigation"
import { shopFetch } from "@/lib/shops/shop-fetch"
import { useConfirm } from "@/components/ui/ConfirmDialog"
import { useToast } from "@/components/ui/Toast"

type Action = { action: string; label: string }
type Warehouse = { publicWarehouseId: string; name: string; isDefault: boolean }

export default function ShopOrderActions({
    publicShopId,
    sliceId,
    actions,
    warehouses,
}: {
    publicShopId: string
    sliceId: string
    actions: Action[]
    warehouses: Warehouse[]
}) {
    const router = useRouter()
    const confirm = useConfirm()
    const toast = useToast()
    const [busy, setBusy] = useState<string | null>(null)
    const [error, setError] = useState("")
    const [note, setNote] = useState("")
    const [warehouseId, setWarehouseId] = useState(
        () => warehouses.find((w) => w.isDefault)?.publicWarehouseId ?? warehouses[0]?.publicWarehouseId ?? ""
    )

    if (actions.length === 0) return null

    const needsNote = actions.some((a) => a.action === "decline" || a.action === "cancel")
    const needsWarehouse = actions.some((a) => a.action === "accept")

    async function act(action: string) {
        if (busy) return
        if (action === "cancel") {
            const ok = await confirm({
                title: "Cancel this order?",
                message: "The stock it took is put back and the customer is told.",
                confirmLabel: "Cancel order",
                tone: "danger",
            })
            if (!ok) return
        }
        setBusy(action)
        setError("")
        try {
            const res = await shopFetch(`/api/shop/orders/${sliceId}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    action,
                    ...(action === "accept" && warehouseId ? { warehouseId } : {}),
                    ...(note.trim() ? { note: note.trim() } : {}),
                }),
            })
            const json = await res.json().catch(() => ({}))
            if (!res.ok) {
                setError(json.error || "Could not update the order")
            } else {
                setNote("")
                toast.success("Order updated")
                router.refresh()
            }
        } catch {
            setError("Could not update the order")
        } finally {
            setBusy(null)
        }
    }

    return (
        <section className="rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-zinc-900">Actions</h2>

            {needsWarehouse && warehouses.length > 0 && (
                <label className="mt-3 block text-xs font-medium text-zinc-600">
                    Stock comes from
                    <select
                        value={warehouseId}
                        onChange={(e) => setWarehouseId(e.target.value)}
                        className="mt-1 h-9 w-full rounded-lg border border-zinc-300 px-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                    >
                        {warehouses.map((w) => (
                            <option key={w.publicWarehouseId} value={w.publicWarehouseId}>
                                {w.name}
                                {w.isDefault ? " (default)" : ""}
                            </option>
                        ))}
                    </select>
                </label>
            )}

            {needsNote && (
                <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Note for the customer (optional)"
                    className="mt-3 h-9 w-full rounded-lg border border-zinc-300 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
            )}

            <div className="mt-4 flex flex-wrap gap-2">
                {actions.map((a) => {
                    const danger = a.action === "decline" || a.action === "cancel"
                    const primary = a.action === "accept"
                    return (
                        <button
                            key={a.action + a.label}
                            type="button"
                            disabled={busy !== null || (a.action === "accept" && needsWarehouse && warehouses.length > 0 && !warehouseId)}
                            onClick={() => void act(a.action)}
                            className={
                                primary
                                    ? "rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                                    : danger
                                      ? "rounded-lg border border-red-200 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                                      : "rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
                            }
                        >
                            {busy === a.action ? "Working…" : a.label}
                        </button>
                    )
                })}
            </div>

            {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
        </section>
    )
}


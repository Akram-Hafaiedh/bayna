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
    bare = false,
}: {
    publicShopId: string
    sliceId: string
    actions: Action[]
    warehouses: Warehouse[]
    /** Inside the side panel: no card and no heading of its own */
    bare?: boolean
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
        <section aria-label="Actions" className={bare ? "" : "rounded-[14px] border border-[#DAD4C6] bg-white p-5"}>
            {!bare && <h2 className="mb-3 text-sm font-semibold text-[#0A2A30]">Actions</h2>}

            {needsWarehouse && warehouses.length > 0 && (
                <label className="mb-3 block text-[12.5px] font-semibold text-[#5B6D6B]">
                    Stock comes from
                    <select
                        value={warehouseId}
                        onChange={(e) => setWarehouseId(e.target.value)}
                        className="mt-1 h-[38px] w-full rounded-lg border border-[#D3CCBB] bg-white px-2 text-sm font-medium text-[#0A2A30] focus:outline-none focus:ring-2 focus:ring-[#0E4F57]/30"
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
                    aria-label="Note for the customer (optional)"
                    className="mb-3 h-[38px] w-full rounded-lg border border-[#D3CCBB] bg-white px-3 text-sm text-[#0A2A30] placeholder:text-[#8A9794] focus:outline-none focus:ring-2 focus:ring-[#0E4F57]/30"
                />
            )}

            <div className="flex flex-wrap gap-2">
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
                                    ? "h-11 flex-1 whitespace-nowrap rounded-[10px] border border-[#0E4F57] bg-[#0E4F57] px-[18px] text-sm font-semibold text-white hover:bg-[#0b3f45] disabled:opacity-50"
                                    : danger
                                      ? "h-11 flex-1 whitespace-nowrap rounded-[10px] border border-[#D3CCBB] bg-white px-[18px] text-sm font-semibold text-[#A3231B] hover:bg-[#FCE8E6] disabled:opacity-50"
                                      : "h-11 flex-1 whitespace-nowrap rounded-[10px] border border-[#D3CCBB] bg-white px-[18px] text-sm font-semibold text-[#0A2A30] hover:bg-[#F4F1EA] disabled:opacity-50"
                            }
                        >
                            {busy === a.action ? "Working…" : a.label}
                        </button>
                    )
                })}
            </div>

            {error && <p role="alert" className="mt-3 rounded-lg bg-[#FCE8E6] px-3 py-2 text-sm text-[#A3231B]">{error}</p>}
        </section>
    )
}


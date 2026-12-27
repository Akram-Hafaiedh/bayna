"use client"
// components/inventory/InventoryTable.tsx
// Every product with its quantity in each warehouse. "Manage" opens the dialog to receive, adjust, count,
// transfer or set the reorder point.
import { useState } from "react"
import { useUnits } from "@/components/units/UnitsProvider"
import { unitLabel } from "@/lib/catalogue/units"
import { formatQty } from "@/lib/shared/quantity"
import { stockState } from "@/lib/inventory/stock-rules"
import type { InventoryItem } from "@/lib/inventory/inventory-view"
import StockDialog, { type DialogWarehouse } from "./StockDialog"

const STATE_PILL = {
    out: "bg-[#FCE8E6] text-[#A3231B]",
    low: "bg-[#FFF1D6] text-[#7A4A00]",
    ok: "",
} as const
const STATE_LABEL = { out: "Out", low: "Low", ok: "" } as const

function Pill({ state }: { state: keyof typeof STATE_PILL }) {
    if (!STATE_PILL[state]) return null
    return (
        <span className={`ml-2 inline-flex h-6 items-center rounded-full px-2.5 text-[12px] font-semibold ${STATE_PILL[state]}`}>
            {STATE_LABEL[state]}
        </span>
    )
}

export default function InventoryTable({
    items,
    warehouses,
    selectedWarehouseId,
    canAdjust,
    canTransfer,
}: {
    items: InventoryItem[]
    warehouses: DialogWarehouse[]
    selectedWarehouseId: string | null
    canAdjust: boolean
    canTransfer: boolean
}) {
    const units = useUnits()
    const [open, setOpen] = useState<InventoryItem | null>(null)
    const shown = selectedWarehouseId ? warehouses.filter((w) => w.id === selectedWarehouseId) : warehouses
    const canManage = canAdjust || (canTransfer && warehouses.length > 1)
    const startId = selectedWarehouseId ?? warehouses.find((w) => w.isDefault)?.id ?? warehouses[0]?.id ?? ""
    // The dialog shows the row as it is now, so a refresh after saving updates it
    const current = open ? (items.find((i) => i.id === open.id) ?? open) : null

    return (
        <>
            <div className="overflow-x-auto rounded-[14px] border border-[#DAD4C6] bg-white">
                <table className="w-full border-collapse text-left text-[14px]">
                    <thead>
                        <tr className="border-b border-[#DAD4C6]">
                            <th scope="col" className="px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5B6D6B]">Product</th>
                            {shown.map((w) => (
                                <th key={w.id} scope="col" className="px-5 py-2.5 text-right text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5B6D6B] whitespace-nowrap">
                                    {w.name}{w.isDefault && <span className="ml-1 font-normal normal-case tracking-normal text-[#8A9794]">default</span>}
                                </th>
                            ))}
                            {!selectedWarehouseId && <th scope="col" className="px-5 py-2.5 text-right text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5B6D6B]">Total</th>}
                            {canManage && <th scope="col" className="px-5 py-2.5"><span className="sr-only">Actions</span></th>}
                        </tr>
                    </thead>
                    <tbody>
                        {items.map((p) => (
                            <tr key={p.id} className="border-b border-[#F4F1EA] transition-colors last:border-b-0 hover:bg-[#FBFAF6]">
                                <td className="px-5 py-3.5">
                                    <p className="font-semibold text-[#0A2A30]">{p.name}</p>
                                    <p className="mt-0.5 text-[13px] text-[#5B6D6B]">
                                        {[p.brand, p.sku, unitLabel(units, p.unit)].filter(Boolean).join(" · ")}
                                    </p>
                                </td>
                                {shown.map((w) => {
                                    const level = p.levels[w.id]
                                    const q = level?.quantity ?? 0
                                    const st = stockState(q, level?.reorderPoint ?? null)
                                    return (
                                        <td key={w.id} className="px-5 py-3.5 text-right font-mono text-[14px] tabular-nums text-[#0A2A30] whitespace-nowrap">
                                            {q}<Pill state={st} />
                                        </td>
                                    )
                                })}
                                {!selectedWarehouseId && <td className="px-5 py-3.5 text-right font-mono text-[14px] font-medium tabular-nums text-[#0A2A30]">{formatQty(p.total)}</td>}
                                {canManage && (
                                    <td className="px-5 py-3.5 text-right">
                                        <button
                                            type="button"
                                            onClick={() => setOpen(p)}
                                            className="inline-flex h-9 items-center rounded-[10px] border border-[#D3CCBB] bg-white px-3.5 text-[13px] font-semibold text-[#0A2A30] transition-colors hover:border-[#0E4F57] hover:text-[#0E4F57]"
                                        >
                                            Manage
                                        </button>
                                    </td>
                                )}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {current && (
                <StockDialog
                    key={current.id}
                    item={current}
                    warehouses={warehouses}
                    startWarehouseId={startId}
                    canAdjust={canAdjust}
                    canTransfer={canTransfer}
                    onClose={() => setOpen(null)}
                />
            )}
        </>
    )
}

import { Suspense } from "react"
import { formatQty } from "@/lib/shared/quantity"
import Link from "next/link"
import { requireShopPage } from "@/lib/shops/shop-auth"
import { shopPath } from "@/lib/shops/shop-paths"
import { shopCan } from "@/lib/access/page"
import { listWarehouses, listMovements, type MovementRow } from "@/lib/inventory/warehouses"
import { listInventory, inventoryCounts, stockValueAtPriceHt } from "@/lib/inventory/inventory-view"
import { buildInventoryHref, hasInventoryFilters, INVENTORY_PAGE_SIZES, parseInventoryQuery } from "@/lib/inventory/inventory-query"
import { isMovementType, MOVEMENT_LABEL } from "@/lib/inventory/stock-rules"
import { isReasonCode, REASON_LABEL } from "@/lib/inventory/stock-reasons"
import { timeAgo } from "@/lib/shared/time-ago"
import { formatMoney } from "@/lib/money"
import InventoryTable from "@/components/inventory/InventoryTable"
import EnsureWarehouse from "@/components/inventory/EnsureWarehouse"
import Pager from "@/components/ui/Pager"

type Params = Promise<{ publicShopId: string }>
type SearchParams = Promise<Record<string, string | string[] | undefined>>

export default function InventoryPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
    return (
        <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-zinc-200" />}>
            <Content params={params} searchParams={searchParams} />
        </Suspense>
    )
}

const inputClass = "h-11 rounded-[10px] border border-[#D3CCBB] bg-white px-3.5 text-[14px] text-[#0A2A30] focus:outline-none focus:ring-2 focus:ring-[#0E4F57]/30 focus:border-[#0E4F57]"
const btnClass = "inline-flex h-11 items-center justify-center gap-2 rounded-[10px] border border-[#D3CCBB] bg-white px-4 text-[14px] font-semibold text-[#0A2A30] hover:border-[#0E4F57]"

function StatCard({ value, label, tone }: { value: string; label: string; tone?: string }) {
    return (
        <section className="min-w-[180px] flex-1 rounded-[14px] border border-[#DAD4C6] bg-white px-5 py-[18px]">
            <div className={`font-mono text-[32px] font-medium leading-none ${tone ?? "text-[#0A2A30]"}`}>{value}</div>
            <div className="mt-1.5 text-[14px] text-[#5B6D6B]">{label}</div>
        </section>
    )
}

function movementLine(m: MovementRow): string {
    const parts: string[] = []
    if (m.by) parts.push(m.by.name)
    parts.push(m.reasonCode && isReasonCode(m.reasonCode) ? REASON_LABEL[m.reasonCode] : isMovementType(m.type) ? MOVEMENT_LABEL[m.type] : m.type)
    parts.push(m.warehouse.name)
    parts.push(timeAgo(m.createdAt))
    return parts.join(" · ")
}

async function Content({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
    const { publicShopId } = await params
    const shop = await requireShopPage(publicShopId)
    if (shop.status !== "ACTIVE") {
        return <Notice>Inventory is available once an admin approves your shop.</Notice>
    }
    const base = shopPath(publicShopId, "inventory")
    const query = parseInventoryQuery(await searchParams)

    const warehouses = await listWarehouses(shop.id)
    if (warehouses.length === 0) return <EnsureWarehouse />
    // A warehouse that is not one of this shop's live ones is ignored rather than trusted
    const picked = warehouses.find((w) => w.id === query.warehouseId)?.id ?? null
    const q = { ...query, warehouseId: picked }

    const [result, counts, value, recent, perms] = await Promise.all([
        listInventory(shop.id, q),
        inventoryCounts(shop.id),
        stockValueAtPriceHt(shop.id),
        listMovements(shop.id, { warehouseId: null, productId: null, type: null, reasonCode: null, from: null, to: null, page: 1, pageSize: 6 }),
        shopCan(shop.id, ["inventory.adjustment.create", "inventory.transfer.create"] as const),
    ])

    if (counts.products === 0) {
        return (
            <div className="rounded-[14px] border border-dashed border-[#DAD4C6] bg-white p-10 text-center">
                <p className="font-semibold text-[#0A2A30]">No products yet</p>
                <p className="mt-1 text-[14px] text-[#5B6D6B]">Add products first, then manage their stock here.</p>
                <Link href={shopPath(publicShopId, "products/new")} className="mt-4 inline-flex h-11 items-center rounded-[10px] bg-[#0E4F57] px-4 text-[14px] font-semibold text-white hover:bg-[#0C454D]">
                    Add your first product
                </Link>
            </div>
        )
    }

    const healthy = Math.max(0, counts.products - counts.out - counts.low)

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.02em] text-[#0A2A30]">Inventory</h1>
                <p className="mt-2 max-w-[62ch] text-[15px] leading-relaxed text-[#5B6D6B]">
                    Counts per product in this shop. Anything under its reorder level is flagged.
                </p>
            </div>
            <div className="flex flex-wrap gap-5">
                <StatCard value={String(counts.out)} label="Out of stock" tone="text-[#A3231B]" />
                <StatCard value={String(counts.low)} label="Below reorder level" tone="text-[#7A4A00]" />
                <StatCard value={String(healthy)} label="Healthy" tone="text-[#0E5C34]" />
                <StatCard value={formatMoney(value, false)} label="Stock value at price HT" />
            </div>

            {/* A plain GET form: the filters live in the address, no script needed */}
            <form method="get" action={base} className="flex flex-wrap items-center gap-2">
                <input type="search" name="q" defaultValue={q.q} placeholder="Search name, brand or SKU" aria-label="Search products" className={`${inputClass} w-full sm:w-72`} />
                {warehouses.length > 1 && (
                    <select name="warehouse" defaultValue={picked ?? ""} aria-label="Warehouse" className={inputClass}>
                        <option value="">All warehouses</option>
                        {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                    </select>
                )}
                <select name="stock" defaultValue={q.stock} aria-label="Stock level" className={inputClass}>
                    <option value="all">Any stock</option>
                    <option value="low">Low stock</option>
                    <option value="out">Out of stock</option>
                </select>
                <button type="submit" className={btnClass}>Filter</button>
                {hasInventoryFilters(q) && <Link href={base} className="px-2 text-[14px] font-semibold text-[#0A3A41] underline">Clear</Link>}
            </form>

            {q.stock === "low" && (
                <p className="text-[13px] text-[#5B6D6B]">Low means at or below the reorder point you set for a product in a warehouse (open Manage, then Low-stock alert).</p>
            )}

            <div className="flex flex-wrap items-start gap-6">
                <div className="min-w-0 flex-[2_1_620px]">
                    {result.total === 0 ? (
                        <div className="rounded-[14px] border border-[#DAD4C6] bg-white p-10 text-center">
                            <p className="font-semibold text-[#0A2A30]">No product matches</p>
                            <p className="mt-1 text-[14px] text-[#5B6D6B]">Try a different search or clear the filters.</p>
                        </div>
                    ) : (
                        <>
                            <InventoryTable
                                items={result.items}
                                warehouses={warehouses.map((w) => ({ id: w.id, name: w.name, isDefault: w.isDefault }))}
                                selectedWarehouseId={picked}
                                canAdjust={perms["inventory.adjustment.create"]}
                                canTransfer={perms["inventory.transfer.create"]}
                            />
                            <div className="mt-4">
                                <Pager
                                    page={result.page} pageCount={result.pageCount} total={result.total}
                                    pageSize={result.pageSize} pageSizes={INVENTORY_PAGE_SIZES}
                                    pageHref={(p) => buildInventoryHref(base, q, { page: p })}
                                    sizeHref={(n) => buildInventoryHref(base, q, { pageSize: n })}
                                />
                            </div>
                        </>
                    )}
                </div>

                <section className="min-w-0 flex-1 basis-80 rounded-[14px] border border-[#DAD4C6] bg-white p-5">
                    <div className="flex items-center justify-between">
                        <h2 className="text-[17px] font-semibold text-[#0A2A30]">Recent movements</h2>
                        <Link href={`${base}/history`} className="inline-flex min-h-11 items-center text-[14px] font-semibold text-[#0A3A41]">All</Link>
                    </div>
                    {recent.items.length === 0 ? (
                        <p className="border-t border-[#F4F1EA] py-6 text-[14px] text-[#5B6D6B]">No stock movements yet.</p>
                    ) : (
                        recent.items.map((m) => (
                            <div key={m.id} className="flex items-baseline gap-3 border-t border-[#F4F1EA] py-3">
                                <span className={`w-12 shrink-0 font-mono text-[14px] font-medium tabular-nums ${m.quantity > 0 ? "text-[#0E5C34]" : "text-[#A3231B]"}`}>
                                    {m.quantity > 0 ? `+${formatQty(m.quantity)}` : `−${formatQty(Math.abs(m.quantity))}`}
                                </span>
                                <div className="min-w-0 flex-1">
                                    <div className="truncate text-[14px] font-semibold text-[#0A2A30]">{m.product.name}</div>
                                    <div className="truncate text-[13px] text-[#5B6D6B]">{movementLine(m)}</div>
                                </div>
                            </div>
                        ))
                    )}
                </section>
            </div>
        </div>
    )
}

function Notice({ children }: { children: React.ReactNode }) {
    return <div className="rounded-lg border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-800">{children}</div>
}

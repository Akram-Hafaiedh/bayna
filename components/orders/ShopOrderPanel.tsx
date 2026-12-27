// components/orders/ShopOrderPanel.tsx
// The 400px side panel of the orders board: one order's lines, totals, answer buttons and timeline.
// Opens via ?order=. The full page keeps the delivery details and is one link away.
import Link from "next/link"
import type { OrderPanelData } from "@/lib/orders/shop-orders"
import { expiryLabel } from "@/lib/orders/order-filters"
import { formatAmount } from "@/lib/money"
import { getUnits } from "@/lib/catalogue/unit-store"
import { packText, unitLabel } from "@/lib/catalogue/units"
import { formatQty } from "@/lib/shared/quantity"
import ShopOrderActions from "./ShopOrderActions"
import ShopOrderStatusPill, { SHOP_ORDER_LABEL } from "./ShopOrderStatusPill"

const TH = "h-7 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#5B6D6B]"
const ACTOR: Record<string, string> = { BUYER: "Buyer", SHOP: "Shop", PLATFORM: "Bayna", SYSTEM: "System" }

const when = new Intl.DateTimeFormat("en-GB", {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Tunis",
})

export default async function ShopOrderPanel({
    order,
    publicShopId,
    orderHref,
    actions,
    warehouses,
    showStock,
}: {
    order: OrderPanelData
    publicShopId: string
    orderHref: string
    actions: { action: string; label: string }[]
    warehouses: { publicWarehouseId: string; name: string; isDefault: boolean }[]
    /** Stock on hand is only shown to people who may work with stock */
    showStock: boolean
}) {
    const units = await getUnits()
    const waiting = order.status === "REQUESTED"
    const isShort = (i: OrderPanelData["items"][number]) => showStock && waiting && i.inStock !== null && i.inStock < i.stockNeeded
    const short = order.items.filter(isShort)
    const notices = [
        ...(waiting && order.expiresAt ? [order.lapsed ? "The time to answer has passed" : expiryLabel(order.expiresAt, new Date())] : []),
        ...short.map((i) => `${i.name}: ${formatQty(i.stockNeeded)} asked, ${formatQty(i.inStock ?? 0)} in stock`),
    ]

    return (
        <aside
            aria-label={`Order ${order.number}`}
            className="flex w-full max-w-full basis-full flex-col gap-3.5 border-l border-[#DAD4C6] bg-[#FBFAF6] p-5 min-[1100px]:w-[400px] min-[1100px]:max-w-[400px] min-[1100px]:shrink-0 min-[1100px]:basis-auto"
        >
            <div className="flex items-start justify-between gap-2.5">
                <div className="min-w-0">
                    <h2 className="font-mono text-lg font-medium text-[#0A2A30]">#{order.number}</h2>
                    <p className="mt-0.5 text-[13px] text-[#5B6D6B]">
                        {order.buyer} · <a href={`tel:${order.phone}`} className="hover:text-[#0A2A30] hover:underline">{order.phone}</a>
                    </p>
                    <p className="text-[13px] text-[#5B6D6B]">
                        {order.fulfilment === "DELIVERY" ? `Delivery${order.deliverTo ? ` to ${order.deliverTo}` : ""}` : "Pickup"}
                    </p>
                </div>
                <ShopOrderStatusPill status={order.status} lapsed={order.lapsed} />
            </div>

            {notices.length > 0 && (
                <ul className="space-y-0.5 rounded-lg bg-[#FFF1D6] px-3 py-2.5 text-[13px] leading-relaxed text-[#7A4A00]">
                    {notices.map((n) => (
                        <li key={n}>{n}</li>
                    ))}
                </ul>
            )}

            <table className="w-full border-collapse text-[13.5px] text-[#0A2A30]">
                <thead>
                    <tr className="border-b border-[#DAD4C6]">
                        <th scope="col" className={`${TH} text-left`}>Item</th>
                        <th scope="col" className={`${TH} text-right`}>Qty</th>
                        <th scope="col" className={`${TH} text-right`}>TTC</th>
                    </tr>
                </thead>
                <tbody>
                    {order.items.map((i) => (
                        <tr key={i.id} className="border-b border-[#EFEADD] last:border-b-0">
                            <td className="py-2 pr-3">
                                {i.name}
                                <span className="block text-[12.5px] text-[#5B6D6B]">{i.pack ? packText(units, i.pack, i.unit, "en") : unitLabel(units, i.unit)}</span>
                            </td>
                            <td className={`py-2 text-right font-mono ${isShort(i) ? "font-semibold text-[#A3231B]" : ""}`}>{formatQty(i.quantity)}</td>
                            <td className="whitespace-nowrap py-2 pl-3 text-right font-mono">{formatAmount(i.totalTtc)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>

            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 border-t-2 border-[#0A2A30] pt-2.5 text-sm text-[#0A2A30]">
                <dt className="text-[#5B6D6B]">Total HT</dt>
                <dd className="text-right font-mono">{formatAmount(order.subtotalHt)}</dd>
                <dt className="text-[#5B6D6B]">Tax</dt>
                <dd className="text-right font-mono">{formatAmount(order.taxTotal)}</dd>
                {order.fulfilment === "DELIVERY" && (
                    <>
                        <dt className="text-[#5B6D6B]">Delivery fee</dt>
                        <dd className="text-right font-mono">{formatAmount(order.deliveryFee)}</dd>
                    </>
                )}
                <dt className="font-bold">Total TTC</dt>
                <dd className="text-right font-mono text-[17px] font-bold">{formatAmount(order.totalTtc)} DT</dd>
            </dl>

            {order.note && <p className="text-[13px] leading-normal text-[#5B6D6B]">Buyer&apos;s note: {order.note}</p>}

            {/* The key resets the note and the chosen warehouse when another order opens or this one moves on */}
            <ShopOrderActions
                key={`${order.id}-${order.status}`}
                bare
                publicShopId={publicShopId}
                sliceId={order.id}
                actions={actions}
                warehouses={warehouses}
            />

            <ol className="text-[13px] text-[#0A2A30]">
                {order.history.map((h) => (
                    <li key={h.id} className="flex gap-3 border-t border-[#DAD4C6] py-[7px]">
                        <time dateTime={h.createdAt.toISOString()} className="w-[100px] shrink-0 font-mono text-[12px] leading-5 text-[#5B6D6B]">
                            {when.format(h.createdAt)}
                        </time>
                        <span>
                            {SHOP_ORDER_LABEL[h.toStatus]} · {ACTOR[h.actor] ?? h.actor}
                            {h.note ? `: ${h.note}` : ""}
                        </span>
                    </li>
                ))}
            </ol>

            <Link
                href={orderHref}
                className="mt-auto inline-flex h-11 items-center justify-center rounded-[10px] border border-[#D3CCBB] bg-white px-[18px] text-sm font-semibold text-[#0A2A30] hover:bg-[#F4F1EA]"
            >
                Open full order
            </Link>
        </aside>
    )
}

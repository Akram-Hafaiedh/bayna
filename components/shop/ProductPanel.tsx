"use client"
// components/shop/ProductPanel.tsx
// The 400px side panel of the products board: one product's price, stock per
// warehouse, the price-review banner and the storefront switch. Opens via ?product=.
import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import type { ProductPanelData } from "@/lib/shops/shop-products"
import { useUnits } from "@/components/units/UnitsProvider"
import { pricePerContent, soldByEn, unitLabel } from "@/lib/catalogue/units"
import { formatQty } from "@/lib/shared/quantity"
import { formatMargin, marginPercent } from "@/lib/products/margin"
import { shopFetch } from "@/lib/shops/shop-fetch"
import { useToast } from "@/components/ui/Toast"
import ConfirmPriceButton from "./ConfirmPriceButton"
import InlineEdit from "./InlineEdit"

const nf = new Intl.NumberFormat("fr-TN", { minimumFractionDigits: 3, maximumFractionDigits: 3 })
const num = (n: number | string) => nf.format(Number(n)).replace(/[\u00A0\u202F]/g, " ")

const STATUS_PILL: Record<string, { label: string; cls: string }> = {
    ACTIVE: { label: "Live", cls: "bg-[#E1F4E8] text-[#0E5C34]" },
    DRAFT: { label: "Draft", cls: "bg-[#EFEADD] text-[#5B6D6B]" },
    HIDDEN: { label: "Hidden", cls: "bg-[#EFEADD] text-[#5B6D6B]" },
    BLOCKED: { label: "Blocked", cls: "bg-[#FCE8E6] text-[#A3231B]" },
}

function StorefrontSwitch({ productId, shown, canEdit }: { productId: string; shown: boolean; canEdit: boolean }) {
    const router = useRouter()
    const toast = useToast()
    const [busy, setBusy] = useState(false)

    async function toggle() {
        setBusy(true)
        try {
            const res = await shopFetch(`/api/shop/products/${productId}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status: shown ? "HIDDEN" : "ACTIVE" }),
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) {
                toast.error(data.error || "Could not update")
                return
            }
            toast.success(shown ? "Removed from the storefront" : "Back on the storefront")
            router.refresh()
        } catch {
            toast.error("Something went wrong")
        } finally {
            setBusy(false)
        }
    }

    return (
        <button
            type="button"
            role="switch"
            aria-checked={shown}
            disabled={!canEdit || busy}
            onClick={toggle}
            className={`flex h-[22px] w-10 items-center justify-end rounded-full p-[3px] transition ${shown ? "bg-[#0E4F57]" : "bg-[#DAD4C6]"} ${canEdit ? "cursor-pointer" : "cursor-not-allowed opacity-60"}`}
        >
            <span className={`h-4 w-4 rounded-full bg-white transition ${shown ? "" : "translate-x-[-18px]"}`} />
        </button>
    )
}

export default function ProductPanel({
    product,
    shopBase,
    canEditPrice,
    canEditCost,
    canEditStock,
    canEditListing,
    canEditDetails,
    stockPerWarehouse,
}: {
    product: ProductPanelData
    /** the shop's address, "/shop/<publicShopId>" */
    shopBase: string
    canEditPrice: boolean
    /** The cost, and the details and photos, are the company's: they need a company role */
    canEditCost: boolean
    canEditDetails: boolean
    canEditStock: boolean
    canEditListing: boolean
    stockPerWarehouse: boolean
}) {
    const units = useUnits()
    const each = pricePerContent(units, product, Number(product.priceTtc))
    const pill = product.status === "ACTIVE" && product.stock <= 0
        ? { label: "Out of stock", cls: "bg-[#FCE8E6] text-[#A3231B]" }
        : STATUS_PILL[product.status]
    const sub = [product.sku, product.category?.name, soldByEn(units, product)].filter(Boolean).join(" · ")
    const shown = product.status === "ACTIVE"
    const taxNames = product.taxes.map((t) => t.name)
    const taxLabel = taxNames.length === 0 ? "" : taxNames.join(" + ").length <= 42 ? `, ${taxNames.join(" + ")}` : `, ${taxNames.length} taxes`
    const margin = formatMargin(product.costPrice, product.price)
    const marginPct = marginPercent(product.costPrice, product.price)

    return (
        <aside className="flex w-full max-w-full basis-full flex-col gap-3.5 border-l border-[#DAD4C6] bg-[#FBFAF6] p-5 min-[1100px]:w-[400px] min-[1100px]:max-w-[400px] min-[1100px]:shrink-0 min-[1100px]:basis-auto">
            <div className="flex items-start justify-between gap-2.5">
                <div className="min-w-0">
                    <div className="text-lg font-bold leading-snug text-[#0A2A30]">{product.name}</div>
                    <div className="mt-1 font-mono text-[12.5px] text-[#5B6D6B]">{sub}</div>
                </div>
                <span className={`inline-flex h-[22px] shrink-0 items-center rounded-full px-2 text-xs font-semibold ${pill.cls}`}>
                    {pill.label}
                </span>
            </div>

            {product.photo ? (
                <Link href={`${shopBase}/products/${product.id}/edit`} title={canEditDetails ? "Edit photos" : "Open the product"} className="block">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={product.photo} alt="" className="aspect-[3/2] w-full rounded-[10px] border border-[#DAD4C6] bg-white object-cover" />
                    <span className="mt-1.5 block text-[12.5px] text-[#5B6D6B]">
                        {product.ownPhotos === 0 ? canEditDetails ? "Catalogue photo. Add your own on the edit page." : "Catalogue photo" : `${product.ownPhotos} ${product.ownPhotos === 1 ? "photo" : "photos"}`}
                    </span>
                </Link>
            ) : (
                <Link href={`${shopBase}/products/${product.id}/edit`} className="flex h-16 items-center justify-center rounded-[10px] border-[1.5px] border-dashed border-[#D3CCBB] text-[13px] font-semibold text-[#0A3A41] hover:bg-white">
                    {canEditDetails ? "Add photos" : "No photos yet"}
                </Link>
            )}

            {product.needsPriceReview && (
                <div className="rounded-lg bg-[#FFF1D6] px-3 py-2.5 text-[13px] leading-relaxed text-[#7A4A00]">
                    <b>The catalogue unit changed.</b> {product.priceReviewReason ?? "The unit this product is sold by changed."} Your
                    price is {num(product.priceTtc)} DT TTC — confirm it is still right.
                    <div className="mt-2 flex gap-2">
                        <ConfirmPriceButton productId={product.id} className="contents" />
                        <Link
                            href={`${shopBase}/products/${product.id}/edit`}
                            className="inline-flex h-9 items-center rounded-lg border border-[#D3CCBB] bg-white px-3 text-sm font-medium text-[#0A2A30] hover:bg-[#F4F1EA]"
                        >
                            Change price
                        </Link>
                    </div>
                </div>
            )}

            <div className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#5B6D6B]">Price</div>
            <div className="grid grid-cols-2 gap-2.5">
                <label className="flex flex-col gap-1 text-[12.5px] font-semibold text-[#5B6D6B]">
                    Cost HT
                    <InlineEdit productId={product.id} field="costPrice" value={product.costPrice} canEdit={canEditCost} fill>
                        <span className="flex h-[38px] w-full items-center rounded-lg border border-[#D3CCBB] bg-white px-3 font-mono text-sm font-medium text-[#0A2A30]">
                            {product.costPrice === null ? <span className="text-[#8A9794]">—</span> : num(product.costPrice)}
                        </span>
                    </InlineEdit>
                </label>
                <div className="flex flex-col gap-1 text-[12.5px] font-semibold text-[#5B6D6B]">
                    Margin
                    <span className="flex h-[38px] items-center rounded-lg border border-[#D3CCBB] bg-[#FBFAF6] px-3 font-mono text-sm font-medium" style={{ color: marginPct !== null && marginPct < 20 ? "#A3231B" : "#0A2A30" }}>
                        {margin ?? "—"}
                    </span>
                </div>
                <label className="flex flex-col gap-1 text-[12.5px] font-semibold text-[#5B6D6B]">
                    Price HT
                    <InlineEdit productId={product.id} field="price" value={product.price} canEdit={canEditPrice} fill>
                        <span className="flex h-[38px] w-full items-center rounded-lg border border-[#D3CCBB] bg-white px-3 font-mono text-sm font-medium text-[#0A2A30]">
                            {num(product.price)}
                        </span>
                    </InlineEdit>
                </label>
                <div className="flex flex-col gap-1 text-[12.5px] font-semibold text-[#5B6D6B]">
                    Price TTC{taxLabel}
                    <span className="flex h-[38px] items-center rounded-lg border border-[#0E4F57] bg-white px-3 font-mono text-sm font-medium text-[#0A2A30] shadow-[0_0_0_2px_#DCEBEA]">
                        {num(product.priceTtc)}
                    </span>
                </div>
            </div>
            {each && (
                <p className="text-[13px] text-[#5B6D6B]">
                    <span className="font-mono text-[#0A2A30]">{num(each.amount)}</span> DT TTC per {unitLabel(units, each.unit)}
                </p>
            )}
            {product.packs.length > 0 && (
                <table className="w-full border-collapse text-[13.5px]" aria-label="Packs">
                    <tbody>
                        {product.packs.map((k) => (
                            <tr key={k.id} className="h-[34px] border-b border-[#EFEADD] last:border-b-0">
                                <td className="pr-3 text-[#0A2A30]">{k.name} <span className="text-[#5B6D6B]">· {formatQty(k.size)} × {unitLabel(units, product.unit)}</span></td>
                                <td className="whitespace-nowrap text-right font-mono font-semibold text-[#0A2A30]">{num(k.priceTtc)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
            {product.taxState === "UNSET" && (
                <p className="text-[13px] text-[#7A4A00]">
                    Tax is not set — buyers see this product without tax until {canEditCost ? "you choose one on the edit page" : "someone with a company role chooses one"}.
                </p>
            )}

            <div className="mt-1 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#5B6D6B]">Stock</div>
            <table className="w-full border-collapse text-[13.5px]">
                <tbody>
                    {product.levels.map((l, i) => (
                        <tr key={l.warehouse} className={`h-[34px] ${i === product.levels.length - 1 ? "border-b-0" : "border-b border-[#EFEADD]"}`}>
                            <td className="pr-3 text-[#0A2A30]">{l.warehouse}</td>
                            <td className={`pr-3 text-right font-mono font-semibold ${l.quantity <= 0 ? "text-[#A3231B]" : l.reorderPoint !== null && l.quantity <= l.reorderPoint ? "text-[#7A4A00]" : "text-[#0A2A30]"}`}>
                                {formatQty(l.quantity)}
                            </td>
                            <td className="w-14 text-right font-mono text-[#8A9794]">
                                {l.reorderPoint !== null ? `min ${formatQty(l.reorderPoint)}` : ""}
                            </td>
                        </tr>
                    ))}
                    <tr className="h-[34px] border-t border-[#DAD4C6]">
                        <td className="pr-3 font-semibold text-[#0A2A30]">Total</td>
                        <td className="pr-3 text-right font-mono font-bold text-[#0A2A30]">{formatQty(product.stock)}</td>
                        <td />
                    </tr>
                </tbody>
            </table>
            {stockPerWarehouse && canEditStock && (
                <Link href={`${shopBase}/inventory?q=${encodeURIComponent(product.name)}`} className="text-[13px] font-semibold text-[#0A3A41] hover:underline">
                    Adjust stock per warehouse
                </Link>
            )}

            <div className="mt-auto flex items-center justify-between gap-3 border-t border-[#DAD4C6] pt-3 text-sm">
                <span className="text-[#0A2A30]">Shown on the storefront</span>
                <StorefrontSwitch productId={product.id} shown={shown} canEdit={canEditListing && product.status !== "BLOCKED" && product.status !== "DRAFT"} />
            </div>
            <div className="flex gap-2">
                <Link
                    href={`${shopBase}/products/${product.id}/edit`}
                    className="inline-flex h-11 flex-1 items-center justify-center rounded-[10px] border border-[#0E4F57] bg-[#0E4F57] px-[18px] text-sm font-semibold text-white hover:bg-[#0b3f45]"
                >
                    Edit product
                </Link>
                <Link
                    href={`${shopBase}/products/${product.id}/history`}
                    className="inline-flex h-11 flex-1 items-center justify-center rounded-[10px] border border-[#D3CCBB] bg-white px-[18px] text-sm font-semibold text-[#0A2A30] hover:bg-[#F4F1EA]"
                >
                    Price history
                </Link>
            </div>
        </aside>
    )
}

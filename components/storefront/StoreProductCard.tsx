// components/storefront/StoreProductCard.tsx
// One product on a shop's public page.
import Link from "next/link"
import type { AuthLocale } from "@/lib/i18n/auth"
import { storefrontT } from "@/lib/i18n/storefront"
import type { StoreProduct } from "@/lib/catalogue/store"
import { stockLevel, type StockLevel } from "@/lib/catalogue/store-query"
import { formatAmount } from "@/lib/money"
import { getUnits } from "@/lib/catalogue/unit-store"
import { pricePerContent, qtyText, soldBy, unitLabel } from "@/lib/catalogue/units"
import PhotoViewer from "@/components/photos/PhotoViewer"
import { NoPhoto, photoTexts } from "./photo-bits"
import { AddToRequest, TaxTag } from "./StoreRequest"

const STOCK: Record<StockLevel, string> = {
    ok: "bg-focus-ring text-teal",
    low: "bg-[#FBEBCB] text-badge-warn-text",
    out: "bg-[#EEE9DC] text-muted",
}

export default async function StoreProductCard({ product: p, lang, children }: {
    product: StoreProduct
    lang: AuthLocale
    /** Which shop sells it, where the page mixes shops */
    children?: React.ReactNode
}) {
    const t = (key: string, vars?: Record<string, string | number>) => storefrontT(lang, key, vars)
    const name = lang === "ar" ? (p.nameAr ?? p.name) : p.name
    const level = stockLevel(p.stock)
    const units = await getUnits()
    const each = pricePerContent(units, p.sold, p.priceTtc)
    const [whole, decimals] = formatAmount(p.priceTtc).split(",")
    const canAdd = level !== "out" && !p.needsPriceReview && p.stock >= p.sold.min

    return (
        <article className="flex min-w-0 flex-col overflow-hidden rounded-[22px] border border-line bg-card">
            <div className="aspect-[3/2] border-b border-line bg-[#E8E4D8]">
                {p.photos.length > 0 ? (
                    <PhotoViewer photos={p.photos} name={name} texts={photoTexts(lang, name)} />
                ) : (
                    <NoPhoto />
                )}
            </div>
            <div className="flex flex-1 flex-col px-[18px] pb-3 pt-4">
                <h3 className="font-account-title text-lg font-bold leading-tight tracking-[-0.01em]">
                    {p.compareSlug ? <Link href={`/compare/${p.compareSlug}`} className="hover:underline">{name}</Link> : name}
                </h3>
                <p className="mt-1 text-[13.5px] text-muted">
                    {[p.brand, t("product.per", { unit: soldBy(units, p.sold, lang, t) })].filter(Boolean).join(" · ")}
                </p>
                {children}
                <div dir="ltr" className="mt-3 rtl:text-right">
                    <p className="flex flex-wrap items-baseline gap-1.5 rtl:justify-end">
                        <span className="font-account-title text-[26px] font-bold leading-none tracking-[-0.02em]">
                            {whole}<span className="text-[15px] text-muted">,{decimals}</span>
                        </span>
                        <span className="text-[13px] font-semibold text-muted">DT</span>
                        <TaxTag />
                    </p>
                    <p className="font-account-mono mt-1 text-[12.5px] text-muted">{formatAmount(p.priceHt)} DT <span className="font-medium text-ink">HT</span></p>
                    {each && <p className="mt-1 text-[12.5px] text-muted"><bdi>{t("unit.price", { amount: formatAmount(each.amount), unit: unitLabel(units, each.unit, lang) })}</bdi></p>}
                </div>
                <p className="mb-auto mt-3 flex flex-wrap items-center gap-2 text-[12.5px]">
                    <span className={`inline-flex h-[26px] items-center rounded-full px-3 font-bold ${p.needsPriceReview ? STOCK.low : STOCK[level]}`}>
                        {p.needsPriceReview
                            ? t("product.priceCheck")
                            : level === "out"
                              ? t("product.out")
                              : level === "low"
                                ? t("product.left", { n: qtyText(units, p.stock, p.sold.unit, lang) })
                                : t("product.inStock")}
                    </span>
                    {p.sold.minOrderQty !== null && p.sold.minOrderQty !== 1 && <span className="text-muted">{t("product.min", { n: qtyText(units, p.sold.minOrderQty, p.sold.unit, lang) })}</span>}
                </p>
                {canAdd && <AddToRequest productId={p.id} name={name} sold={p.sold} stock={p.stock} />}
            </div>
        </article>
    )
}

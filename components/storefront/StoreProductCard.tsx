// components/storefront/StoreProductCard.tsx
// One product on a shop's public page.
import Link from "next/link"
import type { AuthLocale } from "@/lib/i18n/auth"
import { storefrontT } from "@/lib/i18n/storefront"
import type { StoreProduct } from "@/lib/catalogue/store"
import { stockLevel, type StockLevel } from "@/lib/catalogue/store-query"
import { formatAmount } from "@/lib/money"
import PhotoViewer, { type PhotoTexts } from "@/components/photos/PhotoViewer"
import { AddToRequest, TaxTag } from "./StoreRequest"

const STOCK: Record<StockLevel, string> = {
    ok: "bg-focus-ring text-teal",
    low: "bg-[#FBEBCB] text-badge-warn-text",
    out: "bg-[#EEE9DC] text-muted",
}

/** Shown when neither the shop nor the catalogue has a photo: the overlap of the Bayna mark, drawn quietly. */
export function NoPhoto() {
    return (
        <svg viewBox="0 0 240 160" className="h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <rect width="240" height="160" fill="#E8E4D8" />
            <rect x="88" y="34" width="30" height="92" rx="15" fill="#D3CCBB" />
            <circle cx="132" cy="92" r="34" fill="#C9C2B0" />
        </svg>
    )
}

export const photoTexts = (lang: AuthLocale, name: string): PhotoTexts => ({
    open: storefrontT(lang, "photos.open", { name }),
    close: storefrontT(lang, "photos.close"),
    previous: storefrontT(lang, "photos.previous"),
    next: storefrontT(lang, "photos.next"),
})

export default function StoreProductCard({ product: p, lang, children }: {
    product: StoreProduct
    lang: AuthLocale
    /** Which shop sells it, where the page mixes shops */
    children?: React.ReactNode
}) {
    const t = (key: string, vars?: Record<string, string | number>) => storefrontT(lang, key, vars)
    const name = lang === "ar" ? (p.nameAr ?? p.name) : p.name
    const level = stockLevel(p.stock)
    const [whole, decimals] = formatAmount(p.priceTtc).split(",")
    const canAdd = level !== "out" && !p.needsPriceReview && p.stock >= p.minOrderQty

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
                    {[p.brand, t("product.per", { unit: t(`unit.${p.unit}`) })].filter(Boolean).join(" · ")}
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
                </div>
                <p className="mb-auto mt-3 flex flex-wrap items-center gap-2 text-[12.5px]">
                    <span className={`inline-flex h-[26px] items-center rounded-full px-3 font-bold ${p.needsPriceReview ? STOCK.low : STOCK[level]}`}>
                        {p.needsPriceReview
                            ? t("product.priceCheck")
                            : level === "out"
                              ? t("product.out")
                              : level === "low"
                                ? t("product.left", { n: p.stock })
                                : t("product.inStock")}
                    </span>
                    {p.minOrderQty > 1 && <span className="text-muted">{t("product.min", { n: p.minOrderQty })}</span>}
                </p>
                {canAdd && <AddToRequest productId={p.id} name={name} min={p.minOrderQty} stock={p.stock} />}
            </div>
        </article>
    )
}

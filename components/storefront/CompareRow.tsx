// components/storefront/CompareRow.tsx
// One shop on the compare page: its total for the chosen quantity, split into goods and delivery or trip.
import Link from "next/link"
import type { AuthLocale } from "@/lib/i18n/auth"
import { storefrontT } from "@/lib/i18n/storefront"
import type { OfferInput, RankedOffer } from "@/lib/catalogue/compare"
import { storePath } from "@/lib/catalogue/store-query"
import { formatAmount } from "@/lib/money"
import { getUnits } from "@/lib/catalogue/unit-store"
import { qtyText, soldBy, unitLabel } from "@/lib/catalogue/units"
import type { SoldFields } from "@/lib/catalogue/sold"
import PhotoViewer from "@/components/photos/PhotoViewer"
import type { Photo } from "@/lib/photos/photos"
import { photoTexts } from "./photo-bits"
import { OrderButton, TaxTag } from "./StoreRequest"

type Offer = OfferInput & { id: string; sold: SoldFields; photos: Photo[]; ownPhotos: boolean; shop: { publicShopId: string; name: string; city: string } }

export function BigAmount({ value }: { value: number }) {
    const [whole, decimals] = formatAmount(value).split(",")
    return (
        <p dir="ltr" className="flex flex-wrap items-baseline gap-2 rtl:justify-end">
            <span className="font-account-title text-[clamp(30px,3vw,38px)] font-bold leading-none tracking-[-0.02em]">
                {whole}<span className="text-lg text-muted">,{decimals}</span>
            </span>
            <span className="font-semibold text-muted">DT</span>
            <TaxTag />
        </p>
    )
}

export default async function CompareRow({ row, rank, basis, located, winner, scale, lang }: {
    row: RankedOffer<Offer>
    rank: number
    /** The unit shops are compared in when it is not the one sold (kg) */
    basis: string | null
    /** The buyer chose a governorate, so delivery or the trip is part of the total */
    located: boolean
    winner: boolean
    /** The largest total on the page: every bar is drawn against it */
    scale: number
    lang: AuthLocale
}) {
    const t = (key: string, vars?: Record<string, string | number>) => storefrontT(lang, key, vars)
    const { offer, move, status } = row
    const units = await getUnits()
    const amount = (n: number) => qtyText(units, n, offer.sold.unit, lang)
    // Nothing to work out when the shop does not say what its package holds: only the price of one is shown
    const known = status !== "content"
    const each = basis !== null && offer.holds !== null ? { amount: offer.priceTtc / offer.holds, unit: unitLabel(units, basis, lang) } : null
    const facts = [
        offer.shop.city,
        basis !== null && soldBy(units, offer.sold, lang, t),
        offer.distanceKm !== null && t("compare.km", { n: Math.max(1, Math.round(offer.distanceKm)) }),
        move && t(move.by === "delivery" ? "compare.delivered" : "compare.pickup"),
        status === "ok" && t("compare.stock", { n: amount(offer.stock) }),
    ].filter(Boolean)
    const problem = {
        ok: "",
        review: t("product.priceCheck"),
        out: t("product.out"),
        content: t("compare.cannot"),
        stock: t("compare.onlyStock", { n: amount(offer.stock) }),
        min: t("product.min", { n: amount(offer.min) }),
    }[status]

    return (
        <li data-offer-id={offer.id} className={`relative rounded-[24px] bg-card px-5 py-[22px] md:px-6 ${winner ? "border-2 border-teal shadow-[0_14px_34px_-18px_rgba(10,42,48,0.55)]" : "border border-line"}`}>
            {winner && (
                <span className="absolute -top-3.5 start-7 rounded-full bg-amber px-3.5 py-1 text-[13px] font-bold">{t(located ? "compare.badgeTotal" : "compare.badgePrice")}</span>
            )}
            <div className="flex flex-col gap-x-6 gap-y-3.5 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-4">
                    <span aria-hidden="true" className={`font-account-title flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[22px] font-bold ${winner ? "bg-amber" : "bg-[#E8E4D8]"}`}>{rank}</span>
                    {offer.ownPhotos && (
                        <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-line bg-[#E8E4D8]">
                            <PhotoViewer photos={offer.photos} name={offer.shop.name} texts={photoTexts(lang, offer.shop.name)} count={false} />
                        </div>
                    )}
                    <div className="min-w-0">
                        <h3 className="font-account-title text-[21px] font-bold leading-tight tracking-[-0.01em]">
                            <Link href={storePath(offer.shop.publicShopId)} title={t("compare.visit")} className="hover:underline">{offer.shop.name}</Link>
                        </h3>
                        <p className="mt-1.5 text-sm text-muted">{facts.join(" · ")}</p>
                    </div>
                </div>
                <div className="shrink-0 sm:text-end">
                    <BigAmount value={row.total} />
                    {!known && <p className="mt-1.5 text-[13.5px] text-muted">{t("product.per", { unit: soldBy(units, offer.sold, lang, t) })}</p>}
                    {row.extra !== null && row.extra > 0 && (
                        <p className="mt-1.5 text-[13.5px] font-semibold text-badge-warn-text">{t("compare.extra", { amount: formatAmount(row.extra) })}</p>
                    )}
                </div>
            </div>

            {known && <div aria-hidden="true" className="mt-4 flex h-[18px] overflow-hidden rounded-full bg-[#E8E4D8]">
                <div className="bg-teal" style={{ width: `${(row.goodsTtc / scale) * 100}%` }} />
                {move && <div className="bg-amber" style={{ width: `${(move.cost / scale) * 100}%` }} />}
            </div>}
            <div className="mt-3 flex flex-col gap-x-6 gap-y-4 sm:flex-row sm:items-end sm:justify-between">
                {!known && <p className="min-w-0 text-[13px] text-muted">{t("compare.noContent")}</p>}
                {known && <dl className="flex min-w-0 flex-col gap-1.5 text-[13px] text-muted">
                    <div className="flex flex-wrap items-center gap-2">
                        <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-teal" />
                        <dt>{t("compare.goods", { n: amount(row.units), price: formatAmount(offer.priceTtc) })}</dt>
                        <dd className="font-account-mono text-ink" dir="ltr">{formatAmount(row.goodsTtc)}</dd>
                        <dd className="font-account-mono" dir="ltr">({formatAmount(row.goodsHt)} HT)</dd>
                    </div>
                    {each && <div><dt>{t("unit.price", { amount: formatAmount(each.amount), unit: each.unit })}</dt></div>}
                    {move ? (
                        <div className="flex items-center gap-2">
                            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-amber" />
                            <dt>{t(move.by === "delivery" ? "compare.delivery" : "compare.trip")}</dt>
                            <dd className="font-account-mono text-ink" dir="ltr">{move.by === "delivery" && move.cost === 0 ? t("shop.free") : formatAmount(move.cost)}</dd>
                        </div>
                    ) : (
                        located && <div><dt className="font-semibold text-badge-warn-text">{t("compare.tripUnknown")}</dt></div>
                    )}
                </dl>}
                <div className="sm:w-[190px] sm:shrink-0">
                    {status === "ok" ? (
                        <OrderButton productId={offer.id} quantity={row.units} label={t("compare.order")} main={winner} />
                    ) : (
                        <p className="rounded-full bg-[#EEE9DC] px-4 py-3 text-center text-[14px] font-bold text-muted">{problem}</p>
                    )}
                </div>
            </div>
        </li>
    )
}

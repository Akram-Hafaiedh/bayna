// components/storefront/HomeComparison.tsx
// The comparison on the home page: a few shops, the same order, the goods and the delivery or trip in one bar.
import Link from "next/link"
import type { AuthLocale } from "@/lib/i18n/auth"
import { storefrontT } from "@/lib/i18n/storefront"
import { compareHref } from "@/lib/catalogue/compare"
import type { HomeExample } from "@/lib/catalogue/home"
import { findGovernorate } from "@/lib/shared/governorates"
import { formatAmount } from "@/lib/money"
import { formatQty } from "@/lib/shared/quantity"
import { getUnits } from "@/lib/catalogue/unit-store"
import { unitLabel } from "@/lib/catalogue/units"

export default async function HomeComparison({ example, lang }: { example: HomeExample; lang: AuthLocale }) {
    const t = (key: string, vars?: Record<string, string | number>) => storefrontT(lang, key, vars)
    const { item, near, quantity } = example
    const cheapestGoods = example.rows.reduce((a, b) => (b.goodsTtc < a.goodsTtc ? b : a))
    // The lowest total, then the shop with the cheapest goods if it is another one, then the next in order
    const picked = new Set([example.rows[0], cheapestGoods, ...example.rows].slice(0, 4))
    const rows = example.rows.filter((r) => picked.has(r))
    const scale = Math.max(...rows.map((r) => r.total))
    const place = lang === "ar" ? (findGovernorate(near)?.nameAr ?? near) : near
    const name = lang === "ar" ? (item.nameAr ?? item.name) : item.name

    return (
        <section aria-labelledby="home-example" className="min-w-0 rounded-[26px] bg-card p-6 text-ink shadow-[0_30px_60px_-30px_rgba(10,42,48,0.9)] md:p-7">
            <h2 id="home-example" className="font-account-title text-[22px] font-bold leading-tight tracking-[-0.01em]">{t(example.surprising ? "home.exampleSurprise" : "home.examplePlain")}</h2>
            <p className="mt-2 text-[14.5px] text-muted">{t(example.basis ? "home.exampleIn" : "home.exampleFor", { n: example.basis ? `${formatQty(quantity)} ${unitLabel(await getUnits(), example.basis, lang)}` : formatQty(quantity), name, place })}</p>
            <ol className="mt-5 flex flex-col gap-5">
                {rows.map((r, i) => (
                    <li key={r.offer.id}>
                        <div className="flex items-baseline justify-between gap-4">
                            <p className="min-w-0 text-[15px] font-bold"><bdi>{r.offer.shop.name}</bdi></p>
                            <p dir="ltr" className="font-account-title shrink-0 text-[19px] font-bold">{formatAmount(r.total)} <span className="text-[13px] font-semibold text-muted">DT</span></p>
                        </div>
                        <div aria-hidden="true" className="mt-1.5 flex h-3.5 overflow-hidden rounded-full bg-[#E8E4D8]">
                            <div className="bg-teal" style={{ width: `${(r.goodsTtc / scale) * 100}%` }} />
                            {r.move && <div className="bg-amber" style={{ width: `${(r.move.cost / scale) * 100}%` }} />}
                        </div>
                        <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
                            <Part dot="bg-teal" label={t("home.goods")} value={formatAmount(r.goodsTtc)} />
                            {r.move && (
                                <Part
                                    dot="bg-amber"
                                    label={t(r.move.by === "delivery" ? "compare.delivery" : "compare.trip")}
                                    value={r.move.by === "delivery" && r.move.cost === 0 ? t("shop.free") : formatAmount(r.move.cost)}
                                />
                            )}
                            {i === 0 && <span className="rounded-full bg-amber px-2.5 py-0.5 text-xs font-bold text-ink">{t("compare.badgeTotal")}</span>}
                        </p>
                    </li>
                ))}
            </ol>
            <Link href={compareHref(item.slug, { near, quantity })} className="mt-6 inline-flex min-h-[46px] items-center rounded-full border-[1.5px] border-ink px-5 text-[15px] font-bold hover:bg-white">{t("home.exampleLink")}</Link>
        </section>
    )
}

function Part({ dot, label, value }: { dot: string; label: string; value: string }) {
    return (
        <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className={`h-2 w-2 rounded-full ${dot}`} />
            {label} <bdi className="font-account-mono text-ink">{value}</bdi>
        </span>
    )
}

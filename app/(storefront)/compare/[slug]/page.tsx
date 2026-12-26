// app/(storefront)/compare/[slug]/page.tsx
// "The same product in every shop": one catalogue item, and what it costs in each shop for the quantity
// and governorate the buyer chose. ?near=<governorate>&qty=<number>
import type { Metadata } from "next"
import { Suspense } from "react"
import Link from "next/link"
import { notFound } from "next/navigation"
import { connection } from "next/server"
import { auth } from "@/auth"
import { getAuthLocale } from "@/lib/i18n/server-locale"
import { storefrontT } from "@/lib/i18n/storefront"
import { GOVERNORATES, findGovernorate } from "@/lib/shared/governorates"
import { formatAmount } from "@/lib/money"
import { compareHref, comparePath, MAX_COMPARE_QUANTITY, parseCompareQuery, rankOffers, startQuantity } from "@/lib/catalogue/compare"
import { storePath } from "@/lib/catalogue/store-query"
import { getCatalogItem, listOffers } from "@/lib/catalogue/public-catalogue"
import { STORE_SURFACE, STORE_WIDTH, StoreShell } from "@/components/storefront/StoreFrame"
import { NoPhoto } from "@/components/storefront/StoreProductCard"
import { OrderButton } from "@/components/storefront/StoreRequest"
import ShopsWithMap from "@/components/storefront/ShopsMap"
import CompareRow, { BigAmount } from "@/components/storefront/CompareRow"

type Props = {
    params: Promise<{ slug: string }>
    searchParams: Promise<Record<string, string | string[] | undefined>>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    await connection()
    const item = await getCatalogItem((await params).slug)
    return item ? { title: `${item.name}, compare prices`, description: item.description ?? undefined } : { title: "Product not found" }
}

export default function ComparePage(props: Props) {
    return (
        <div className={STORE_SURFACE}>
            <Suspense fallback={<div className="h-[420px] animate-pulse bg-warm" />}>
                <CompareContent {...props} />
            </Suspense>
        </div>
    )
}

async function CompareContent({ params, searchParams }: Props) {
    await connection()
    const { slug } = await params
    const [item, sp, lang, session] = await Promise.all([getCatalogItem(slug), searchParams, getAuthLocale(), auth()])
    if (!item) notFound()

    const t = (key: string, vars?: Record<string, string | number>) => storefrontT(lang, key, vars)
    const asked = parseCompareQuery(sp)
    const offers = (await listOffers(item.id, asked.near)).map((o) => ({
        id: o.publicProductId,
        shop: o.shop,
        priceTtc: Number(o.priceTtc),
        priceHt: Number(o.price),
        stock: o.stock,
        minOrderQty: Math.max(1, o.minOrderQty ?? 1),
        needsPriceReview: o.needsPriceReview,
        distanceKm: o.shop.distanceKm,
        travel: o.cost.travel,
        deliveryFee: o.shop.deliversToGovernorate ? o.cost.deliveryFee : null,
    }))
    const query = { near: asked.near, quantity: asked.quantity ?? startQuantity(offers) }
    const rows = rankOffers(offers, query)
    const best = rows[0]?.extra === 0 ? rows[0] : null
    const dearest = Math.max(0, ...rows.map((r) => r.extra ?? 0))
    const compared = rows.filter((r) => r.extra !== null).length
    const scale = Math.max(...rows.map((r) => r.total), 0.001)

    const local = (x: { name: string; nameAr: string | null }) => (lang === "ar" ? (x.nameAr ?? x.name) : x.name)
    const name = local(item)
    const near = query.near ? findGovernorate(query.near) : undefined
    const place = near ? local(near) : ""
    const pins = rows.flatMap((r, i) =>
        r.offer.shop.point
            ? [{
                  id: r.offer.id,
                  rank: i + 1,
                  name: r.offer.shop.name,
                  label: r.offer.distanceKm !== null ? t("map.km", { n: Math.max(1, Math.round(r.offer.distanceKm)) }) : r.offer.shop.city,
                  detail: `${r.offer.shop.city} · ${formatAmount(r.total)} DT TTC`,
                  href: storePath(r.offer.shop.publicShopId),
                  point: r.offer.shop.point,
                  best: r === best,
                  muted: r.status !== "ok",
              }]
            : []
    )
    const signedIn = Boolean(session?.user?.id)
    const signInHref = `/login?next=${encodeURIComponent(compareHref(slug, asked))}`
    const eyebrow = "text-[13px] font-semibold text-muted"
    const field = "h-[50px] w-full rounded-[14px] border-[1.5px] border-[#B9B4A4] bg-white px-4 text-base font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-mint"
    const pill = "inline-flex min-h-[50px] items-center justify-center rounded-full border-[1.5px] border-ink px-6 text-[15px] font-bold hover:bg-white"

    return (
        <StoreShell lang={lang} signedIn={signedIn} signInHref={signInHref}>
            <main className={`${STORE_WIDTH} flex flex-1 flex-col gap-10 pb-[72px] pt-7`}>
                <nav aria-label={t("compare.breadcrumb")} className={`${eyebrow} -mb-4 flex flex-wrap gap-2.5`}>
                    <Link href="/search" className="hover:underline">{t("compare.search")}</Link>
                    <span aria-hidden="true">/</span>
                    <Link href={`/search?category=${encodeURIComponent(item.category.slug)}`} className="hover:underline">{local(item.category)}</Link>
                    <span aria-hidden="true">/</span>
                    <span aria-current="page" className="text-ink">{name}</span>
                </nav>

                <section className="flex flex-col gap-x-14 gap-y-8 lg:flex-row lg:items-start">
                    <div className="aspect-[3/2] w-full overflow-hidden rounded-3xl border border-line bg-[#E8E4D8] lg:aspect-[6/5] lg:max-w-[600px] lg:flex-1">
                        {item.images[0] ? (
                            // eslint-disable-next-line @next/next/no-img-element -- catalogue photos can come from any host
                            <img src={item.images[0]} alt={name} className="h-full w-full object-cover" />
                        ) : (
                            <NoPhoto />
                        )}
                    </div>

                    <div className="min-w-0 lg:max-w-[620px] lg:flex-1">
                        <h1 className="font-account-title text-[clamp(30px,3.4vw,44px)] font-bold leading-[1.05] tracking-[-0.025em]">{name}</h1>
                        <p className="mt-2.5 text-[15px] text-muted">{[item.brand, t("product.per", { unit: t(`unit.${item.unit}`) })].filter(Boolean).join(" · ")}</p>
                        {item.description && <p className="mt-3 max-w-[60ch] whitespace-pre-line text-base leading-relaxed text-muted">{item.description}</p>}

                        {rows.length > 0 && (
                            <div className="mt-5 flex flex-col gap-5 rounded-[20px] border border-line bg-card p-[22px]">
                                {best ? (
                                    <div>
                                        <p className={`${eyebrow} mb-2.5`}>{near ? t("compare.bestTotal", { place }) : t("compare.bestPrice")}</p>
                                        <BigAmount value={best.total} />
                                        <p className="font-account-mono mt-1.5 text-[13.5px] text-muted">
                                            <span dir="ltr">{formatAmount(best.goodsHt)} DT <span className="font-medium text-ink">HT</span></span> · {t("compare.goodsOnly")}
                                        </p>
                                        <p className="mt-2.5 text-[14.5px]">
                                            <b><bdi>{best.offer.shop.name}</bdi></b> · <bdi>{best.offer.shop.city}</bdi> · <bdi>{t("compare.stock", { n: best.offer.stock })}</bdi>
                                        </p>
                                        {dearest > 0 && (
                                            <p className="mt-1 text-[13.5px] font-semibold text-badge-warn-text">{t("compare.less", { amount: formatAmount(dearest), n: compared })}</p>
                                        )}
                                    </div>
                                ) : (
                                    <div>
                                        <p className="font-account-title text-xl font-bold">{t("compare.noneFits")}</p>
                                        <p className="mt-1.5 text-[14.5px] text-muted">{t("compare.noneFitsHint")}</p>
                                    </div>
                                )}

                                <form key={`${query.near}|${query.quantity}`} action={comparePath(slug)} className="flex flex-wrap items-end gap-x-4 gap-y-3.5">
                                    <label className="w-[110px] text-[13.5px] font-bold">
                                        <span className="mb-1.5 block">{t("compare.quantity")}</span>
                                        <input type="number" name="qty" min={1} max={MAX_COMPARE_QUANTITY} required defaultValue={query.quantity} className={`${field} font-account-mono`} />
                                    </label>
                                    <label className="min-w-0 flex-[1_1_180px] text-[13.5px] font-bold">
                                        <span className="mb-1.5 block">{t("compare.near")}</span>
                                        <select name="near" defaultValue={query.near ?? ""} className={field}>
                                            <option value="">{t("compare.nearNone")}</option>
                                            {GOVERNORATES.map((g) => <option key={g.name} value={g.name}>{local(g)}</option>)}
                                        </select>
                                    </label>
                                    <button type="submit" className={pill}>{t("compare.update")}</button>
                                </form>

                                {best && (
                                    <div className="flex flex-wrap gap-3">
                                        <div className="min-w-0 flex-[1_1_240px]">
                                            <OrderButton productId={best.offer.id} quantity={query.quantity} label={t("compare.orderFrom", { shop: best.offer.shop.name })} main />
                                        </div>
                                        {rows.length > 1 && <a href="#shops" className={`${pill} flex-[1_1_190px]`}>{t("compare.seeAll", { n: rows.length })}</a>}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </section>

                {rows.length === 0 ? (
                    <div className="rounded-3xl border border-line bg-card px-6 py-14 text-center">
                        <p className="font-account-title text-xl font-bold">{t("compare.noneSells")}</p>
                        <p className="mb-5 mt-2 text-muted">{t("compare.noneSellsHint")}</p>
                        <Link href={`/search?category=${encodeURIComponent(item.category.slug)}`} className={pill}>{t("list.otherShops")}</Link>
                    </div>
                ) : (
                    <ShopsWithMap
                        pins={pins}
                        buyer={near ? { latitude: near.latitude, longitude: near.longitude } : null}
                        texts={{ visit: t("compare.visit"), fit: t("map.fit"), buyer: near ? t("map.buyer", { place }) : "" }}
                        title={t("map.title")}
                        hint={near ? t("map.hint", { place }) : t("map.hintPlain")}
                        missing={pins.length < rows.length ? t("map.missing", { n: rows.length - pins.length }) : null}
                    >
                        <section id="shops" aria-labelledby="shops-title" className="scroll-mt-6">
                            <h2 id="shops-title" className="font-account-title text-[clamp(26px,2.6vw,32px)] font-bold tracking-[-0.02em]">{t(near ? "compare.title" : "compare.titlePlain")}</h2>
                            <p className="mb-8 mt-2 max-w-[80ch] text-[14.5px] leading-relaxed text-muted">{near ? t("compare.hint", { place }) : t("compare.hintPlain")}</p>
                            <ol className="flex flex-col gap-6">
                                {rows.map((r, i) => (
                                    <CompareRow key={r.offer.id} row={r} rank={i + 1} quantity={query.quantity} located={Boolean(near)} winner={r === best && compared > 1} scale={scale} lang={lang} />
                                ))}
                            </ol>
                        </section>
                    </ShopsWithMap>
                )}
            </main>
        </StoreShell>
    )
}

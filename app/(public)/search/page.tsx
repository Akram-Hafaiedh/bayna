// app/(public)/search/page.tsx
// Search across all shops. Filters live in the address, so a search can be shared or bookmarked.
import { publicT } from "@/lib/i18n/public-pages"
import type { Metadata } from "next"
import { Suspense } from "react"
import Link from "next/link"
import { connection } from "next/server"
import { categoryName } from "@/lib/i18n/categories"
import { getAuthLocale } from "@/lib/i18n/server-locale"
import { storefrontT } from "@/lib/i18n/storefront"
import { compareHref } from "@/lib/catalogue/compare"
import { parsePublicSearch, searchHref, searchProducts, SEARCH_PAGE_SIZE, type PublicOffer } from "@/lib/catalogue/public-catalogue"
import { storePath } from "@/lib/catalogue/store-query"
import { GOVERNORATES, findGovernorate } from "@/lib/shared/governorates"
import { formatAmount } from "@/lib/money"
import { STORE_WIDTH } from "@/components/storefront/StoreFrame"
import StoreProductCard from "@/components/storefront/StoreProductCard"

export async function generateMetadata(): Promise<Metadata> {
    const lang = await getAuthLocale()
    return { title: publicT(lang, "search.metaTitle"), description: publicT(lang, "search.metaDescription") }
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>

export default function SearchPage({ searchParams }: { searchParams: SearchParams }) {
    return (
        <Suspense fallback={<div className="h-96 animate-pulse bg-warm" />}>
            <SearchResults searchParams={searchParams} />
        </Suspense>
    )
}

async function SearchResults({ searchParams }: { searchParams: SearchParams }) {
    await connection()
    const [sp, lang] = await Promise.all([searchParams, getAuthLocale()])
    const s = parsePublicSearch(sp)
    const { offers, total, categories } = await searchProducts(s)
    const pages = Math.max(1, Math.ceil(total / SEARCH_PAGE_SIZE))

    const t = (key: string, vars?: Record<string, string | number>) => storefrontT(lang, key, vars)
    const near = s.near ? findGovernorate(s.near) : undefined
    const place = near ? (lang === "ar" ? near.nameAr : near.name) : ""
    const label = "min-w-0 text-[13.5px] font-bold"
    const field = "h-[50px] w-full rounded-[14px] border-[1.5px] border-[#B9B4A4] bg-white px-4 text-[15px] font-semibold text-ink placeholder:font-medium placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-mint"
    const pill = "inline-flex h-11 items-center rounded-full border-[1.5px] border-ink px-[18px] text-[14.5px] font-bold hover:bg-white"

    const facts = (o: PublicOffer) =>
        [
            o.shop.city,
            o.shop.distanceKm !== null && t("compare.km", { n: Math.max(1, Math.round(o.shop.distanceKm)) }),
            near && (o.shop.deliveryFee === null
                ? t("search.noDelivery", { place })
                : o.shop.deliveryFee === 0
                  ? t("search.deliveryFree")
                  : t("search.deliveryFee", { fee: formatAmount(o.shop.deliveryFee) })),
        ].filter(Boolean).join(" · ")

    return (
        <div className={`${STORE_WIDTH} pb-[72px] pt-9`}>
            <h1 className="font-account-title text-[clamp(30px,3.6vw,46px)] font-bold leading-[1.05] tracking-[-0.025em]">
                {s.q ? t("search.titleFor", { q: s.q }) : t("search.title")}
            </h1>
            {!near && <p className="mt-3 max-w-[70ch] text-base leading-relaxed text-muted">{t("search.hint")}</p>}

            {/* The key refills the fields when a link or the back button changes the address */}
            <form key={searchHref(s, { page: s.page })} action="/search" data-own-search className="mt-6 grid gap-x-4 gap-y-3.5 rounded-[22px] border border-line bg-card p-5 sm:grid-cols-2 lg:grid-cols-[1.4fr_1.2fr_1fr_1fr_auto] lg:items-end">
                <label className={label}>
                    <span className="mb-1.5 block">{t("home.what")}</span>
                    <input type="search" name="q" defaultValue={s.q} placeholder={t("header.search")} className={field} />
                </label>
                <label className={label}>
                    <span className="mb-1.5 block">{t("search.category")}</span>
                    <select name="category" defaultValue={s.category ?? ""} className={field}>
                        <option value="">{t("search.allCategories")}</option>
                        {categories.map((root) => (
                            <optgroup key={root.slug} label={categoryName(lang, root)}>
                                <option value={root.slug}>{t("search.allOf", { name: categoryName(lang, root) })}</option>
                                {root.children.map((c) => <option key={c.slug} value={c.slug}>{categoryName(lang, c)}</option>)}
                            </optgroup>
                        ))}
                    </select>
                </label>
                <label className={label}>
                    <span className="mb-1.5 block">{t("home.where")}</span>
                    <select name="near" defaultValue={s.near ?? ""} className={field}>
                        <option value="">{t("home.whereNone")}</option>
                        {GOVERNORATES.map((g) => <option key={g.name} value={g.name}>{lang === "ar" ? g.nameAr : g.name}</option>)}
                    </select>
                </label>
                <label className={label}>
                    <span className="mb-1.5 block">{t("list.sort")}</span>
                    <select name="sort" defaultValue={s.sort} className={field}>
                        <option value="price_asc">{t("sort.price_asc")}</option>
                        <option value="price_desc">{t("sort.price_desc")}</option>
                        <option value="newest">{t("sort.newest")}</option>
                        <option value="nearest">{t("search.nearest")}</option>
                    </select>
                </label>
                <button type="submit" className="h-[50px] rounded-full bg-ink px-7 text-[15px] font-bold text-white hover:bg-teal sm:col-span-2 lg:col-span-1">{t("search.button")}</button>
            </form>

            {total === 0 ? (
                <div className="mt-7 rounded-3xl border border-line bg-card px-6 py-14 text-center">
                    <p className="font-account-title text-xl font-bold">{t("search.none")}</p>
                    <p className="mb-5 mt-2 text-muted">{t("search.noneHint")}</p>
                    <Link href="/search" className={pill}>{t("search.reset")}</Link>
                </div>
            ) : (
                <>
                    <p className="mt-7 text-[15px] font-bold">{total === 1 ? t("list.oneProduct") : t("list.products", { n: total })}</p>
                    <div className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(min(260px,100%),1fr))] gap-5">
                        {offers.map((o) => (
                            <StoreProductCard
                                key={o.publicProductId}
                                lang={lang}
                                product={{
                                    id: o.publicProductId,
                                    name: o.name,
                                    nameAr: o.nameAr,
                                    brand: o.brand,
                                    unit: o.unit,
                                    priceTtc: Number(o.priceTtc),
                                    priceHt: Number(o.price),
                                    stock: o.stock,
                                    minOrderQty: Math.max(1, o.minOrderQty ?? 1),
                                    needsPriceReview: o.needsPriceReview,
                                    photos: o.photos,
                                    compareSlug: o.catalogItem?.slug ?? null,
                                }}
                            >
                                <div className="mt-3 border-t border-line pt-3 text-[13.5px]">
                                    <Link href={storePath(o.shop.publicShopId)} className="font-bold hover:underline"><bdi>{o.shop.name}</bdi></Link>
                                    <p className="mt-0.5 text-muted">{facts(o)}</p>
                                    {o.catalogItem && (
                                        <Link href={compareHref(o.catalogItem.slug, { near: s.near, quantity: null })} className="mt-1 inline-block font-bold text-teal hover:underline">{t("search.compare")}</Link>
                                    )}
                                </div>
                            </StoreProductCard>
                        ))}
                    </div>
                </>
            )}

            {pages > 1 && total > 0 && (
                <nav aria-label={t("list.pages")} className="mt-8 flex flex-wrap items-center justify-center gap-4 text-[14.5px]">
                    {s.page > 1 && <Link href={searchHref(s, { page: s.page - 1 })} className={pill}>{t("list.previous")}</Link>}
                    <span className="text-muted">{t("list.page", { page: s.page, pages })}</span>
                    {s.page < pages && <Link href={searchHref(s, { page: s.page + 1 })} className={pill}>{t("list.next")}</Link>}
                </nav>
            )}
        </div>
    )
}

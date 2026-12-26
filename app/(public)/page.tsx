// app/(public)/page.tsx
// The home page: search with the buyer's governorate, one comparison with real prices, categories, shops,
// and the way in for shop owners.
import { publicT } from "@/lib/i18n/public-pages"
import type { Metadata } from "next"
import { Suspense } from "react"
import Link from "next/link"
import { connection } from "next/server"
import { auth } from "@/auth"
import { categoryName } from "@/lib/i18n/categories"
import { getAuthLocale } from "@/lib/i18n/server-locale"
import { storefrontT } from "@/lib/i18n/storefront"
import { homeCategories, homeExample, homeShops } from "@/lib/catalogue/home"
import { storePath } from "@/lib/catalogue/store-query"
import { GOVERNORATES } from "@/lib/shared/governorates"
import { STORE_WIDTH } from "@/components/storefront/StoreFrame"
import HomeComparison from "@/components/storefront/HomeComparison"

export async function generateMetadata(): Promise<Metadata> {
    const lang = await getAuthLocale()
    return { title: { absolute: publicT(lang, "home.metaTitle") }, description: publicT(lang, "home.metaDescription") }
}

export default function HomePage() {
    return (
        <Suspense fallback={<div className="h-[560px] animate-pulse bg-teal/20" />}>
            <Home />
        </Suspense>
    )
}

async function Home() {
    await connection()
    const [lang, session, categories, { shops, total: shopCount }, example] = await Promise.all([
        getAuthLocale(), auth(), homeCategories(), homeShops(), homeExample(),
    ])
    const t = (key: string, vars?: Record<string, string | number>) => storefrontT(lang, key, vars)
    const products = categories.reduce((sum, c) => sum + c.products, 0)
    const openShop = !session?.user ? "/register" : session.user.role === "COMPANY" ? "/shop" : "/become-shop"

    const heading = "font-account-title text-[clamp(26px,2.8vw,36px)] font-bold leading-tight tracking-[-0.02em]"
    const field = "h-[52px] w-full rounded-[14px] border-[1.5px] border-[#B9B4A4] bg-white px-4 text-base font-semibold text-ink placeholder:font-medium placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-mint"

    return (
        <>
            <section className="relative overflow-hidden bg-teal text-white">
                {/* The Bayna mark, large: a stem and a circle, and what is between them */}
                <svg aria-hidden="true" viewBox="0 0 520 640" className="absolute -bottom-24 end-0 hidden h-[118%] lg:block">
                    <clipPath id="home-overlap"><circle cx="330" cy="400" r="220" /></clipPath>
                    <rect x="20" y="20" width="200" height="600" rx="100" fill="#0A2A30" opacity=".55" />
                    <circle cx="330" cy="400" r="220" fill="#0A6068" />
                    <rect x="20" y="20" width="200" height="600" rx="100" fill="#E9A23B" clipPath="url(#home-overlap)" />
                </svg>
                <div className={`${STORE_WIDTH} relative grid items-center gap-x-14 gap-y-10 py-12 md:py-16 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]`}>
                    <div className="min-w-0">
                        <h1 className="font-account-title max-w-[13em] text-[clamp(36px,5vw,64px)] font-bold leading-[1.02] tracking-[-0.03em]">{t("home.title")}</h1>
                        <p className="mt-5 max-w-[52ch] text-[17px] leading-relaxed text-[#CFE4E3]">{t("home.lead")}</p>
                        <form action="/search" data-own-search className="mt-7 grid gap-3.5 rounded-[22px] bg-card p-5 text-ink sm:grid-cols-2">
                            <label className="min-w-0 text-[13.5px] font-bold">
                                <span className="mb-1.5 block">{t("home.what")}</span>
                                <input type="search" name="q" placeholder={t("header.search")} className={field} />
                            </label>
                            <label className="min-w-0 text-[13.5px] font-bold">
                                <span className="mb-1.5 block">{t("home.where")}</span>
                                <select name="near" defaultValue="" className={field}>
                                    <option value="">{t("home.whereNone")}</option>
                                    {GOVERNORATES.map((g) => <option key={g.name} value={g.name}>{lang === "ar" ? g.nameAr : g.name}</option>)}
                                </select>
                            </label>
                            <button type="submit" className="h-[52px] rounded-full bg-amber px-7 text-base font-bold text-ink hover:bg-[#F2B455] sm:col-span-2">{t("home.search")}</button>
                        </form>
                        {products > 0 && <p className="mt-4 text-[14.5px] text-[#CFE4E3]">{t("home.stats", { products, shops: shopCount })}</p>}
                    </div>
                    {example && <HomeComparison example={example} lang={lang} />}
                </div>
            </section>

            <div className={`${STORE_WIDTH} flex flex-col gap-16 py-14 md:gap-20 md:py-[72px]`}>
                {categories.length > 0 && (
                    <section aria-labelledby="home-categories">
                        <h2 id="home-categories" className={heading}>{t("home.categories")}</h2>
                        <div className="mt-8 flex flex-col gap-11">
                            {categories.map((root) => (
                                <div key={root.slug}>
                                    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b-2 border-ink pb-2.5">
                                        <h3 className="font-account-title text-[21px] font-bold">{categoryName(lang, root)}</h3>
                                        <Link href={`/search?category=${encodeURIComponent(root.slug)}`} className="text-[14.5px] font-bold text-teal hover:underline">{t("home.categoriesAll")}</Link>
                                    </div>
                                    <ul className="grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
                                        {root.children.map((c) => (
                                            <li key={c.slug} className="border-b border-line">
                                                <Link href={`/search?category=${encodeURIComponent(c.slug)}`} className="group flex min-h-[52px] items-center justify-between gap-4 py-2.5 text-[15.5px] font-semibold hover:text-teal">
                                                    <span className="group-hover:underline">{categoryName(lang, c)}</span>
                                                    <span className="font-account-mono text-[13px] font-normal text-muted">{c.products}</span>
                                                </Link>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                <section aria-labelledby="home-how">
                    <h2 id="home-how" className={heading}>{t("home.how")}</h2>
                    <ol className="mt-7 grid gap-x-10 gap-y-7 md:grid-cols-3">
                        {[1, 2, 3].map((n) => (
                            <li key={n} className="flex gap-4">
                                <span aria-hidden="true" className="font-account-title flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink text-lg font-bold text-white">{n}</span>
                                <div>
                                    <h3 className="font-account-title pt-2 text-[19px] font-bold leading-tight">{t(`home.step${n}`)}</h3>
                                    <p className="mt-2 max-w-[44ch] text-[15px] leading-relaxed text-muted">{t(`home.step${n}Text`)}</p>
                                </div>
                            </li>
                        ))}
                    </ol>
                </section>

                {shops.length > 0 && (
                    <section aria-labelledby="home-shops">
                        <h2 id="home-shops" className={heading}>{t("home.shops")}</h2>
                        <p className="mt-2 text-[15px] text-muted">{t("home.shopsHint")}</p>
                        <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                            {shops.map((s) => (
                                <li key={s.publicShopId} className="relative rounded-[22px] border border-line bg-card px-[22px] py-5 focus-within:border-teal hover:border-teal">
                                    <h3 className="font-account-title text-[19px] font-bold leading-tight">
                                        {/* The link covers the whole card */}
                                        <Link href={storePath(s.publicShopId)} className="after:absolute after:inset-0 after:rounded-[22px]"><bdi>{s.name}</bdi></Link>
                                    </h3>
                                    <p className="mt-1.5 text-[14.5px] font-semibold">{s.city}</p>
                                    <p className="mt-3 flex flex-wrap justify-between gap-x-4 gap-y-1 border-t border-line pt-3 text-[13.5px] text-muted">
                                        <span>{t("home.shopProducts", { n: s.products })}</span>
                                        <span>{t(s.offersDelivery ? "home.shopDelivers" : "home.shopPickup")}</span>
                                    </p>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}

                <section aria-labelledby="home-sell" className="grid gap-x-14 gap-y-8 rounded-[28px] bg-ink px-6 py-10 text-white md:px-12 md:py-12 lg:grid-cols-2 lg:items-center">
                    <div>
                        <h2 id="home-sell" className={heading}>{t("home.sellTitle")}</h2>
                        <p className="mt-3 max-w-[48ch] text-base leading-relaxed text-[#CFE4E3]">{t("home.sellText")}</p>
                        <div className="mt-7 flex flex-wrap gap-3">
                            <Link href={openShop} className="inline-flex h-[50px] items-center rounded-full bg-amber px-6 text-[15px] font-bold text-ink hover:bg-[#F2B455]">
                                {t(session?.user?.role === "COMPANY" ? "header.myShop" : "home.sellStart")}
                            </Link>
                            <Link href="/plans" className="inline-flex h-[50px] items-center rounded-full border-[1.5px] border-white/55 px-6 text-[15px] font-bold hover:bg-white/10">{t("home.sellPlans")}</Link>
                        </div>
                    </div>
                    <ul className="text-[15.5px] font-semibold">
                        {[1, 2, 3, 4, 5].map((n) => <li key={n} className="border-b border-white/15 py-3 last:border-0">{t(`home.sell${n}`)}</li>)}
                    </ul>
                </section>
            </div>
        </>
    )
}

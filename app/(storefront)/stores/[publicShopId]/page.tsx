// app/(storefront)/stores/[publicShopId]/page.tsx
// A shop's public page: anyone can open it and browse; adding to the request asks for a sign-in.
import type { Metadata } from "next"
import { Suspense } from "react"
import Link from "next/link"
import { notFound } from "next/navigation"
import { connection } from "next/server"
import { auth } from "@/auth"
import { bricolage, manrope, plexArabic, plexMono } from "@/lib/account-fonts"
import { getAuthLocale } from "@/lib/i18n/server-locale"
import { storefrontT } from "@/lib/i18n/storefront"
import { getStore, listStoreProducts } from "@/lib/catalogue/store"
import { parseStoreQuery, STORE_SORTS, storeHref, storePath } from "@/lib/catalogue/store-query"
import { AuthLocaleProvider } from "@/components/auth/AuthLocaleProvider"
import { STORE_WIDTH, StoreFooter, StoreHeader } from "@/components/storefront/StoreFrame"
import StoreHero from "@/components/storefront/StoreHero"
import StoreProductCard from "@/components/storefront/StoreProductCard"
import { RequestBar, RequestPanel, StoreRequestProvider } from "@/components/storefront/StoreRequest"

type Props = {
    params: Promise<{ publicShopId: string }>
    searchParams: Promise<Record<string, string | string[] | undefined>>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    await connection()
    const store = await getStore((await params).publicShopId)
    if (!store) return { title: "Shop not found" }
    return { title: `${store.name}, ${store.city}`, description: store.description ?? undefined }
}

export default function StorePage(props: Props) {
    return (
        <div className={`${manrope.variable} ${plexMono.variable} ${bricolage.variable} ${plexArabic.variable} font-account min-h-screen bg-[#F4F1EA] text-ink`}>
            <Suspense fallback={<div className="h-[420px] animate-pulse bg-teal/20" />}>
                <StoreContent {...props} />
            </Suspense>
        </div>
    )
}

async function StoreContent({ params, searchParams }: Props) {
    await connection()
    const { publicShopId } = await params
    const [store, sp, lang, session] = await Promise.all([getStore(publicShopId), searchParams, getAuthLocale(), auth()])
    if (!store) notFound()

    const t = (key: string, vars?: Record<string, string | number>) => storefrontT(lang, key, vars)
    const query = parseStoreQuery(sp)
    const list = await listStoreProducts(store.id, query)
    const signedIn = Boolean(session?.user?.id)
    const signInHref = `/login?next=${encodeURIComponent(storeHref(publicShopId, query, { page: query.page }))}`
    const chips = [
        { slug: null, label: `${t("list.all")} · ${list.all}` },
        ...list.categories.map((c) => ({ slug: c.slug, label: lang === "ar" ? (c.nameAr ?? c.name) : c.name })),
    ]
    const field = "h-[46px] rounded-[14px] border-[1.5px] border-[#B9B4A4] bg-white px-4 text-[15px] font-semibold text-ink placeholder:font-medium placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-mint"
    const pill = "inline-flex h-11 items-center rounded-full border-[1.5px] border-ink px-[18px] text-[14.5px] font-bold hover:bg-white"

    return (
        <AuthLocaleProvider locale={lang}>
            <StoreRequestProvider lang={lang} signedIn={signedIn}>
                <div lang={lang} dir={lang === "ar" ? "rtl" : "ltr"} className={`flex min-h-screen flex-col ${lang === "ar" ? "font-account-arabic" : ""}`}>
                    <StoreHeader lang={lang} signedIn={signedIn} signInHref={signInHref} />
                    <StoreHero store={store} lang={lang} />

                    <main className={`${STORE_WIDTH} flex flex-1 flex-col gap-6 pb-[72px] pt-[26px]`}>
                        {list.all === 0 ? (
                            <div className="rounded-3xl border border-line bg-card px-6 py-14 text-center">
                                <p className="font-account-title text-xl font-bold">{t("list.empty")}</p>
                                <p className="mb-5 mt-2 text-muted">{t("list.emptyHint")}</p>
                                <Link href="/search" className={pill}>{t("list.otherShops")}</Link>
                            </div>
                        ) : (
                            <>
                                {list.categories.length > 0 && (
                                    <nav aria-label={t("list.categories")} className="flex gap-2.5 overflow-x-auto pb-2 [scrollbar-color:#B9B4A4_transparent] [scrollbar-width:thin]">
                                        {chips.map((c) => {
                                            const on = query.category === c.slug
                                            return (
                                                <Link
                                                    key={c.slug ?? "all"}
                                                    href={storeHref(publicShopId, query, { category: c.slug })}
                                                    scroll={false}
                                                    aria-current={on ? "page" : undefined}
                                                    className={`inline-flex h-[42px] shrink-0 items-center whitespace-nowrap rounded-full border-[1.5px] px-[18px] text-[14.5px] font-bold ${on ? "border-ink bg-ink text-white" : "border-[#B9B4A4] bg-white hover:border-ink"}`}
                                                >
                                                    {c.label}
                                                </Link>
                                            )
                                        })}
                                    </nav>
                                )}

                                <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3.5">
                                    <p className="text-[15px] font-bold">{list.total === 1 ? t("list.oneProduct") : t("list.products", { n: list.total })}</p>
                                    {/* The key refills the fields when a chip or the back button changes the address */}
                                    <form key={`${query.q}|${query.sort}|${query.category}`} action={storePath(publicShopId)} className="flex w-full flex-wrap gap-2.5 sm:w-auto">
                                        {query.category && <input type="hidden" name="category" value={query.category} />}
                                        <input type="search" name="q" defaultValue={query.q} placeholder={t("list.search")} aria-label={t("list.search")} className={`${field} w-full sm:w-[260px]`} />
                                        <select name="sort" defaultValue={query.sort} aria-label={t("list.sort")} className={`${field} min-w-0 flex-1 sm:flex-none`}>
                                            {STORE_SORTS.map((s) => <option key={s} value={s}>{t(`sort.${s}`)}</option>)}
                                        </select>
                                        <button type="submit" className={`${pill} h-[46px]`}>{t("list.apply")}</button>
                                    </form>
                                </div>

                                <div className="flex flex-col items-start gap-7 lg:flex-row">
                                    <section className="w-full min-w-0 flex-1">
                                        {list.items.length === 0 ? (
                                            <div className="rounded-3xl border border-line bg-card px-6 py-14 text-center">
                                                <p className="font-account-title text-xl font-bold">{t("list.none")}</p>
                                                <p className="mb-5 mt-2 text-muted">{t("list.noneHint")}</p>
                                                <Link href={storePath(publicShopId)} className={pill}>{t("list.showAll")}</Link>
                                            </div>
                                        ) : (
                                            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(230px,100%),1fr))] gap-5">
                                                {list.items.map((p) => <StoreProductCard key={p.id} product={p} lang={lang} />)}
                                            </div>
                                        )}
                                        {list.pageCount > 1 && (
                                            <nav aria-label={t("list.pages")} className="mt-8 flex flex-wrap items-center justify-center gap-4 text-[14.5px]">
                                                {list.page > 1 && <Link href={storeHref(publicShopId, query, { page: list.page - 1 })} className={pill}>{t("list.previous")}</Link>}
                                                <span className="text-muted">{t("list.page", { page: list.page, pages: list.pageCount })}</span>
                                                {list.page < list.pageCount && <Link href={storeHref(publicShopId, query, { page: list.page + 1 })} className={pill}>{t("list.next")}</Link>}
                                            </nav>
                                        )}
                                    </section>
                                    <RequestPanel publicShopId={publicShopId} shopName={store.name} />
                                </div>
                            </>
                        )}
                    </main>

                    <StoreFooter lang={lang} />
                    <RequestBar publicShopId={publicShopId} />
                </div>
            </StoreRequestProvider>
        </AuthLocaleProvider>
    )
}

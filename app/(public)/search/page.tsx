// app/(public)/search/page.tsx
// Public product search: find products fast, see the real landed cost (price + travel or delivery),
// add to cart. Filters live in the URL so a search can be shared or bookmarked.
import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { connection } from "next/server"
import { GOVERNORATES } from "@/lib/shared/governorates"
import { parsePublicSearch, searchHref, searchProducts, PUBLIC_SORTS, type PublicSearch } from "@/lib/catalogue/public-catalogue"
import OfferCard from "@/components/catalogue/OfferCard"

export const metadata: Metadata = { title: "Search" }

const input =
    "h-11 w-full rounded-lg border border-zinc-300 bg-white px-3.5 text-[15px] text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-900"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

export default function SearchPage({ searchParams }: { searchParams: SearchParams }) {
    return (
        <Suspense fallback={<div className="mx-auto max-w-6xl px-4 py-10 sm:px-6"><div className="h-96 animate-pulse rounded-xl bg-zinc-200" /></div>}>
            <SearchResults searchParams={searchParams} />
        </Suspense>
    )
}

async function SearchResults({ searchParams }: { searchParams: SearchParams }) {
    await connection()
    const s = parsePublicSearch(await searchParams)
    const { offers, total, categories } = await searchProducts(s)
    const pages = Math.max(1, Math.ceil(total / 24))

    return (
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Find products</h1>
            <p className="mt-1 text-sm text-zinc-500">
                Compare shops by what the product really costs you — price plus the trip, or delivery.
            </p>

            <form method="GET" action="/search" className="mt-6 grid gap-3 rounded-xl border border-zinc-200 bg-white p-4 sm:grid-cols-[1fr_14rem_14rem_11rem_auto]">
                <input type="search" name="q" defaultValue={s.q} placeholder="Cement, paint, pipe…" className={input} />
                <select name="category" defaultValue={s.category ?? ""} className={input} aria-label="Category">
                    <option value="">All categories</option>
                    {categories.map((c) => (
                        <option key={c.slug} value={c.slug}>{c.name}</option>
                    ))}
                </select>
                <select name="near" defaultValue={s.near ?? ""} className={input} aria-label="Your governorate">
                    <option value="">My governorate…</option>
                    {GOVERNORATES.map((g) => (
                        <option key={g.name} value={g.name}>{g.name}</option>
                    ))}
                </select>
                <select name="sort" defaultValue={s.sort} className={input} aria-label="Sort">
                    <option value="price_asc">Price: low to high</option>
                    <option value="price_desc">Price: high to low</option>
                    <option value="newest">Newest</option>
                    <option value="nearest" disabled={!s.near}>Nearest</option>
                </select>
                <button type="submit" className="h-11 rounded-lg bg-zinc-900 px-5 text-sm font-medium text-white hover:bg-zinc-800">
                    Search
                </button>
            </form>

            <p className="mt-4 text-sm text-zinc-500">
                {total === 0 ? "No products match." : `${total} product${total === 1 ? "" : "s"}`}
                {s.near ? ` · distances from ${s.near}` : " · pick your governorate to see travel costs"}
            </p>

            <div className="mt-4 space-y-4">
                {offers.map((o) => (
                    <OfferCard key={o.publicProductId} offer={o} />
                ))}
            </div>

            {pages > 1 && (
                <nav className="mt-8 flex items-center justify-center gap-2 text-sm">
                    {s.page > 1 && <Link href={searchHref(s, { page: s.page - 1 })} className="rounded-lg border border-zinc-300 px-3 py-1.5 hover:bg-zinc-50">Previous</Link>}
                    <span className="text-zinc-500">Page {s.page} of {pages}</span>
                    {s.page < pages && <Link href={searchHref(s, { page: s.page + 1 })} className="rounded-lg border border-zinc-300 px-3 py-1.5 hover:bg-zinc-50">Next</Link>}
                </nav>
            )}
        </div>
    )
}

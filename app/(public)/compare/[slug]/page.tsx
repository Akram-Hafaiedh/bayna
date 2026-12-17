// app/(public)/compare/[slug]/page.tsx
// "The same product in every shop": one catalogue item's offers side by side, with landed cost.
// ?near=<governorate> switches on distance and travel estimates.
import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { notFound } from "next/navigation"
import { connection } from "next/server"
import { GOVERNORATES, findGovernorate } from "@/lib/shared/governorates"
import { compareOffers } from "@/lib/catalogue/public-catalogue"
import OfferCard, { tnd } from "@/components/catalogue/OfferCard"
import { UNIT_LABELS } from "@/lib/catalogue/units"
import type { Unit } from "@/app/generated/prisma/enums"

export const metadata: Metadata = { title: "Compare prices" }

type Params = Promise<{ slug: string }>
type SearchParams = Promise<Record<string, string | string[] | undefined>>

export default function ComparePage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
    return (
        <Suspense fallback={<div className="mx-auto max-w-4xl px-4 py-10 sm:px-6"><div className="h-96 animate-pulse rounded-xl bg-zinc-200" /></div>}>
            <CompareResults params={params} searchParams={searchParams} />
        </Suspense>
    )
}

async function CompareResults({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
    await connection()
    const { slug } = await params
    const sp = await searchParams
    const nearRaw = typeof sp.near === "string" ? sp.near : null
    const near = nearRaw && findGovernorate(nearRaw) ? findGovernorate(nearRaw)!.name : null

    const page = await compareOffers(slug, near)
    if (!page) notFound()

    const unit = UNIT_LABELS[page.item.unit as Unit] ?? page.item.unit
    const best = page.offers.length
        ? Math.min(...page.offers.map((o) => Math.min(o.cost.pickupTotal, o.cost.deliveryTotal ?? Infinity)))
        : null

    return (
        <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
            <nav className="text-sm text-zinc-500">
                <Link href="/search" className="hover:underline">Search</Link>
                <span className="mx-2">/</span>
                <span>Compare</span>
            </nav>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900">{page.item.name}</h1>
            <p className="mt-1 text-sm text-zinc-500">
                {[page.item.brand, `per ${unit}`, page.item.description].filter(Boolean).join(" · ")}
            </p>

            <form method="GET" className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-zinc-200 bg-white p-4">
                <label className="text-sm text-zinc-600" htmlFor="near">Your governorate:</label>
                <select id="near" name="near" defaultValue={near ?? ""} className="h-10 rounded-lg border border-zinc-300 px-3 text-sm">
                    <option value="">Not set</option>
                    {GOVERNORATES.map((g) => (
                        <option key={g.name} value={g.name}>{g.name}</option>
                    ))}
                </select>
                <button type="submit" className="h-10 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800">Update</button>
                {near && <span className="text-xs text-zinc-500">Distances and travel costs are estimated from {near}.</span>}
            </form>

            {page.offers.length === 0 ? (
                <p className="mt-8 rounded-xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
                    No shop is selling this item right now.
                </p>
            ) : (
                <>
                    {best != null && near && (
                        <p className="mt-4 text-sm text-zinc-600">
                            Cheapest landed cost: <span className="font-medium text-zinc-900">{tnd(best)}</span>
                        </p>
                    )}
                    <div className="mt-4 space-y-4">
                        {page.offers.map((o) => (
                            <div key={o.publicProductId} className="relative">
                                {best != null && Math.min(o.cost.pickupTotal, o.cost.deliveryTotal ?? Infinity) === best && page.offers.length > 1 && (
                                    <span className="absolute -top-2.5 left-4 z-10 rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-medium text-white">
                                        Best landed cost
                                    </span>
                                )}
                                <OfferCard offer={o} />
                            </div>
                        ))}
                    </div>
                </>
            )}
        </div>
    )
}

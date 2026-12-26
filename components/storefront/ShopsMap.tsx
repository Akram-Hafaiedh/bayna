"use client"
// components/storefront/ShopsMap.tsx
// The shops selling one product: the list, and beside it (above it on a phone) a map of where they are.
// Pointing at a shop in the list highlights its pin.
import { useState } from "react"
import dynamic from "next/dynamic"
import type { MapLang } from "@/lib/map/basemap"
import type { LatLng } from "@/lib/shared/geo"

export type ShopPin = {
    id: string
    /** The shop's place in the list under the map */
    rank: number
    name: string
    /** On the pin: the distance, or the city while the buyer's place is unknown */
    label: string
    detail: string
    href: string
    point: LatLng
    best: boolean
    /** Cannot serve the chosen quantity */
    muted: boolean
}

export type ShopsMapProps = {
    pins: ShopPin[]
    buyer: LatLng | null
    lang: MapLang
    /** The shop the buyer is pointing at in the list */
    activeId: string | null
    texts: { visit: string; fit: string; buyer: string }
}

const View = dynamic<ShopsMapProps>(() => import("./ShopsMapView"), {
    ssr: false,
    loading: () => <div className="h-full w-full animate-pulse bg-[#E8E4D8]" />,
})

type Props = Omit<ShopsMapProps, "activeId"> & {
    title: string
    hint: string
    /** How many shops are not on the map, in words */
    missing: string | null
    /** The list. Each shop's element carries data-offer-id */
    children: React.ReactNode
}

export default function ShopsWithMap({ pins, buyer, lang, texts, title, hint, missing, children }: Props) {
    const [activeId, setActiveId] = useState<string | null>(null)
    const point = (target: EventTarget) => setActiveId((target as Element).closest<HTMLElement>("[data-offer-id]")?.dataset.offerId ?? null)
    if (pins.length === 0) return children

    return (
        <div className="grid grid-cols-1 items-start gap-x-7 gap-y-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div onPointerOver={(e) => point(e.target)} onPointerLeave={() => setActiveId(null)} onFocus={(e) => point(e.target)} onBlur={() => setActiveId(null)}>
                {children}
            </div>
            <section aria-labelledby="map-title" className="order-first flex flex-col overflow-hidden rounded-[20px] border border-line bg-card lg:sticky lg:top-24 lg:order-none lg:h-[min(calc(100vh-7.5rem),760px)]">
                <div className="px-5 py-4">
                    <h2 id="map-title" className="font-account-title text-xl font-bold tracking-[-0.01em]">{title}</h2>
                    <p className="mt-1 text-[13.5px] text-muted">{hint}</p>
                </div>
                {/* Left to right even in Arabic: Leaflet places everything from the left edge */}
                <div dir="ltr" className="relative h-[340px] md:h-[420px] lg:h-auto lg:min-h-0 lg:flex-1">
                    <View pins={pins} buyer={buyer} lang={lang} texts={texts} activeId={activeId} />
                </div>
                {missing && <p className="px-5 py-3 text-[13px] text-muted">{missing}</p>}
            </section>
        </div>
    )
}

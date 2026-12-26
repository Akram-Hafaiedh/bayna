"use client"
// components/storefront/ShopsMapView.tsx
// The Leaflet map of the compare page. Loaded only in the browser (see ShopsMap), because Leaflet needs `window`.
// Every pin says how far its shop is, so the trip is clear without opening anything.
import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import L from "leaflet"
import { CircleMarker, MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from "react-leaflet"
import "leaflet/dist/leaflet.css"
import { distanceKm, type LatLng } from "@/lib/shared/geo"
import type { ShopPin, ShopsMapProps } from "./ShopsMap"

const at = (p: LatLng): [number, number] => [p.latitude, p.longitude]

/** Where the label sits around its point: shops close together get different sides, so they do not cover each other. */
const SIDES = ["translate(-50%,-135%)", "translate(14px,-50%)", "translate(-50%,35%)", "translate(calc(-100% - 14px),-50%)"]
const NEIGHBOUR_KM = 40

function pinIcon(pin: ShopPin, side: number, active: boolean): L.DivIcon {
    // Built as elements, never as an HTML string: a city name is typed by the shop
    const root = document.createElement("div")
    const dot = document.createElement("div")
    dot.style.cssText = `position:absolute;width:12px;height:12px;border-radius:50%;transform:translate(-50%,-50%);border:2px solid #fff;box-shadow:0 1px 3px rgba(10,42,48,.5);background:${pin.best ? "#E9A23B" : pin.muted ? "#8B9896" : "#0E4F57"}`
    const label = document.createElement("div")
    label.style.cssText = `position:absolute;display:flex;align-items:center;gap:6px;white-space:nowrap;border-radius:999px;padding:3px 10px 3px 4px;font-size:13px;font-weight:700;line-height:1.4;box-shadow:0 2px 8px rgba(10,42,48,.3);transform:${SIDES[side % SIDES.length]};color:${pin.best ? "#0A2A30" : "#fff"};background:${pin.best ? "#E9A23B" : pin.muted ? "#5B6D6B" : "#0E4F57"}`
    if (active) label.style.boxShadow = "0 0 0 3px #fff, 0 0 0 6px #0A2A30"
    const rank = document.createElement("span")
    rank.style.cssText = "display:flex;align-items:center;justify-content:center;min-width:20px;height:20px;border-radius:999px;background:#fff;color:#0A2A30;font-size:12px"
    rank.textContent = String(pin.rank)
    const text = document.createElement("span")
    text.dir = "auto"
    text.textContent = pin.label
    label.append(rank, text)
    root.append(dot, label)
    return L.divIcon({ className: "", html: root, iconSize: [0, 0] })
}

function Fit({ points, request }: { points: LatLng[]; request: number }) {
    const map = useMap()
    useEffect(() => {
        map.fitBounds(L.latLngBounds(points.map(at)), { padding: [56, 56], maxZoom: 12, animate: request > 0 })
    }, [map, points, request])
    return null
}

let mounts = 0

export default function ShopsMapView({ pins, buyer, texts, activeId }: ShopsMapProps) {
    // A fresh map each time the page is shown: Leaflet cannot be re-attached to a node React hid (see LocationMap)
    const [instance, setInstance] = useState(0)
    const [fit, setFit] = useState(0)
    useEffect(() => {
        const frame = requestAnimationFrame(() => setInstance(++mounts))
        return () => {
            cancelAnimationFrame(frame)
            setInstance(0)
        }
    }, [])

    const points = useMemo(() => [...pins.map((p) => p.point), ...(buyer ? [buyer] : [])], [pins, buyer])
    const markers = useMemo(
        () => pins.map((pin, i) => ({ pin, icon: pinIcon(pin, pins.slice(0, i).filter((p) => distanceKm(p.point, pin.point) < NEIGHBOUR_KM).length, pin.id === activeId) })),
        [pins, activeId]
    )
    if (instance === 0) return <div className="h-full w-full animate-pulse bg-[#E8E4D8]" />

    return (
        <>
            <MapContainer key={instance} center={at(points[0])} zoom={8} scrollWheelZoom={false} style={{ height: "100%", width: "100%", zIndex: 0, fontFamily: "inherit" }}>
                <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <Fit points={points} request={fit} />
                {buyer && pins.map((p) => (
                    <Polyline key={p.id} positions={[at(buyer), at(p.point)]} interactive={false} pathOptions={{ color: p.best ? "#C9830F" : "#0E4F57", weight: 3, opacity: p.muted ? 0.35 : 0.8, dashArray: "1 8", lineCap: "round" }} />
                ))}
                {buyer && (
                    <CircleMarker center={at(buyer)} radius={9} pathOptions={{ color: "#fff", weight: 3, fillColor: "#0A2A30", fillOpacity: 1 }}>
                        <Popup>{texts.buyer}</Popup>
                    </CircleMarker>
                )}
                {markers.map(({ pin, icon }) => (
                    <Marker key={pin.id} position={at(pin.point)} icon={icon} title={pin.name} zIndexOffset={pin.id === activeId ? 2000 : pin.best ? 1000 : -pin.rank}>
                        <Popup>
                            <span className="block text-[15px] font-bold text-ink">{pin.name}</span>
                            <span className="my-1 block text-[13px] text-muted">{pin.detail}</span>
                            <Link href={pin.href} className="text-[13px] font-bold underline">{texts.visit}</Link>
                        </Popup>
                    </Marker>
                ))}
            </MapContainer>
            <button type="button" onClick={() => setFit((n) => n + 1)} className="absolute right-3 top-3 h-[38px] rounded-full bg-white px-4 text-[13px] font-bold text-ink shadow-[0_2px_8px_rgba(10,42,48,0.25)] hover:bg-warm">
                {texts.fit}
            </button>
        </>
    )
}

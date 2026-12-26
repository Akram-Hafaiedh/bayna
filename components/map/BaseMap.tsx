"use client"
// components/map/BaseMap.tsx
// The background of every Leaflet map in the app: put it inside <MapContainer>. Browser only, like Leaflet.
import { useEffect } from "react"
import L from "leaflet"
import { useMap } from "react-leaflet"
import maplibregl, { type StyleSpecification } from "maplibre-gl"
import { MaplibreGL } from "@maplibre/maplibre-gl-leaflet"
import "maplibre-gl/dist/maplibre-gl.css"
import { FALLBACK_ATTRIBUTION, FALLBACK_URL, inLanguage, STYLE_ATTRIBUTION, STYLE_URL, type MapLang } from "@/lib/map/basemap"

// Joins and orders Arabic letters, which the map cannot do alone. Loaded only when the map is in Arabic.
const RTL_PLUGIN = "/map/mapbox-gl-rtl-text.js"

function hasWebGL(): boolean {
    const gl = document.createElement("canvas").getContext("webgl2")
    gl?.getExtension("WEBGL_lose_context")?.loseContext()
    return gl !== null
}

export default function BaseMap({ lang }: { lang: MapLang }) {
    const map = useMap()
    useEffect(() => {
        const stop = new AbortController()
        let layer: L.Layer | null = null
        const show = (next: L.Layer) => {
            layer = next.addTo(map)
        }
        async function load() {
            try {
                if (!hasWebGL()) throw new Error("No WebGL")
                const res = await fetch(STYLE_URL, { signal: stop.signal })
                if (!res.ok) throw new Error(`Map style: ${res.status}`)
                const style = (await res.json()) as StyleSpecification
                if (lang === "ar" && maplibregl.getRTLTextPluginStatus() === "unavailable") {
                    await maplibregl.setRTLTextPlugin(new URL(RTL_PLUGIN, location.origin).href, false)
                }
                if (stop.signal.aborted) return
                show(new MaplibreGL({ style: inLanguage(style, lang), attributionControl: false }))
                map.attributionControl?.addAttribution(STYLE_ATTRIBUTION)
            } catch {
                if (!stop.signal.aborted) show(L.tileLayer(FALLBACK_URL, { attribution: FALLBACK_ATTRIBUTION }))
            }
        }
        void load()
        return () => {
            stop.abort()
            layer?.remove()
            map.attributionControl?.removeAttribution(STYLE_ATTRIBUTION)
        }
    }, [map, lang])
    return null
}

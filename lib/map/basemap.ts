// lib/map/basemap.ts
// Which map is drawn behind the pins, and in which language. To change provider, change this file.
// OpenFreeMap (https://openfreemap.org): free, no key, commercial use allowed, no guarantee of service. When it
// cannot be loaded, BaseMap falls back to OpenStreetMap's own images (names in the local languages).
import type { StyleSpecification } from "maplibre-gl"

export type MapLang = "en" | "fr" | "ar"

export const STYLE_URL = "https://tiles.openfreemap.org/styles/bright"
export const STYLE_ATTRIBUTION =
    '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'

export const FALLBACK_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png"
export const FALLBACK_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'

const NAMES: Record<MapLang, string[]> = {
    fr: ["name:fr", "name:latin", "name"],
    en: ["name:en", "name_en", "name:latin", "name"],
    ar: ["name:ar", "name"],
}

/** The same map with every place name in one language, instead of two scripts side by side. */
export function inLanguage(style: StyleSpecification, lang: MapLang): StyleSpecification {
    const name = ["coalesce", ...NAMES[lang].map((key) => ["get", key])]
    return {
        ...style,
        layers: style.layers.map((layer) =>
            layer.type === "symbol" && JSON.stringify(layer.layout?.["text-field"] ?? "").includes('"name')
                ? ({ ...layer, layout: { ...layer.layout, "text-field": name } } as typeof layer)
                : layer
        ),
    }
}

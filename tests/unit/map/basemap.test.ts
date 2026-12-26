// tests/unit/map/basemap.test.ts
// Run: npm run test:unit
import { test } from "vitest"
import assert from "node:assert/strict"
import type { StyleSpecification } from "maplibre-gl"
import { inLanguage } from "@/lib/map/basemap"

const style = {
    version: 8,
    sources: {},
    layers: [
        { id: "land", type: "background" },
        { id: "city", type: "symbol", source: "m", layout: { "text-field": ["concat", ["get", "name:latin"], ["get", "name:nonlatin"]], "text-size": 12 } },
        { id: "road-number", type: "symbol", source: "m", layout: { "text-field": ["get", "ref"] } },
    ],
} as unknown as StyleSpecification

test("place names use one language; road numbers and other layers are left alone", () => {
    const fr = inLanguage(style, "fr").layers as unknown as { layout?: Record<string, unknown> }[]
    assert.deepEqual(fr[1].layout, { "text-field": ["coalesce", ["get", "name:fr"], ["get", "name:latin"], ["get", "name"]], "text-size": 12 })
    assert.equal(fr[0], style.layers[0])
    assert.equal(fr[2], style.layers[2])
    const ar = inLanguage(style, "ar").layers as unknown as { layout?: Record<string, unknown> }[]
    assert.deepEqual(ar[1].layout?.["text-field"], ["coalesce", ["get", "name:ar"], ["get", "name"]])
})

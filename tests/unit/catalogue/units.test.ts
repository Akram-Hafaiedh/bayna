import { describe, expect, it } from "vitest"
import { amountIn, convert, packText, parseContent, parseUnit, pricePerContent, soldByEn, type UnitInfo } from "@/lib/catalogue/units"
import { parseUnitFields, unitCode } from "@/lib/catalogue/unit-input"
import { cleanQtyText, fitsDecimals, formatQty, minQty, readQty, roundUpTo } from "@/lib/shared/quantity"

const u = (code: string, kind: UnitInfo["kind"], factor: number, decimals: number, label: string, isActive = true): UnitInfo => ({ code, name: code, label: { en: label, fr: label, ar: label }, kind, factor, decimals, isActive })
const units = [u("BAG", "COUNT", 1, 0, "bag"), u("PIECE", "COUNT", 1, 0, "piece"), u("KILOGRAM", "WEIGHT", 1, 3, "kg"), u("TON", "WEIGHT", 1000, 3, "ton"), u("METER", "LENGTH", 1, 2, "m"), u("OLD", "COUNT", 1, 0, "old", false)]
const bag = (contentQty: number | null, contentUnit: string | null) => ({ unit: "BAG", contentQty, contentUnit })

describe("units", () => {
    it("converts only between units that measure the same thing", () => {
        expect(convert(units, "TON", "KILOGRAM")).toBe(1000)
        expect(convert(units, "TON", "METER")).toBeNull()
        expect(convert(units, "BAG", "PIECE")).toBeNull()
    })
    it("knows how much a package holds", () => {
        expect(amountIn(units, bag(50, "KILOGRAM"), "KILOGRAM")).toBe(50)
        expect(amountIn(units, bag(0.05, "TON"), "KILOGRAM")).toBe(50)
        expect(amountIn(units, bag(null, null), "KILOGRAM")).toBeNull()
        expect(amountIn(units, { unit: "TON", contentQty: null, contentUnit: null }, "KILOGRAM")).toBe(1000)
    })
    it("gives the price of one kg", () => {
        expect(pricePerContent(units, bag(50, "KILOGRAM"), 11)).toEqual({ amount: 0.22, unit: "KILOGRAM" })
        expect(pricePerContent(units, bag(null, null), 11)).toBeNull()
    })
    it("writes what is sold", () => {
        expect(soldByEn(units, bag(50, "KILOGRAM"))).toBe("bag of 50 kg")
        expect(packText(units, { name: "Pallet", size: 40 }, "BAG", "en")).toBe("Pallet (40 × bag)")
    })
    it("accepts a switched off unit only where it was already chosen", () => {
        expect(parseUnit("BAG", units)).toEqual({ ok: true, value: "BAG" })
        expect(parseUnit("OLD", units).ok).toBe(false)
        expect(parseUnit("OLD", units, "OLD").ok).toBe(true)
        expect(parseUnit("bag", units).ok).toBe(false)
    })
    it("lets only a package have a content, in another unit", () => {
        expect(parseContent("50", "KILOGRAM", "BAG", units)).toEqual({ ok: true, value: { contentQty: 50, contentUnit: "KILOGRAM" } })
        expect(parseContent("", "KILOGRAM", "BAG", units)).toEqual({ ok: true, value: { contentQty: null, contentUnit: null } })
        expect(parseContent("50", "KILOGRAM", "TON", units).ok).toBe(false)
        expect(parseContent("5", "BAG", "BAG", units).ok).toBe(false)
        expect(parseContent("0", "KILOGRAM", "BAG", units).ok).toBe(false)
    })
})

describe("the platform team's unit form", () => {
    const form = { name: "Pound", labelEn: "lb", labelFr: "lb", labelAr: "رطل", kind: "WEIGHT", factor: "0,4536", decimals: "2" }
    it("reads a new unit", () => {
        expect(parseUnitFields(form)).toEqual({ ok: true, value: { ...form, factor: 0.4536, decimals: 2, isActive: true } })
        expect(unitCode("Square meter (m²)")).toBe("SQUARE_METER")
    })
    it("counts packages one by one, whatever size was typed", () => {
        const r = parseUnitFields({ ...form, kind: "COUNT", factor: "12" })
        expect(r.ok && r.value.factor).toBe(1)
    })
    it("keeps the meaning of a unit in use", () => {
        const inUse = { kind: "WEIGHT", factor: 0.4536, decimals: 2 } as const
        expect(parseUnitFields({ ...form, labelEn: "pound" }, inUse).ok).toBe(true)
        expect(parseUnitFields({ ...form, factor: 0.5 }, inUse).ok).toBe(false)
        expect(parseUnitFields({ ...form, decimals: 1 }, inUse).ok).toBe(false)
    })
    it("refuses missing labels and strange numbers", () => {
        expect(parseUnitFields({ ...form, labelAr: " " }).ok).toBe(false)
        expect(parseUnitFields({ ...form, factor: "-1" }).ok).toBe(false)
        expect(parseUnitFields({ ...form, decimals: "4" }).ok).toBe(false)
    })
})

describe("quantities", () => {
    it("reads and writes them with a comma", () => {
        expect(formatQty(2.5)).toBe("2,5")
        expect(readQty("2,5")).toBe(2.5)
        expect(readQty("2.5")).toBe(2.5)
        expect(cleanQtyText("2,5x", 0)).toMatch(/^\d*$/)
    })
    it("knows the decimals and the least of a unit", () => {
        expect(fitsDecimals(2.5, 0)).toBe(false)
        expect(fitsDecimals(2.125, 3)).toBe(true)
        expect(minQty(null, 0)).toBe(1)
        expect(minQty(null, 3)).toBe(0.001)
        expect(roundUpTo(0.1 + 0.2, 1)).toBe(0.3)
    })
})

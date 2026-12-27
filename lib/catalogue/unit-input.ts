// lib/catalogue/unit-input.ts
// Checks a unit coming from the platform team's form. Pure (unit tested).
import { fail, ok, type Parsed } from "@/lib/shared/parse"
import { UNIT_KINDS, type UnitKindValue } from "./units"

export type UnitFields = {
    name: string
    labelEn: string
    labelFr: string
    labelAr: string
    kind: UnitKindValue
    factor: number
    decimals: number
    isActive: boolean
}

/** A unit already used by products or orders: what it means can no longer change under them. */
export type UnitInUse = Pick<UnitFields, "kind" | "factor" | "decimals">

export function parseUnitFields(body: Record<string, unknown>, inUse: UnitInUse | null = null): Parsed<UnitFields> {
    const text = (key: string, max: number) => {
        const v = typeof body[key] === "string" ? body[key].trim() : ""
        return v && v.length <= max ? v : null
    }
    const name = text("name", 60)
    if (!name) return fail("Name is required (60 characters at most)")
    const labelEn = text("labelEn", 20)
    const labelFr = text("labelFr", 20)
    const labelAr = text("labelAr", 20)
    if (!labelEn || !labelFr || !labelAr) return fail("The short label is required in English, French and Arabic (20 characters at most)")

    const kind = UNIT_KINDS.find((k) => k === body.kind)
    if (!kind) return fail("Choose what the unit measures")

    // A package or a piece is counted, so it is worth nothing in kg or m
    const raw = kind === "COUNT" ? 1 : Number(typeof body.factor === "string" ? body.factor.replace(",", ".") : body.factor)
    const factor = Math.round(raw * 1e6) / 1e6
    if (!Number.isFinite(factor) || factor <= 0 || factor > 1_000_000) return fail("The size must be a number above 0")

    const decimals = Number(body.decimals)
    if (body.decimals === "" || !Number.isInteger(decimals) || decimals < 0 || decimals > 3) return fail("Decimals must be 0, 1, 2 or 3")

    if (inUse) {
        if (kind !== inUse.kind || factor !== inUse.factor) return fail("This unit is in use, so what it measures and its size cannot change. Add a new unit instead.")
        if (decimals < inUse.decimals) return fail("This unit is in use, so it cannot allow fewer decimals than before")
    }
    return ok({ name, labelEn, labelFr, labelAr, kind, factor, decimals, isActive: body.isActive !== false })
}

/** The code is made from the English name and never changes: "Square meter (m²)" is SQUARE_METER. */
export const unitCode = (name: string) =>
    name.replace(/\(.*?\)/g, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30)

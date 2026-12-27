// lib/catalogue/units.ts
// What a quantity counts: kg, m², bag... The units are rows managed by the platform team (table Unit); this
// file is the logic around them. Pure, so the browser uses it too. Loading them: unit-store.ts on the server,
// components/units/UnitsProvider.tsx in the browser.
import { formatQty, fitsDecimals, roundQty } from "@/lib/shared/quantity"
import { fail, isBlank, ok, type Parsed } from "@/lib/shared/parse"

export const UNIT_KINDS = ["COUNT", "WEIGHT", "LENGTH", "AREA", "VOLUME"] as const
export type UnitKindValue = (typeof UNIT_KINDS)[number]

export type UnitInfo = {
    code: string
    /** Full name for the back office: "Square meter (m²)" */
    name: string
    /** Short label: "m²", "bag" / "sac" / "كيس" */
    label: { en: string; fr: string; ar: string }
    kind: UnitKindValue
    /** Base units (kg, m, m², m³) it is worth; 1 for COUNT */
    factor: number
    decimals: number
    isActive: boolean
}

export type UnitLang = keyof UnitInfo["label"]

export const findUnit = (units: readonly UnitInfo[], code: string | null | undefined) => units.find((u) => u.code === code)
export const unitLabel = (units: readonly UnitInfo[], code: string, lang: UnitLang = "en") => findUnit(units, code)?.label[lang] ?? code.toLowerCase()
export const unitName = (units: readonly UnitInfo[], code: string) => findUnit(units, code)?.name ?? code
export const unitDecimals = (units: readonly UnitInfo[], code: string) => findUnit(units, code)?.decimals ?? 0

/** For a dropdown: the units in use, plus the one already chosen even if it was switched off since */
export const unitOptions = (units: readonly UnitInfo[], current?: string) =>
    units.filter((u) => u.isActive || u.code === current).map((u) => ({ value: u.code, label: u.name }))

/** How many `to` one `from` is worth (a ton is 1000 kg), or null when they measure different things. */
export function convert(units: readonly UnitInfo[], from: string, to: string): number | null {
    if (from === to) return 1
    const a = findUnit(units, from)
    const b = findUnit(units, to)
    if (!a || !b || a.kind === "COUNT" || a.kind !== b.kind) return null
    return a.factor / b.factor
}

/** What a product is sold by, and what that holds: a BAG of 50 KILOGRAM */
export type Sold = { unit: string; contentQty: number | null; contentUnit: string | null }

/** The content, ignored when the unit is a measure: only a package holds something (a catalogue unit can change). */
function contentOf(units: readonly UnitInfo[], sold: Sold): { qty: number; unit: string } | null {
    if (sold.contentQty === null || sold.contentUnit === null || findUnit(units, sold.unit)?.kind !== "COUNT") return null
    return { qty: sold.contentQty, unit: sold.contentUnit }
}

/** How many `target` one unit sold holds: 50 for a 50 kg bag in kg. Null when unknown. */
export function amountIn(units: readonly UnitInfo[], sold: Sold, target: string): number | null {
    const direct = convert(units, sold.unit, target)
    if (direct !== null) return direct
    const content = contentOf(units, sold)
    const each = content && convert(units, content.unit, target)
    return content && each !== null ? content.qty * each : null
}

type T = (key: string, vars?: Record<string, string | number>) => string

/** "bag", or "bag of 50 kg" when the content is known. `t` reads the storefront texts. */
export function soldBy(units: readonly UnitInfo[], sold: Sold, lang: UnitLang, t: T): string {
    const unit = unitLabel(units, sold.unit, lang)
    const content = contentOf(units, sold)
    return content ? t("unit.holding", { unit, n: formatQty(content.qty), content: unitLabel(units, content.unit, lang) }) : unit
}

/** The same for the back office, which is in English. */
export const soldByEn = (units: readonly UnitInfo[], sold: Sold) => soldBy(units, sold, "en", (_, v) => `${v?.unit} of ${v?.n} ${v?.content}`)

/** A quantity as a buyer reads it: "2,5 ton", but "20" for bags and pieces, which the product already names */
export const qtyText = (units: readonly UnitInfo[], n: number, code: string, lang: UnitLang) =>
    findUnit(units, code)?.kind === "COUNT" ? formatQty(n) : `${formatQty(n)} ${unitLabel(units, code, lang)}`

/** "Pallet (40 × bag)" */
export const packText = (units: readonly UnitInfo[], pack: { name: string; size: number }, unit: string, lang: UnitLang) =>
    `${pack.name} (${formatQty(pack.size)} × ${unitLabel(units, unit, lang)})`

/** The price of one kg (or m, L...) when a package says what it holds. */
export function pricePerContent(units: readonly UnitInfo[], sold: Sold, price: number): { amount: number; unit: string } | null {
    const content = contentOf(units, sold)
    return content && { amount: roundQty(price / content.qty), unit: content.unit }
}

export function parseUnit(v: unknown, units: readonly UnitInfo[], current?: string): Parsed<string> {
    const unit = typeof v === "string" ? findUnit(units, v) : undefined
    return unit && (unit.isActive || unit.code === current) ? ok(unit.code) : fail("Invalid unit")
}

export type Content = { contentQty: number | null; contentUnit: string | null }

/** What one unit holds, from a request: an amount and its unit, or both empty. */
export function parseContent(qty: unknown, contentUnit: unknown, soldUnit: string, units: readonly UnitInfo[]): Parsed<Content> {
    if (isBlank(qty)) return ok({ contentQty: null, contentUnit: null })
    const unit = parseUnit(contentUnit, units, typeof contentUnit === "string" ? contentUnit : undefined)
    if (!unit.ok) return fail("Choose the unit of the content")
    if (findUnit(units, soldUnit)?.kind !== "COUNT") return fail("Only a package (a bag, a box, a roll...) has a content")
    if (unit.value === soldUnit) return fail("The content must be in another unit than the one you sell by")
    const n = typeof qty === "number" || typeof qty === "string" ? Number(qty) : NaN
    if (!Number.isFinite(n) || n <= 0 || n > 1_000_000 || !fitsDecimals(n, 3)) return fail("The content must be a number above 0 with at most 3 decimals")
    return ok({ contentQty: roundQty(n), contentUnit: unit.value })
}

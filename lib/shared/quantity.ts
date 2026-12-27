// lib/shared/quantity.ts
// Quantities have up to three decimals (2.5 tons, 12.75 m²). The database keeps them exact (Decimal); the
// application works with numbers rounded to three decimals. Pure, so the browser uses it too.
import { fail, isBlank, ok, type Parsed } from "@/lib/shared/parse"

/** Largest quantity accepted in one go (fits the database's numeric(14,3) with room to add). */
export const MAX_QUANTITY = 1_000_000_000

/** 0.1 + 0.2 -> 0.3 */
export const roundQty = (n: number): number => Math.round(n * 1000) / 1000

/** A quantity from the database (a Decimal) or a sum of them; nothing counts as 0. */
export const toQty = (v: { toString(): string } | null | undefined): number => (v === null || v === undefined ? 0 : roundQty(Number(v.toString())))
export const toQtyOrNull = (v: { toString(): string } | null | undefined): number | null => (v === null || v === undefined ? null : toQty(v))

/** As people read it, with the decimal comma the prices use: 2.5 -> "2,5" */
export const formatQty = (n: number): string => String(roundQty(n)).replace(".", ",")

/** The smallest amount a unit can be split into: 1 for a bag, 0.001 for a ton */
export const smallestQty = (decimals: number): number => 1 / 10 ** decimals

/** The least a buyer can order: the shop's minimum, else the smallest amount of the unit */
export const minQty = (minOrderQty: number | null, decimals: number): number => minOrderQty ?? smallestQty(decimals)

/** Has at most this many decimals */
export const fitsDecimals = (n: number, decimals: number): boolean => Math.abs(n * 10 ** decimals - Math.round(n * 10 ** decimals)) < 1e-6

/** Up to the next amount the unit allows: 12.2 bags -> 13 */
export const roundUpTo = (n: number, decimals: number): number => roundQty(Math.ceil(n * 10 ** decimals - 1e-6) / 10 ** decimals)

/** What a person typed, "2,5" or "2.5"; null when it is not a number */
export function readQty(text: string): number | null {
    const s = text.trim().replace(",", ".")
    return /^\d+(\.\d*)?$|^\.\d+$/.test(s) ? Number(s) : null
}

/** Removes everything a quantity box cannot hold while typing */
export function cleanQtyText(text: string, decimals: number): string {
    if (decimals === 0) return text.replace(/\D/g, "").slice(0, 7)
    const [whole, ...rest] = text.replace(/[^\d.,]/g, "").split(/[.,]/)
    return rest.length === 0 ? whole.slice(0, 7) : `${whole.slice(0, 7)},${rest.join("").slice(0, decimals)}`
}

type Rule = { label: string; decimals: number; sign: "positive" | "zero" | "signed" }

/** A quantity from a request, with the decimals its unit allows. */
export function parseQty(v: unknown, { label, decimals, sign }: Rule): Parsed<number> {
    const kind = decimals === 0 ? "a whole number" : `a number with at most ${decimals} decimals`
    const range = sign === "positive" ? (decimals === 0 ? " of at least 1" : ", above 0") : sign === "zero" ? ", 0 or more" : ", not 0"
    const bad = () => fail<number>(`${label} must be ${kind}${range}`)
    if ((typeof v !== "number" && typeof v !== "string") || isBlank(v) || (typeof v === "string" && v.trim() === "")) return bad()
    const n = Number(v)
    if (!Number.isFinite(n) || Math.abs(n) > MAX_QUANTITY || !fitsDecimals(n, decimals)) return bad()
    if (sign === "positive" ? n <= 0 : sign === "zero" ? n < 0 : n === 0) return bad()
    return ok(roundQty(n))
}

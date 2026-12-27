// lib/inventory/stock-rules.ts
// The rules of stock, with no database: how a movement changes a quantity, what a transfer needs, and
// when a warehouse may be deleted, archived or made the default. Pure (unit tested); the database side
// is lib/inventory/stock-actions.ts.
import { fail, ok, type Parsed } from "@/lib/shared/parse"
import { formatQty, MAX_QUANTITY, parseQty, roundQty } from "@/lib/shared/quantity"

export const MOVEMENT_TYPES = ["RECEIVED", "SOLD", "ADJUSTED", "RETURNED", "COUNTED", "TRANSFER_IN", "TRANSFER_OUT"] as const
export type MovementType = (typeof MOVEMENT_TYPES)[number]

/**
 * What a shop may do by hand. RETURNED can be recorded by hand too (an order return that went wrong, a
 * walk-in return); when orders exist they write the same type with the order attached. SOLD belongs to
 * orders and TRANSFER_* to the transfer action.
 */
export const MANUAL_TYPES = ["RECEIVED", "RETURNED", "ADJUSTED", "COUNTED"] as const
export type ManualType = (typeof MANUAL_TYPES)[number]

export const MOVEMENT_LABEL: Record<MovementType, string> = {
    RECEIVED: "Received",
    SOLD: "Sold",
    ADJUSTED: "Adjusted",
    RETURNED: "Returned",
    COUNTED: "Counted",
    TRANSFER_IN: "Transferred in",
    TRANSFER_OUT: "Transferred out",
}

export const isMovementType = (v: unknown): v is MovementType => typeof v === "string" && (MOVEMENT_TYPES as readonly string[]).includes(v)
export const isManualType = (v: unknown): v is ManualType => typeof v === "string" && (MANUAL_TYPES as readonly string[]).includes(v)

export { MAX_QUANTITY }

/** Above 0. `decimals` is what the product's unit allows (0: whole numbers only). */
export const parseQuantity = (v: unknown, label = "Quantity", decimals = 0) => parseQty(v, { label, decimals, sign: "positive" })

/** 0 or more (a counted quantity or a stock level can be zero). */
export const parseCount = (v: unknown, label = "Quantity", decimals = 0) => parseQty(v, { label, decimals, sign: "zero" })

/** Plus or minus, not 0 (a manual adjustment). */
export const parseDelta = (v: unknown, label = "Change", decimals = 0) => parseQty(v, { label, decimals, sign: "signed" })

/** The optional reason: trimmed, at most 200 characters, empty means none. */
export function parseReason(v: unknown): Parsed<string | null> {
    if (v === undefined || v === null) return ok(null)
    if (typeof v !== "string") return fail("The reason must be text")
    const t = v.trim()
    if (t.length > 200) return fail("The reason is too long (max 200 characters)")
    return ok(t || null)
}

export type MovementPlan = { delta: number; after: number }

/**
 * What a movement does to a warehouse that holds `current`:
 *   RECEIVED, RETURNED, TRANSFER_IN   add `amount` (positive)
 *   SOLD, TRANSFER_OUT                take `amount` (positive) out
 *   ADJUSTED                          `amount` is the signed change
 *   COUNTED                           `amount` is the counted quantity; the change is the difference
 * Refuses a change that would leave less than zero, or one that changes nothing.
 */
export function planMovement(type: MovementType, current: number, amount: number): Parsed<MovementPlan> {
    let delta: number
    switch (type) {
        case "RECEIVED":
        case "RETURNED":
        case "TRANSFER_IN":
            if (!(amount > 0)) return fail("The quantity must be above 0")
            delta = amount
            break
        case "SOLD":
        case "TRANSFER_OUT":
            if (!(amount > 0)) return fail("The quantity must be above 0")
            delta = -amount
            break
        case "ADJUSTED":
            if (!Number.isFinite(amount) || amount === 0) return fail("The change cannot be 0")
            delta = amount
            break
        case "COUNTED":
            if (!(amount >= 0)) return fail("The counted quantity must be 0 or more")
            delta = roundQty(amount - current)
            if (delta === 0) return fail("The count matches the stock already recorded, so nothing changed")
            break
    }
    const after = roundQty(current + delta)
    if (after < 0) return fail(`Not enough stock: this warehouse holds ${formatQty(current)}`)
    if (after > MAX_QUANTITY) return fail("That quantity is too large")
    return ok({ delta, after })
}

/** A transfer moves stock between two different warehouses of the same shop. */
export function checkTransfer(input: { fromId: string; toId: string; fromCompanyId: string; toCompanyId: string; fromArchived: boolean; toArchived: boolean }): Parsed<true> {
    if (input.fromId === input.toId) return fail("Choose two different warehouses")
    if (input.fromCompanyId !== input.toCompanyId) return fail("Warehouse not found")
    if (input.toArchived) return fail("An archived warehouse takes no new stock")
    if (input.fromArchived) return fail("An archived warehouse has no stock to move")
    return ok(true)
}

export type StockState = "out" | "low" | "ok"

/** Out at 0; low at or below the reorder point (when one is set); otherwise fine. */
export function stockState(quantity: number, reorderPoint: number | null): StockState {
    if (quantity <= 0) return "out"
    if (reorderPoint !== null && quantity <= reorderPoint) return "low"
    return "ok"
}

export type StockAlert = "out" | "low"

/**
 * Does a movement cross a line that deserves a notification? Only the crossing counts, so a product that
 * stays low does not notify again until it has been restocked above its reorder point.
 *   "out"  the product's total went from something to nothing
 *   "low"  the warehouse went from above its reorder point to at or below it (and is not empty)
 * Transfers move stock between a shop's own warehouses and never notify.
 */
export function stockAlert(a: {
    type: MovementType
    productBefore: number
    productAfter: number
    levelBefore: number
    levelAfter: number
    reorderPoint: number | null
}): StockAlert | null {
    if (a.type === "TRANSFER_IN" || a.type === "TRANSFER_OUT") return null
    if (a.productAfter <= 0 && a.productBefore > 0) return "out"
    if (a.reorderPoint !== null && a.levelAfter > 0 && a.levelAfter <= a.reorderPoint && a.levelBefore > a.reorderPoint) return "low"
    return null
}

// ---- warehouses ------------------------------------------------------------------------------

/** A warehouse made by mistake can be deleted; one with any history can only be archived. */
export function checkDelete(w: { isDefault: boolean; movementCount: number }): Parsed<true> {
    if (w.isDefault) return fail("Make another warehouse the default first")
    if (w.movementCount > 0) return fail("This warehouse has stock history, so it cannot be deleted. Archive it instead (its stock must be 0).")
    return ok(true)
}

/** Archive: not the default, not already archived, and empty. */
export function checkArchive(w: { isDefault: boolean; archived: boolean; stockTotal: number }): Parsed<true> {
    if (w.archived) return fail("This warehouse is already archived")
    if (w.isDefault) return fail("Make another warehouse the default first")
    if (w.stockTotal > 0) return fail(`Move its ${formatQty(w.stockTotal)} item${w.stockTotal === 1 ? "" : "s"} of stock to another warehouse first`)
    return ok(true)
}

/** Only a live warehouse can become the default. */
export function checkMakeDefault(w: { archived: boolean; isDefault: boolean }): Parsed<true> {
    if (w.archived) return fail("Restore this warehouse before making it the default")
    if (w.isDefault) return fail("It is already the default")
    return ok(true)
}

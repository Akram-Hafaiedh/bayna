// lib/billing/addons.ts
// Add-ons: things a business buys on top of its plan (extra seats, shops, products).
// A confirmed BillingInvoice of kind ADD_ON creates SubscriptionAddOn rows; the allowance
// they give is added to the plan's limit everywhere limits are checked (plan-limits.ts).
// Prices are per plan and per billing period, kept in AddOn.prices (Json):
//   { "monthly": { "PRO": 10, "BUSINESS": 8 }, "yearly": { "PRO": 100, "BUSINESS": 80 } }
// A missing price means "not sold self-serve" — the purchase API refuses it.
import { prisma } from "@/lib/prisma"
import { FREE_PLAN_KEY, LIMIT_KEYS, type LimitKey } from "@/lib/plans/plans"
import type { InvoicePeriod } from "./invoices"

export type AddOnPrices = { monthly?: Record<string, number>; yearly?: Record<string, number> }

export type AddOnDefinition = {
    key: string
    name: string
    description: string
    limitKey: LimitKey
    unitQty: number
    sortOrder: number
}

/** The add-ons sold at launch. Prices start empty ("price on request") until set with
 *  `npm run db:set-addon-price`; the seeder creates the rows, this file is the catalog. */
export const DEFAULT_ADDONS: readonly AddOnDefinition[] = [
    {
        key: "EXTRA_SEAT",
        name: "Extra team seat",
        description: "One more person who can work in the business or its shops.",
        limitKey: "teamSeats",
        unitQty: 1,
        sortOrder: 0,
    },
    {
        key: "EXTRA_SHOP",
        name: "Extra shop",
        description: "One more shop under the business.",
        limitKey: "shops",
        unitQty: 1,
        sortOrder: 1,
    },
    {
        key: "EXTRA_PRODUCTS_500",
        name: "Extra 500 products",
        description: "Room for 500 more products across the business's shops.",
        limitKey: "products",
        unitQty: 500,
        sortOrder: 2,
    },
]

/** Prices read from the database (Json), validated: known periods, plan keys, positive numbers. */
export function parseAddonPrices(raw: unknown): AddOnPrices {
    const out: AddOnPrices = {}
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out
    for (const period of ["monthly", "yearly"] as const) {
        const bucket = (raw as Record<string, unknown>)[period]
        if (!bucket || typeof bucket !== "object" || Array.isArray(bucket)) continue
        const prices: Record<string, number> = {}
        for (const [planKey, v] of Object.entries(bucket as Record<string, unknown>)) {
            if (typeof v === "number" && Number.isFinite(v) && v > 0) prices[planKey] = v
        }
        out[period] = prices
    }
    return out
}

/** What one unit of this add-on costs this plan for this period; null = not sold self-serve. */
export function addonPrice(addon: { prices: unknown }, planKey: string, period: InvoicePeriod): number | null {
    const prices = parseAddonPrices(addon.prices)
    const v = prices[period]?.[planKey]
    return typeof v === "number" ? v : null
}

/** How much extra of each limit the business's confirmed add-ons give, per limit key. */
export async function addonAllowanceFor(businessId: string): Promise<Record<LimitKey, number>> {
    const rows = await prisma.subscriptionAddOn.findMany({
        where: { businessId },
        select: { quantity: true, addOn: { select: { limitKey: true, unitQty: true } } },
    })
    const out = Object.fromEntries(LIMIT_KEYS.map((k) => [k, 0])) as Record<LimitKey, number>
    for (const r of rows) {
        const key = r.addOn.limitKey as LimitKey
        if (key in out) out[key] += r.addOn.unitQty * r.quantity
    }
    return out
}

/** The limit that actually applies: the plan's, plus confirmed add-ons — but only on a paid
 *  plan (add-ons are sold to paid plans only; they lapse if the business falls back to FREE). */
export async function effectiveLimit(
    businessId: string,
    planKey: string,
    planLimit: number | null,
    limitKey: LimitKey
): Promise<number | null> {
    if (planLimit === null || planKey === FREE_PLAN_KEY) return planLimit
    const allowance = await addonAllowanceFor(businessId)
    return planLimit + (allowance[limitKey] ?? 0)
}

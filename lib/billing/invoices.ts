// lib/billing/invoices.ts
// Billing invoices: a business asks for a plan change (or cancellation), gets an invoice,
// and the plan only moves when the platform team confirms the payment arrived. Until a payment
// provider is integrated, confirmation is manual (admin area); the same helpers will serve the
// future webhook. Server only.
import type { Tx } from "@/lib/audit/run"
import { FREE_PLAN_KEY } from "@/lib/plans/plans"

export type InvoicePeriod = "monthly" | "yearly"

export const INVOICE_DUE_DAYS = 7

/** The price an invoice charges for this plan and period; null = "price on request" (no self-serve). */
export function invoiceAmount(
    plan: { priceMonthly: number | null; priceYearly: number | null },
    period: InvoicePeriod
): number | null {
    return period === "yearly" ? plan.priceYearly : plan.priceMonthly
}

/** BY-2026-0007 style number, sequential per year. The unique constraint catches the rare race. */
export async function nextInvoiceNumber(tx: Tx): Promise<string> {
    const year = new Date().getFullYear()
    const prefix = `BY-${year}-`
    const count = await tx.billingInvoice.count({ where: { number: { startsWith: prefix } } })
    return `${prefix}${String(count + 1).padStart(4, "0")}`
}

/** When the paid period ends after confirmation. */
export function periodEnd(from: Date, period: InvoicePeriod): Date {
    const d = new Date(from)
    if (period === "yearly") d.setFullYear(d.getFullYear() + 1)
    else d.setMonth(d.getMonth() + 1)
    return d
}

export type ConfirmResult = { ok: true } | { ok: false; error: string }

/**
 * Marks a PENDING invoice CONFIRMED and applies it: a PLAN_CHANGE puts the business on the
 * invoiced plan (a new ACTIVE subscription, or none at all for FREE), a CANCELLATION ends the
 * current one. The subscription's plan in force changes on the next request — nothing is cached.
 */
export async function confirmBillingInvoice(tx: Tx, publicId: string, confirmedById: string | null): Promise<ConfirmResult> {
    const inv = await tx.billingInvoice.findUnique({
        where: { publicId },
        include: {
            plan: { select: { id: true, key: true } },
            lines: { select: { addOnId: true, quantity: true } },
        },
    })
    if (!inv) return { ok: false, error: "Invoice not found" }
    if (inv.status !== "PENDING") return { ok: false, error: `Invoice is already ${inv.status.toLowerCase()}` }

    const now = new Date()
    await tx.billingInvoice.update({
        where: { id: inv.id },
        data: { status: "CONFIRMED", confirmedAt: now, confirmedById },
    })

    if (inv.kind === "CANCELLATION") {
        // CANCELED keeps the plan until currentPeriodEnd (see planInForce)
        await tx.subscription.updateMany({
            where: { businessId: inv.businessId, status: { not: "CANCELED" } },
            data: { status: "CANCELED", canceledAt: now },
        })
    } else if (inv.kind === "ADD_ON") {
        // Confirmed purchases become SubscriptionAddOn rows; effectiveLimit() adds them
        // to the plan's limits on paid plans. Multiple rows per add-on are summed.
        if (inv.lines.length > 0) {
            await tx.subscriptionAddOn.createMany({
                data: inv.lines.map((l) => ({ businessId: inv.businessId, addOnId: l.addOnId, quantity: l.quantity })),
            })
        }
    } else if (inv.plan) {
        if (inv.plan.key === FREE_PLAN_KEY) {
            // The free plan is the absence of a subscription (same as db:set-plan)
            await tx.subscription.deleteMany({ where: { businessId: inv.businessId } })
        } else {
            const end = periodEnd(now, inv.period === "yearly" ? "yearly" : "monthly")
            const data = {
                planId: inv.plan.id,
                status: "ACTIVE" as const,
                billingPeriod: inv.period === "yearly" ? "yearly" : "monthly",
                currentPeriodStart: now,
                currentPeriodEnd: end,
                canceledAt: null,
                note: `Billing invoice ${inv.number}`,
            }
            await tx.subscription.upsert({
                where: { businessId: inv.businessId },
                create: { businessId: inv.businessId, ...data },
                update: data,
            })
        }
    }
    return { ok: true }
}

/** Voids a PENDING invoice (request withdrawn or refused). */
export async function voidBillingInvoice(tx: Tx, publicId: string): Promise<ConfirmResult> {
    const inv = await tx.billingInvoice.findUnique({ where: { publicId }, select: { id: true, status: true } })
    if (!inv) return { ok: false, error: "Invoice not found" }
    if (inv.status !== "PENDING") return { ok: false, error: `Invoice is already ${inv.status.toLowerCase()}` }
    await tx.billingInvoice.update({ where: { id: inv.id }, data: { status: "VOID" } })
    return { ok: true }
}

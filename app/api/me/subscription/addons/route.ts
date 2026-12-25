// app/api/me/subscription/addons/route.ts
// POST { businessId, period, items: [{ addOnId, quantity }] }: buy add-ons (extra seats, shops,
// products). Creates a PENDING ADD_ON invoice with one line per item — the add-ons activate
// when the platform team confirms payment (admin billing area; a payment webhook later).
// Paid plans only: the business must be on a non-FREE plan, and each item needs a price for
// the plan and period (AddOn.prices) — otherwise it is "price on request".
import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { loadMyBusinesses } from "@/lib/access/my-businesses"
import { businessCan } from "@/lib/access/page"
import { prisma } from "@/lib/prisma"
import { planForBusiness } from "@/lib/plans/plan-limits"
import { withAudit } from "@/lib/audit/run"
import { actorFromSession, requestMeta } from "@/lib/audit/actor"
import { addonPrice } from "@/lib/billing/addons"
import { nextInvoiceNumber, INVOICE_DUE_DAYS, type InvoicePeriod } from "@/lib/billing/invoices"
import { FREE_PLAN_KEY, LIMIT_KEYS, type LimitKey } from "@/lib/plans/plans"

const MAX_QTY = 99

type Item = { addOnId?: unknown; quantity?: unknown }

export async function POST(req: Request) {
    try {
        const session = await auth()
        if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

        const mine = await loadMyBusinesses(session.user.id)
        if (!mine) return NextResponse.json({ error: "No business" }, { status: 403 })

        const body = (await req.json().catch(() => null)) as
            | { businessId?: unknown; period?: unknown; items?: unknown }
            | null
        const business = mine.businesses.find((b) => b.id === body?.businessId) ?? mine.businesses[0]
        if (!business) return NextResponse.json({ error: "Business not found" }, { status: 404 })

        const perms = await businessCan(business.id, ["billing.subscription.manage"] as const)
        if (!perms["billing.subscription.manage"]) {
            return NextResponse.json({ error: "Only the business owner can buy add-ons" }, { status: 403 })
        }

        const period: InvoicePeriod = body?.period === "yearly" ? "yearly" : "monthly"
        const items = Array.isArray(body?.items) ? (body.items as Item[]) : []
        if (items.length === 0) return NextResponse.json({ error: "Nothing to buy" }, { status: 400 })

        const [current, pending, catalog] = await Promise.all([
            planForBusiness(business.id),
            prisma.billingInvoice.findFirst({ where: { businessId: business.id, status: "PENDING" }, select: { id: true } }),
            prisma.addOn.findMany({ where: { isActive: true } }),
        ])

        if (current.plan.key === FREE_PLAN_KEY || !current.subscription) {
            return NextResponse.json({ error: "Add-ons need an active paid plan — upgrade first" }, { status: 400 })
        }
        if (pending) {
            return NextResponse.json({ error: "An invoice is already waiting for payment" }, { status: 409 })
        }

        // Validate and price every line before writing anything
        const lines: { addOnId: string; quantity: number; unitAmount: number; amount: number }[] = []
        for (const item of items) {
            const addOn = catalog.find((a) => a.id === item.addOnId)
            const quantity = typeof item.quantity === "number" && Number.isInteger(item.quantity) ? item.quantity : 0
            if (!addOn || quantity < 1 || quantity > MAX_QTY) {
                return NextResponse.json({ error: "Unknown add-on or bad quantity" }, { status: 400 })
            }
            if (!LIMIT_KEYS.includes(addOn.limitKey as LimitKey)) {
                return NextResponse.json({ error: `Add-on ${addOn.key} targets an unknown limit` }, { status: 400 })
            }
            const unitAmount = addonPrice(addOn, current.plan.key, period)
            if (unitAmount === null) {
                return NextResponse.json(
                    { error: `${addOn.name} has no self-serve price on the ${current.plan.name} plan — contact support` },
                    { status: 400 }
                )
            }
            lines.push({ addOnId: addOn.id, quantity, unitAmount, amount: unitAmount * quantity })
        }
        const total = lines.reduce((s, l) => s + l.amount, 0)

        const actor = actorFromSession(session, requestMeta(req))
        const dueAt = new Date(Date.now() + INVOICE_DUE_DAYS * 24 * 60 * 60 * 1000)
        const summary = lines
            .map((l) => {
                const a = catalog.find((c) => c.id === l.addOnId)!
                return `${l.quantity} × ${a.name}`
            })
            .join(", ")

        const invoice = await withAudit(actor, async (tx) => {
            const number = await nextInvoiceNumber(tx)
            return tx.billingInvoice.create({
                data: {
                    number,
                    businessId: business.id,
                    kind: "ADD_ON",
                    planKey: current.plan.key,
                    period,
                    amount: total,
                    dueAt,
                    note: `Add-ons on ${current.plan.name}: ${summary}`,
                    lines: {
                        create: lines.map((l) => ({
                            addOnId: l.addOnId,
                            quantity: l.quantity,
                            unitAmount: l.unitAmount,
                            amount: l.amount,
                        })),
                    },
                },
                select: { publicId: true, number: true, amount: true, dueAt: true },
            })
        })

        return NextResponse.json({ invoice }, { status: 201 })
    } catch (error) {
        console.error("Buy add-ons error:", error)
        return NextResponse.json({ error: "Something went wrong" }, { status: 500 })
    }
}

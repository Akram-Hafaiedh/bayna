// app/api/me/subscription/route.ts
// The account "Subscription" page's data and actions for one business the signed-in person
// belongs to:
//   GET  ?businessId=  plan in force, all public plans, usage, billing fields, invoice history
//   POST { businessId, planKey, period }  ask for a plan change: creates a PENDING invoice;
//        the plan only moves when the platform team confirms payment (admin billing area)
import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { loadMyBusinesses } from "@/lib/access/my-businesses"
import { businessCan } from "@/lib/access/page"
import { prisma } from "@/lib/prisma"
import { listPlans, planForBusiness, usageAll } from "@/lib/plans/plan-limits"
import { withAudit } from "@/lib/audit/run"
import { actorFromSession, requestMeta } from "@/lib/audit/actor"
import { invoiceAmount, nextInvoiceNumber, INVOICE_DUE_DAYS, type InvoicePeriod } from "@/lib/billing/invoices"

async function resolveBusiness(req: Request, businessIdParam?: string) {
    const session = await auth()
    if (!session?.user?.id) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }

    const mine = await loadMyBusinesses(session.user.id)
    if (!mine) return { error: NextResponse.json({ error: "No business" }, { status: 403 }) }

    const businessId = businessIdParam ?? new URL(req.url).searchParams.get("businessId")
    const business = mine.businesses.find((b) => b.id === businessId) ?? mine.businesses[0]
    if (!business) return { error: NextResponse.json({ error: "Business not found" }, { status: 404 }) }

    const perms = await businessCan(business.id, ["billing.subscription.view", "billing.subscription.manage"] as const)
    return { session, business, perms }
}

export async function GET(req: Request) {
    try {
        const r = await resolveBusiness(req)
        if ("error" in r) return r.error
        const { business, perms } = r
        if (!perms["billing.subscription.view"]) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 })
        }

        const [current, plans, used, row, invoices, addOnRows, purchases] = await Promise.all([
            planForBusiness(business.id),
            listPlans(),
            usageAll(business.id),
            prisma.business.findUnique({
                where: { id: business.id },
                select: { legalName: true, taxId: true, billingEmail: true },
            }),
            prisma.billingInvoice.findMany({
                where: { businessId: business.id },
                orderBy: { createdAt: "desc" },
                take: 12,
                include: {
                    plan: { select: { name: true, key: true } },
                    lines: { include: { addOn: { select: { name: true } } } },
                },
            }),
            prisma.addOn.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
            prisma.subscriptionAddOn.findMany({
                where: { businessId: business.id },
                include: { addOn: { select: { name: true, limitKey: true, unitQty: true } } },
            }),
        ])

        const toJson = (i: (typeof invoices)[number]) => ({
            publicId: i.publicId,
            number: i.number,
            kind: i.kind,
            planName: i.plan?.name ?? null,
            planKey: i.planKey,
            period: i.period,
            amount: Number(i.amount.toString()),
            currency: i.currency,
            status: i.status,
            dueAt: i.dueAt?.toISOString() ?? null,
            confirmedAt: i.confirmedAt?.toISOString() ?? null,
            createdAt: i.createdAt.toISOString(),
            lines: i.lines.map((l) => ({
                name: l.addOn.name,
                quantity: l.quantity,
                unitAmount: Number(l.unitAmount.toString()),
                amount: Number(l.amount.toString()),
            })),
        })

        return NextResponse.json({
            business: {
                id: business.id,
                publicBusinessId: business.publicBusinessId,
                name: business.name,
                legalName: row?.legalName ?? null,
                taxId: row?.taxId ?? null,
                billingEmail: row?.billingEmail ?? null,
            },
            canManage: perms["billing.subscription.manage"],
            plan: current.plan,
            reason: current.reason,
            subscription: current.subscription,
            plans,
            usage: used,
            invoices: invoices.map(toJson),
            pendingInvoice: invoices.find((i) => i.status === "PENDING") ? toJson(invoices.find((i) => i.status === "PENDING")!) : null,
            // The add-on catalog with its raw prices Json — the page prices each one for the
            // current plan + billing period — and what the business already bought.
            addons: addOnRows.map((a) => ({
                id: a.id,
                key: a.key,
                name: a.name,
                description: a.description,
                limitKey: a.limitKey,
                unitQty: a.unitQty,
                prices: a.prices,
            })),
            addonPurchases: purchases.map((p) => ({
                addOnId: p.addOnId,
                name: p.addOn.name,
                limitKey: p.addOn.limitKey,
                unitQty: p.addOn.unitQty,
                quantity: p.quantity,
            })),
        })
    } catch (error) {
        console.error("My subscription error:", error)
        return NextResponse.json({ error: "Something went wrong" }, { status: 500 })
    }
}

export async function POST(req: Request) {
    try {
        const body = (await req.json().catch(() => null)) as { businessId?: unknown; planKey?: unknown; period?: unknown } | null
        const businessIdParam = typeof body?.businessId === "string" ? body.businessId : undefined
        const r = await resolveBusiness(req, businessIdParam)
        if ("error" in r) return r.error
        const { session, business, perms } = r
        if (!perms["billing.subscription.manage"]) {
            return NextResponse.json({ error: "Only the business owner can change the plan" }, { status: 403 })
        }

        const planKey = typeof body?.planKey === "string" ? body.planKey : null
        const period: InvoicePeriod = body?.period === "yearly" ? "yearly" : "monthly"
        if (!planKey) return NextResponse.json({ error: "planKey is required" }, { status: 400 })

        const [current, plans, planRow, pending] = await Promise.all([
            planForBusiness(business.id),
            listPlans(),
            prisma.plan.findUnique({ where: { key: planKey } }),
            prisma.billingInvoice.findFirst({ where: { businessId: business.id, status: "PENDING" }, select: { id: true } }),
        ])

        if (!planRow || !plans.some((p) => p.key === planKey)) {
            return NextResponse.json({ error: "Unknown plan" }, { status: 400 })
        }
        if (pending) {
            return NextResponse.json({ error: "An invoice is already waiting for payment" }, { status: 409 })
        }
        if (planKey === current.plan.key) {
            return NextResponse.json({ error: `The business is already on the ${planRow.name} plan` }, { status: 400 })
        }
        const amount = invoiceAmount(
            { priceMonthly: planRow.priceMonthly == null ? null : Number(planRow.priceMonthly.toString()), priceYearly: planRow.priceYearly == null ? null : Number(planRow.priceYearly.toString()) },
            period
        )
        if (amount === null) {
            return NextResponse.json({ error: "This plan has no self-serve price — contact support" }, { status: 400 })
        }

        const actor = actorFromSession(session, requestMeta(req))
        const dueAt = new Date(Date.now() + INVOICE_DUE_DAYS * 24 * 60 * 60 * 1000)
        const invoice = await withAudit(actor, async (tx) => {
            const number = await nextInvoiceNumber(tx)
            return tx.billingInvoice.create({
                data: {
                    number,
                    businessId: business.id,
                    kind: "PLAN_CHANGE",
                    planId: planRow.id,
                    period,
                    amount,
                    dueAt,
                    note: `Plan change to ${planRow.name} (${period})`,
                },
                select: { publicId: true, number: true, amount: true, dueAt: true },
            })
        })

        return NextResponse.json({ invoice }, { status: 201 })
    } catch (error) {
        console.error("Request plan change error:", error)
        return NextResponse.json({ error: "Something went wrong" }, { status: 500 })
    }
}

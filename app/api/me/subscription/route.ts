// app/api/me/subscription/route.ts
// The account "Subscription" page's data and actions for one company the signed-in person
// belongs to:
//   GET  ?companyId=  plan in force, all public plans, usage, billing fields, invoice history
//   POST { companyId, planKey, period }  ask for a plan change: creates a PENDING invoice;
//        the plan only moves when the platform team confirms payment (admin billing area)
import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { loadMyCompanies } from "@/lib/access/my-companies"
import { companyCan } from "@/lib/access/page"
import { prisma } from "@/lib/prisma"
import { listPlans, planForCompany, usageAll } from "@/lib/plans/plan-limits"
import { withAudit } from "@/lib/audit/run"
import { actorFromSession, requestMeta } from "@/lib/audit/actor"
import { invoiceAmount, nextInvoiceNumber, INVOICE_DUE_DAYS, type InvoicePeriod } from "@/lib/billing/invoices"

async function resolveCompany(req: Request, companyIdParam?: string) {
    const session = await auth()
    if (!session?.user?.id) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }

    const mine = await loadMyCompanies(session.user.id)
    if (!mine) return { error: NextResponse.json({ error: "No company" }, { status: 403 }) }

    const companyId = companyIdParam ?? new URL(req.url).searchParams.get("companyId")
    const company = mine.companies.find((b) => b.id === companyId) ?? mine.companies[0]
    if (!company) return { error: NextResponse.json({ error: "Company not found" }, { status: 404 }) }

    const perms = await companyCan(company.id, ["billing.subscription.view", "billing.subscription.manage"] as const)
    return { session, company, perms }
}

export async function GET(req: Request) {
    try {
        const r = await resolveCompany(req)
        if ("error" in r) return r.error
        const { company, perms } = r
        if (!perms["billing.subscription.view"]) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 })
        }

        const [current, plans, used, row, invoices, addOnRows, purchases] = await Promise.all([
            planForCompany(company.id),
            listPlans(),
            usageAll(company.id),
            prisma.company.findUnique({
                where: { id: company.id },
                select: { legalName: true, taxId: true, billingEmail: true },
            }),
            prisma.billingInvoice.findMany({
                where: { companyId: company.id },
                orderBy: { createdAt: "desc" },
                take: 12,
                include: {
                    plan: { select: { name: true, key: true } },
                    lines: { include: { addOn: { select: { name: true } } } },
                },
            }),
            prisma.addOn.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
            prisma.subscriptionAddOn.findMany({
                where: { companyId: company.id },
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
            company: {
                id: company.id,
                publicCompanyId: company.publicCompanyId,
                name: company.name,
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
            // current plan + billing period — and what the company already bought.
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
        const body = (await req.json().catch(() => null)) as { companyId?: unknown; planKey?: unknown; period?: unknown } | null
        const companyIdParam = typeof body?.companyId === "string" ? body.companyId : undefined
        const r = await resolveCompany(req, companyIdParam)
        if ("error" in r) return r.error
        const { session, company, perms } = r
        if (!perms["billing.subscription.manage"]) {
            return NextResponse.json({ error: "Only the company owner can change the plan" }, { status: 403 })
        }

        const planKey = typeof body?.planKey === "string" ? body.planKey : null
        const period: InvoicePeriod = body?.period === "yearly" ? "yearly" : "monthly"
        if (!planKey) return NextResponse.json({ error: "planKey is required" }, { status: 400 })

        const [current, plans, planRow, pending] = await Promise.all([
            planForCompany(company.id),
            listPlans(),
            prisma.plan.findUnique({ where: { key: planKey } }),
            prisma.billingInvoice.findFirst({ where: { companyId: company.id, status: "PENDING" }, select: { id: true } }),
        ])

        if (!planRow || !plans.some((p) => p.key === planKey)) {
            return NextResponse.json({ error: "Unknown plan" }, { status: 400 })
        }
        if (pending) {
            return NextResponse.json({ error: "An invoice is already waiting for payment" }, { status: 409 })
        }
        if (planKey === current.plan.key) {
            return NextResponse.json({ error: `The company is already on the ${planRow.name} plan` }, { status: 400 })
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
                    companyId: company.id,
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

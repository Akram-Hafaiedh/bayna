// app/api/me/subscription/cancel/route.ts
// POST { businessId }: ask to cancel the business's subscription. Creates a PENDING CANCELLATION
// invoice (amount 0); the platform team confirms it in the admin billing area, which ends the
// subscription (the plan stays until the paid period ends — see planInForce).
import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { loadMyBusinesses } from "@/lib/access/my-businesses"
import { businessCan } from "@/lib/access/page"
import { prisma } from "@/lib/prisma"
import { planForBusiness } from "@/lib/plans/plan-limits"
import { withAudit } from "@/lib/audit/run"
import { actorFromSession, requestMeta } from "@/lib/audit/actor"
import { nextInvoiceNumber } from "@/lib/billing/invoices"

export async function POST(req: Request) {
    try {
        const session = await auth()
        if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

        const mine = await loadMyBusinesses(session.user.id)
        if (!mine) return NextResponse.json({ error: "No business" }, { status: 403 })

        const body = (await req.json().catch(() => null)) as { businessId?: unknown } | null
        const business = mine.businesses.find((b) => b.id === body?.businessId) ?? mine.businesses[0]
        if (!business) return NextResponse.json({ error: "Business not found" }, { status: 404 })

        const perms = await businessCan(business.id, ["billing.subscription.manage"] as const)
        if (!perms["billing.subscription.manage"]) {
            return NextResponse.json({ error: "Only the business owner can cancel the subscription" }, { status: 403 })
        }

        const [current, pending, subscription] = await Promise.all([
            planForBusiness(business.id),
            prisma.billingInvoice.findFirst({ where: { businessId: business.id, status: "PENDING" }, select: { id: true } }),
            prisma.subscription.findUnique({ where: { businessId: business.id }, select: { id: true } }),
        ])
        if (!subscription) {
            return NextResponse.json({ error: "The business is on the free plan — there is nothing to cancel" }, { status: 400 })
        }
        if (pending) {
            return NextResponse.json({ error: "An invoice is already waiting for payment" }, { status: 409 })
        }
        if (current.reason === "free") {
            return NextResponse.json({ error: "The business is already on the free plan" }, { status: 400 })
        }

        const actor = actorFromSession(session, requestMeta(req))
        const invoice = await withAudit(actor, async (tx) => {
            const number = await nextInvoiceNumber(tx)
            return tx.billingInvoice.create({
                data: {
                    number,
                    businessId: business.id,
                    kind: "CANCELLATION",
                    period: "monthly",
                    amount: 0,
                    note: `Cancellation of the ${current.plan.name} plan`,
                },
                select: { publicId: true, number: true },
            })
        })

        return NextResponse.json({ invoice }, { status: 201 })
    } catch (error) {
        console.error("Cancel subscription error:", error)
        return NextResponse.json({ error: "Something went wrong" }, { status: 500 })
    }
}

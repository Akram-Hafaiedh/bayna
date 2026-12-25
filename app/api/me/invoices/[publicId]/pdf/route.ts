// app/api/me/invoices/[publicId]/pdf/route.ts
// GET ?businessId= → the invoice PDF for the signed-in person's business.
// PENDING invoices render with an "awaiting payment" watermark (proforma);
// CONFIRMED ones are stamped paid; VOID invoices are not downloadable.
import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { loadMyBusinesses } from "@/lib/access/my-businesses"
import { businessCan } from "@/lib/access/page"
import { prisma } from "@/lib/prisma"
import { renderInvoicePdf } from "@/lib/billing/invoice-pdf"

export async function GET(req: Request, { params }: { params: Promise<{ publicId: string }> }) {
    try {
        const session = await auth()
        if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

        const mine = await loadMyBusinesses(session.user.id)
        if (!mine) return NextResponse.json({ error: "No business" }, { status: 403 })

        const businessId = new URL(req.url).searchParams.get("businessId")
        const business = mine.businesses.find((b) => b.id === businessId) ?? mine.businesses[0]
        if (!business) return NextResponse.json({ error: "Business not found" }, { status: 404 })

        const perms = await businessCan(business.id, ["billing.subscription.view"] as const)
        if (!perms["billing.subscription.view"]) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 })
        }

        const { publicId } = await params
        const invoice = await prisma.billingInvoice.findFirst({
            where: { publicId, businessId: business.id },
            include: {
                plan: { select: { name: true } },
                lines: { include: { addOn: { select: { name: true } } } },
            },
        })
        if (!invoice) return NextResponse.json({ error: "Invoice not found" }, { status: 404 })
        if (invoice.status === "VOID") {
            return NextResponse.json({ error: "Voided invoices can't be downloaded" }, { status: 409 })
        }

        const biz = await prisma.business.findUnique({
            where: { id: business.id },
            select: { name: true, legalName: true, taxId: true, billingEmail: true, billingPhone: true, billingAddress: true },
        })

        const pdf = await renderInvoicePdf({
            number: invoice.number,
            kind: invoice.kind,
            status: invoice.status,
            period: invoice.period,
            currency: invoice.currency,
            amount: Number(invoice.amount.toString()),
            dueAt: invoice.dueAt,
            confirmedAt: invoice.confirmedAt,
            createdAt: invoice.createdAt,
            note: invoice.note,
            planName: invoice.plan?.name ?? null,
            lines: invoice.lines.map((l) => ({
                description: `${l.quantity} x ${l.addOn.name}`,
                quantity: l.quantity,
                unitAmount: Number(l.unitAmount.toString()),
                amount: Number(l.amount.toString()),
            })),
            buyer: {
                name: biz?.name ?? null,
                legalName: biz?.legalName ?? null,
                taxId: biz?.taxId ?? null,
                billingEmail: biz?.billingEmail ?? null,
                billingPhone: biz?.billingPhone ?? null,
                billingAddress: biz?.billingAddress ?? null,
            },
        })

        return new NextResponse(Buffer.from(pdf), {
            headers: {
                "Content-Type": "application/pdf",
                "Content-Disposition": `inline; filename="${invoice.number}.pdf"`,
                "Cache-Control": "private, no-store",
            },
        })
    } catch (error) {
        console.error("Invoice PDF error:", error)
        return NextResponse.json({ error: "Something went wrong" }, { status: 500 })
    }
}

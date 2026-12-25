// app/api/admin/billing/[publicId]/route.ts
// PATCH { action: "confirm" | "void" }: the platform team marks a billing invoice paid (which
// applies the plan change / cancellation) or voids it. Needs billing.invoice.manage.
// Written to the activity log by withAudit; confirming is what a payment webhook will call later.
import { NextResponse } from "next/server"
import { requirePlatform } from "@/lib/access/guard"
import { withAudit } from "@/lib/audit/run"
import { confirmBillingInvoice, voidBillingInvoice } from "@/lib/billing/invoices"

export async function PATCH(req: Request, { params }: { params: Promise<{ publicId: string }> }) {
    try {
        const guard = await requirePlatform("billing.invoice.manage", req)
        if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status })

        const { publicId } = await params
        const body = (await req.json().catch(() => null)) as { action?: unknown } | null
        const action = body?.action
        if (action !== "confirm" && action !== "void") {
            return NextResponse.json({ error: "action must be confirm or void" }, { status: 400 })
        }

        const result = await withAudit(guard.actor, (tx) =>
            action === "confirm" ? confirmBillingInvoice(tx, publicId, guard.userId) : voidBillingInvoice(tx, publicId)
        )
        if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.error === "Invoice not found" ? 404 : 409 })

        return NextResponse.json({ status: action === "confirm" ? "CONFIRMED" : "VOID" })
    } catch (error) {
        console.error("Update billing invoice error:", error)
        return NextResponse.json({ error: "Something went wrong" }, { status: 500 })
    }
}

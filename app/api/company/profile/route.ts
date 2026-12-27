// app/api/company/profile/route.ts
// The company behind the shop the person is working in: legal and billing details.
// GET shows it, PATCH edits it. Needs a company-level role; being a shop manager is not enough.
// Legal fields (legal name, tax number, registry number) also need company.profile.edit_legal.
// Every change is written to the activity log by withAudit.
import { NextResponse } from "next/server"
import { requireCompany } from "@/lib/access/guard"
import { withAudit } from "@/lib/audit/run"
import { prisma } from "@/lib/prisma"
import { parseCompanyFields } from "@/lib/companies/company-input"

const SELECT = {
    id: true,
    name: true,
    legalName: true,
    taxId: true,
    registryNumber: true,
    billingEmail: true,
    billingPhone: true,
    billingAddress: true,
} as const

export async function GET(req: Request) {
    try {
        const guard = await requireCompany("company.profile.view", req)
        if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status })

        const company = await prisma.company.findUnique({ where: { id: guard.company.id }, select: SELECT })
        if (!company) return NextResponse.json({ error: "Company not found" }, { status: 404 })

        return NextResponse.json({
            company,
            canEdit: guard.can("company.profile.edit"),
            canEditLegal: guard.can("company.profile.edit_legal"),
        })
    } catch (error) {
        console.error("Get company error:", error)
        return NextResponse.json({ error: "Something went wrong" }, { status: 500 })
    }
}

export async function PATCH(req: Request) {
    try {
        const guard = await requireCompany("company.profile.edit", req)
        if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status })

        const current = await prisma.company.findUnique({ where: { id: guard.company.id }, select: SELECT })
        if (!current) return NextResponse.json({ error: "Company not found" }, { status: 404 })

        const body = await req.json().catch(() => null)
        const parsed = parseCompanyFields(body, current)
        if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
        const { data, changed, legal } = parsed.value

        if (legal && !guard.can("company.profile.edit_legal")) {
            return NextResponse.json(
                { error: "Only the company owner can change the legal name, tax number or registry number" },
                { status: 403 }
            )
        }
        if (changed.length === 0) return NextResponse.json({ company: current, changed })

        const company = await withAudit(guard.actor, (tx) =>
            tx.company.update({ where: { id: current.id }, data, select: SELECT })
        )
        return NextResponse.json({ company, changed })
    } catch (error) {
        console.error("Update company error:", error)
        return NextResponse.json({ error: "Something went wrong" }, { status: 500 })
    }
}

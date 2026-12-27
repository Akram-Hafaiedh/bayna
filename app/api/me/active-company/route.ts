// app/api/me/active-company/route.ts
// POST { companyId }: choose which company the Company area shows.
// It must be a company the person holds a company-level role in right now; anything else is refused.
// The cookie only remembers the choice. Every request checks it again (see pickActiveCompany).
import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { loadMyCompanies } from "@/lib/access/my-companies"
import { ACTIVE_COMPANY_COOKIE } from "@/lib/access/active-company"

export async function POST(req: Request) {
    try {
        const session = await auth()
        if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

        const body = await req.json().catch(() => null)
        const companyId = typeof body?.companyId === "string" ? body.companyId : ""

        const mine = await loadMyCompanies(session.user.id)
        const company = mine?.companies.find((b) => b.id === companyId)
        if (!company) return NextResponse.json({ error: "You do not manage that company" }, { status: 403 })

        const res = NextResponse.json({ activeId: company.id, name: company.name })
        res.cookies.set(ACTIVE_COMPANY_COOKIE, company.id, {
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
            path: "/",
            maxAge: 60 * 60 * 24 * 365,
        })
        return res
    } catch (error) {
        console.error("Switch company error:", error)
        return NextResponse.json({ error: "Something went wrong" }, { status: 500 })
    }
}

// app/api/me/companies/route.ts
// GET: the companies the signed-in person holds a company-level role in, and the active one.
// Feeds the "Company" entry in the account menu (shown only when this list is not empty).
import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { loadMyCompanies } from "@/lib/access/my-companies"

export async function GET() {
    try {
        const session = await auth()
        if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
        const mine = await loadMyCompanies(session.user.id)
        return NextResponse.json({ companies: mine?.companies ?? [], activeId: mine?.activeId ?? null })
    } catch (error) {
        console.error("List my companies error:", error)
        return NextResponse.json({ error: "Something went wrong" }, { status: 500 })
    }
}

// lib/companies/company-auth.ts
// Helper for the Company area's Server Component pages (call inside a <Suspense> boundary).
// The company is named by its public id in the URL (/companies/[publicCompanyId]); this resolves
// it against the companies the person holds a company-level role in and sends anyone else to
// their own active company. Pages only use this to decide what to show: every API route checks
// permissions itself.
import { connection } from "next/server"
import { redirect } from "next/navigation"
import { Role } from "@/app/generated/prisma/enums"
import { requireRole } from "@/lib/auth/session"
import { loadMyCompanies, type MyCompany } from "@/lib/access/my-companies"
import type { Access } from "@/lib/access/load"

export async function requireCompanyArea(publicCompanyId: string): Promise<{
    userId: string
    access: Access
    company: MyCompany
    companies: MyCompany[]
}> {
    await connection()
    const user = await requireRole([Role.COMPANY])
    const mine = await loadMyCompanies(user.id)
    if (!mine) redirect("/shop")
    const company = mine.companies.find((b) => b.publicCompanyId === publicCompanyId)
    if (!company) {
        const fallback = mine.companies.find((b) => b.id === mine.activeId) ?? mine.companies[0]
        redirect(fallback ? `/companies/${fallback.publicCompanyId}` : "/shop")
    }
    return { userId: user.id, access: mine.access, company, companies: mine.companies }
}

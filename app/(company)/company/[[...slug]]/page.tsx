import { Suspense } from "react"
import { redirect } from "next/navigation"
import { connection } from "next/server"
import { Role } from "@/app/generated/prisma/enums"
import { requireRole } from "@/lib/auth/session"
import { loadMyCompanies } from "@/lib/access/my-companies"

// Short /company/* addresses: the company area lives at /companies/[publicCompanyId]/*.
// Send the person to their active company (the one the picker last chose, or the company of
// the shop they are working in) and keep the rest of the path (/company/shops -> .../shops).
export default function CompanyRedirect({ params }: { params: Promise<{ slug?: string[] }> }) {
    return (
        <Suspense fallback={null}>
            <Redirect params={params} />
        </Suspense>
    )
}

async function Redirect({ params }: { params: Promise<{ slug?: string[] }> }): Promise<never> {
    const { slug } = await params
    await connection()
    const user = await requireRole([Role.COMPANY])

    const mine = await loadMyCompanies(user.id)
    if (!mine) redirect("/shop")
    const company = mine.companies.find((b) => b.id === mine.activeId) ?? mine.companies[0]
    const rest = slug && slug.length > 0 ? `/${slug.join("/")}` : ""
    redirect(`/companies/${company.publicCompanyId}${rest}`)
}

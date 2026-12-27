// components/company/CompanySwitcherLoader.tsx
// Server part of the company picker: loads the person's companies. Render it inside <Suspense>.
// The company named in the URL is the active one — it is only shown when the person really
// belongs to it (requireCompanyArea already checked).
import { connection } from "next/server"
import { auth } from "@/auth"
import { loadMyCompanies } from "@/lib/access/my-companies"
import CompanySwitcher from "./CompanySwitcher"

export default async function CompanySwitcherLoader({ publicCompanyId }: { publicCompanyId: string }) {
    await connection()
    const session = await auth()
    if (!session?.user?.id) return null
    const mine = await loadMyCompanies(session.user.id)
    if (!mine || !mine.companies.some((b) => b.publicCompanyId === publicCompanyId)) return null
    return <CompanySwitcher companies={mine.companies} activePublicId={publicCompanyId} />
}

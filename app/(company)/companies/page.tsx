import { redirect } from "next/navigation"

// Bare /companies has no company named: hand off to the legacy resolver, which picks the
// person's active company and lands on /companies/[publicCompanyId].
export default function CompaniesIndex() {
    redirect("/company")
}

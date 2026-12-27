import { Suspense } from "react"
import type { Metadata } from "next"
import { loadCompanyRolesContext } from "@/lib/access/role-pages"
import RoleEditContent from "@/components/access/RoleEditContent"

export const metadata: Metadata = { title: "Role" }

type Params = Promise<{ publicCompanyId: string; publicRoleId: string }>

export default function CompanyRolePage({ params }: { params: Params }) {
    return (
        <div className="max-w-5xl">
            <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-zinc-200" />}>
                <RoleContent params={params} />
            </Suspense>
        </div>
    )
}

async function RoleContent({ params }: { params: Params }) {
    const { publicCompanyId, publicRoleId } = await params
    const { company, access } = await loadCompanyRolesContext(publicCompanyId)
    const base = `/companies/${company.publicCompanyId}`
    return <RoleEditContent access={access} roleId={publicRoleId} backHref={`${base}/roles`} teamHref={`${base}/team`} />
}

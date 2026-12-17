import { Suspense } from "react"
import type { Metadata } from "next"
import { loadBusinessRolesContext } from "@/lib/access/role-pages"
import RoleEditContent from "@/components/access/RoleEditContent"

export const metadata: Metadata = { title: "Role" }

type Params = Promise<{ publicBusinessId: string; publicRoleId: string }>

export default function BusinessRolePage({ params }: { params: Params }) {
    return (
        <div className="max-w-5xl">
            <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-zinc-200" />}>
                <RoleContent params={params} />
            </Suspense>
        </div>
    )
}

async function RoleContent({ params }: { params: Params }) {
    const { publicBusinessId, publicRoleId } = await params
    const { business, access } = await loadBusinessRolesContext(publicBusinessId)
    const base = `/businesses/${business.publicBusinessId}`
    return <RoleEditContent access={access} roleId={publicRoleId} backHref={`${base}/roles`} teamHref={`${base}/team`} />
}

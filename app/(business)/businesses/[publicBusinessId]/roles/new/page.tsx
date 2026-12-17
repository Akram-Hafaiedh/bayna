import { Suspense } from "react"
import type { Metadata } from "next"
import { loadBusinessRolesContext } from "@/lib/access/role-pages"
import RoleNewContent from "@/components/access/RoleNewContent"

export const metadata: Metadata = { title: "New role" }

type Params = Promise<{ publicBusinessId: string }>
type Search = Promise<{ clone?: string; for?: string }>

export default function NewBusinessRolePage({ params, searchParams }: { params: Params; searchParams: Search }) {
    return (
        <div className="max-w-5xl">
            <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-zinc-200" />}>
                <NewRoleContent params={params} searchParams={searchParams} />
            </Suspense>
        </div>
    )
}

async function NewRoleContent({ params, searchParams }: { params: Params; searchParams: Search }) {
    const { publicBusinessId } = await params
    const { clone, for: forOwner } = await searchParams
    const { access, business, owners } = await loadBusinessRolesContext(publicBusinessId)
    const base = `/businesses/${business.publicBusinessId}`
    return (
        <RoleNewContent
            access={access}
            owners={owners}
            cloneId={typeof clone === "string" ? clone : undefined}
            preferOwnerId={typeof forOwner === "string" ? forOwner : business.publicBusinessId}
            backHref={`${base}/roles`}
            teamHref={`${base}/team`}
        />
    )
}

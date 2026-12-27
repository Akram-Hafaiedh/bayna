import { Suspense } from "react"
import type { Metadata } from "next"
import Link from "next/link"
import { requireCompanyArea } from "@/lib/companies/company-auth"
import { companyCan } from "@/lib/access/page"
import { prisma } from "@/lib/prisma"
import CreateShopForm from "@/components/company/CreateShopForm"

export const metadata: Metadata = { title: "Create shop" }

type Params = Promise<{ publicCompanyId: string }>

export default function NewShopPage({ params }: { params: Params }) {
    return (
        <div className="max-w-3xl space-y-6">
            <Suspense fallback={<div className="h-72 animate-pulse rounded-xl bg-zinc-200" />}>
                <NewShopContent params={params} />
            </Suspense>
        </div>
    )
}

async function NewShopContent({ params }: { params: Params }) {
    const { publicCompanyId } = await params
    const { company, userId } = await requireCompanyArea(publicCompanyId)
    const base = `/companies/${company.publicCompanyId}`
    const [perms, waiting] = await Promise.all([
        companyCan(company.id, ["company.shop.create"] as const),
        // One application at a time (the same rule as the application route)
        prisma.shop.findFirst({
            where: { applicantId: userId, status: { in: ["DRAFT", "PENDING"] }, deletedAt: null },
            select: { name: true, publicShopId: true, companyId: true },
        }),
    ])

    const back = (
        <Link href={`${base}/shops`} className="text-sm text-zinc-500 underline underline-offset-2 hover:text-zinc-900">
            All shops of {company.name}
        </Link>
    )
    const head = (
        <div>
            {back}
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900">Create a shop</h1>
            <p className="mt-1 text-sm text-zinc-500">A new shop of {company.name}. It shares the company&apos;s owners, legal details and plan.</p>
        </div>
    )

    if (!perms["company.shop.create"]) {
        return (
            <>
                {head}
                <p className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm text-zinc-600">
                    Adding a shop is for the company owner. Ask the owner if you need a new shop.
                </p>
            </>
        )
    }
    if (waiting) {
        return (
            <>
                {head}
                <div className="rounded-lg border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                    You already have a shop waiting for approval: <span className="font-medium">{waiting.name}</span>. You can add another once an administrator has decided.
                    {waiting.companyId === company.id && (
                        <> <Link href={`${base}/shops/${waiting.publicShopId}`} className="underline underline-offset-2">Open it</Link> to keep filling in its details.</>
                    )}
                </div>
            </>
        )
    }
    return (
        <>
            {head}
            <CreateShopForm companyId={company.id} basePath={`${base}/shops`} />
        </>
    )
}

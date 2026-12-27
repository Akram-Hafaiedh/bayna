import { Suspense } from "react"
import type { Metadata } from "next"
import { requireCompanyArea } from "@/lib/companies/company-auth"
import { companyCan } from "@/lib/access/page"
import { prisma } from "@/lib/prisma"
import CompanyForm from "@/components/company/CompanyForm"

export const metadata: Metadata = { title: "Company profile" }

type Params = Promise<{ publicCompanyId: string }>

export default function CompanyProfilePage({ params }: { params: Params }) {
    return (
        <div className="max-w-3xl space-y-6">
            <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-zinc-200" />}>
                <ProfileContent params={params} />
            </Suspense>
        </div>
    )
}

async function ProfileContent({ params }: { params: Params }) {
    const { publicCompanyId } = await params
    const { company: chosen } = await requireCompanyArea(publicCompanyId)
    const company = await prisma.company.findUnique({
        where: { id: chosen.id },
        select: {
            id: true, name: true, legalName: true, taxId: true, registryNumber: true,
            billingEmail: true, billingPhone: true, billingAddress: true,
        },
    })
    if (!company) return null

    const perms = await companyCan(company.id, ["company.profile.view", "company.profile.edit", "company.profile.edit_legal"] as const)

    return (
        <>
            <div>
                <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Company profile</h1>
                <p className="mt-1 text-sm text-zinc-500">
                    The company behind your shops: legal and billing details. Shop details (address, map pin, phone) are on each shop&apos;s profile.
                </p>
            </div>

            {!perms["company.profile.view"] ? (
                <p className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm text-zinc-600">
                    Company details are managed by the company owner. Ask the owner if something needs to change.
                </p>
            ) : (
                <CompanyForm
                    key={company.id}
                    initial={{
                        name: company.name,
                        legalName: company.legalName ?? "",
                        taxId: company.taxId ?? "",
                        registryNumber: company.registryNumber ?? "",
                        billingEmail: company.billingEmail ?? "",
                        billingPhone: company.billingPhone ?? "",
                        billingAddress: company.billingAddress ?? "",
                    }}
                    canEdit={perms["company.profile.edit"]}
                    canEditLegal={perms["company.profile.edit_legal"]}
                />
            )}
        </>
    )
}

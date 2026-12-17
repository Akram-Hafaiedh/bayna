import { Suspense } from "react"
import Navbar from "@/components/Navbar"
import AppSidebar from "@/components/shell/AppSidebar"
import BusinessSwitcherLoader from "@/components/business/BusinessSwitcherLoader"
import { requireBusinessArea } from "@/lib/businesses/business-auth"
import { businessCan } from "@/lib/access/page"
import type { SidebarGroup } from "@/components/shell/AppSidebar"

type Params = Promise<{ publicBusinessId: string }>

// The Business area: the company behind the shops — legal profile, subscription, the
// company-level team and roles, and the list of shops. Running a shop itself (orders,
// products, stock, its own team) always happens in the shop area, /shop/[publicShopId].
export default function BusinessLayout({
    children,
    params,
}: {
    children: React.ReactNode
    params: Params
}) {
    return (
        <div className="min-h-screen bg-zinc-50">
            <Suspense
                fallback={
                    <>
                        <div className="h-14 border-b border-zinc-200 bg-white/80" />
                        <div className="flex">
                            <div className="hidden w-60 shrink-0 border-r border-zinc-200 bg-white md:block" />
                            <main className="min-w-0 flex-1 px-4 py-8 sm:px-6">
                                <div className="mx-auto w-full max-w-5xl min-[98rem]:ml-[calc(50vw_-_49rem)] space-y-4">
                                <div className="h-8 w-56 animate-pulse rounded bg-zinc-200" />
                                <div className="grid gap-4 sm:grid-cols-3">
                                    <div className="h-28 animate-pulse rounded-xl bg-zinc-200" />
                                    <div className="h-28 animate-pulse rounded-xl bg-zinc-200" />
                                    <div className="h-28 animate-pulse rounded-xl bg-zinc-200" />
                                </div>
                                </div>
                            </main>
                        </div>
                    </>
                }
            >
                <BusinessShell params={params}>{children}</BusinessShell>
            </Suspense>
        </div>
    )
}

// The links need the business named in the URL and the person's permissions, known only at request
// time. Everything shown here is cosmetic: the pages and API routes check permissions themselves.
async function BusinessShell({ params, children }: { params: Params; children: React.ReactNode }) {
    const { publicBusinessId } = await params
    const { business } = await requireBusinessArea(publicBusinessId)
    const base = `/businesses/${business.publicBusinessId}`
    const perms = await businessCan(business.id, [
        "business.profile.view",
        "business.team.view",
        "business.role.view",
        "business.shop.create",
        "business.shop.change_status",
        "billing.subscription.view",
        "activity.log.view",
    ] as const)

    const groups: SidebarGroup[] = [
        { title: null, links: [{ href: base, label: "Overview" }] },
    ]
    const company: SidebarGroup["links"] = []
    if (perms["business.shop.create"] || perms["business.shop.change_status"] || perms["business.profile.view"]) {
        company.push({ href: `${base}/shops`, label: "Shops" })
    }
    if (perms["business.team.view"]) company.push({ href: `${base}/team`, label: "Team" })
    if (perms["business.role.view"]) company.push({ href: `${base}/roles`, label: "Roles" })
    if (company.length > 0) groups.push({ title: "Company", links: company })

    const account: SidebarGroup["links"] = []
    if (perms["billing.subscription.view"]) account.push({ href: `${base}/subscription`, label: "Subscription" })
    if (perms["business.profile.view"]) account.push({ href: `${base}/profile`, label: "Company profile" })
    if (perms["activity.log.view"]) account.push({ href: `${base}/activity`, label: "Activity" })
    if (account.length > 0) groups.push({ title: "Account", links: account })

    return (
        <>
            <Navbar />
            <div className="flex">
                <AppSidebar
                    groups={groups}
                    top={
                        <Suspense fallback={<div className="h-8 w-full animate-pulse rounded-lg bg-zinc-100" />}>
                            <BusinessSwitcherLoader publicBusinessId={business.publicBusinessId} />
                        </Suspense>
                    }
                    footer={[{ href: "/", label: "Back to the marketplace" }]}
                />
                <main className="min-w-0 flex-1 px-4 py-8 sm:px-6 lg:px-8">
                    <div className="mx-auto w-full max-w-5xl min-[98rem]:ml-[calc(50vw_-_49rem)]">{children}</div>
                </main>
            </div>
        </>
    )
}

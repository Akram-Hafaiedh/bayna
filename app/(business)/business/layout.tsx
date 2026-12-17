import { Suspense } from "react"
import Navbar from "@/components/Navbar"
import { SubNav } from "@/components/DashboardShell"
import BusinessSwitcherLoader from "@/components/business/BusinessSwitcherLoader"
import { requireBusinessArea } from "@/lib/businesses/business-auth"
import { businessCan } from "@/lib/access/page"

// The Business area: the company behind the shops — legal profile, subscription, the
// company-level team and roles, and the list of shops. Running a shop itself (orders,
// products, stock, its own team) always happens in the shop area, /shop/[publicShopId].
export default function BusinessLayout({ children }: { children: React.ReactNode }) {
    return (
        <div className="min-h-screen bg-zinc-50">
            <Navbar />
            <Suspense fallback={<div className="h-11 border-b border-zinc-200 bg-white" />}>
                <BusinessSubNav />
            </Suspense>
            <main className="max-w-6xl mx-auto px-4 py-8">{children}</main>
        </div>
    )
}

// The links need the business the person is working in and their permissions, known only at request
// time. Everything shown here is cosmetic: the pages and API routes check permissions themselves.
async function BusinessSubNav() {
    const { business } = await requireBusinessArea()
    const perms = await businessCan(business.id, [
        "business.profile.view",
        "business.team.view",
        "business.role.view",
        "business.shop.create",
        "business.shop.change_status",
        "billing.subscription.view",
        "activity.log.view",
    ] as const)

    const items: { href: string; label: string }[] = [{ href: "/business", label: "Overview" }]
    if (perms["business.shop.create"] || perms["business.shop.change_status"] || perms["business.profile.view"]) {
        items.push({ href: "/business/shops", label: "Shops" })
    }
    if (perms["business.team.view"]) items.push({ href: "/business/team", label: "Team" })
    if (perms["business.role.view"]) items.push({ href: "/business/roles", label: "Roles" })
    if (perms["billing.subscription.view"]) items.push({ href: "/business/subscription", label: "Subscription" })
    if (perms["business.profile.view"]) items.push({ href: "/business/profile", label: "Profile" })
    if (perms["activity.log.view"]) items.push({ href: "/business/activity", label: "Activity" })

    return (
        <SubNav
            leading={
                <Suspense fallback={<div className="h-8 w-40 animate-pulse rounded-lg bg-zinc-100" />}>
                    <BusinessSwitcherLoader />
                </Suspense>
            }
            items={items}
        />
    )
}

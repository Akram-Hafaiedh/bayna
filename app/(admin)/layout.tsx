import { Suspense } from "react"
import Navbar from "@/components/Navbar"
import AppSidebar from "@/components/shell/AppSidebar"
import { UnitsProvider } from "@/components/units/UnitsProvider"
import { getUnits } from "@/lib/catalogue/unit-store"
import { platformCan } from "@/lib/access/page"
import type { SidebarGroup } from "@/components/shell/AppSidebar"
import type { PlatformPermission } from "@/lib/access/catalogue"

// The admin area: Bayna staff tools. The sidebar groups the sections and only shows what the
// person's platform roles allow; every page and API route still checks its own permission.
export default function AdminLayout({
    children,
}: {
    children: React.ReactNode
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
                <AdminShell>{children}</AdminShell>
            </Suspense>
        </div>
    )
}

type AdminLink = { href: string; label: string; anyOf: readonly PlatformPermission[] }

const ADMIN_LINKS: { title: string | null; links: AdminLink[] }[] = [
    { title: null, links: [{ href: "/admin/dashboard", label: "Overview", anyOf: [] }] },
    {
        title: "Manage",
        links: [
            { href: "/admin/shops", label: "Shops", anyOf: ["shop.record.view", "shop.application.view"] },
            { href: "/admin/users", label: "Users", anyOf: ["user.account.view"] },
            { href: "/admin/staff", label: "Staff", anyOf: ["access.assignment.view", "access.role.view"] },
            { href: "/admin/billing", label: "Billing", anyOf: ["billing.invoice.view"] },
        ],
    },
    {
        title: "Catalog",
        links: [
            { href: "/admin/catalogue", label: "Catalogue", anyOf: ["catalog.item.view"] },
            { href: "/admin/catalogue-requests", label: "Catalogue requests", anyOf: ["catalog.suggestion.view"] },
            { href: "/admin/categories", label: "Categories", anyOf: ["catalog.category.view"] },
            { href: "/admin/units", label: "Units", anyOf: ["catalog.category.view"] },
        ],
    },
    {
        title: "Support",
        links: [
            { href: "/admin/messages", label: "Messages", anyOf: ["support.ticket.view_all"] },
            { href: "/admin/impersonation", label: "View as", anyOf: ["impersonation.session.view", "audit.impersonation.view"] },
        ],
    },
]

async function AdminShell({ children }: { children: React.ReactNode }) {
    const keys = [...new Set(ADMIN_LINKS.flatMap((g) => g.links.flatMap((l) => l.anyOf)))] as PlatformPermission[]
    const perms = await platformCan(keys)

    const groups: SidebarGroup[] = ADMIN_LINKS.map((g) => ({
        title: g.title,
        links: g.links
            .filter((l) => l.anyOf.length === 0 || l.anyOf.some((k) => perms[k]))
            .map((l) => ({ href: l.href, label: l.label })),
    })).filter((g) => g.links.length > 0)

    return (
        <>
            <Navbar />
            <div className="md:flex">
                <AppSidebar groups={groups} footer={[{ href: "/", label: "Back to the marketplace" }]} />
                <main className="min-w-0 flex-1 px-4 py-8 sm:px-6 lg:px-8">
                    <div className="mx-auto w-full max-w-5xl min-[98rem]:ml-[calc(50vw_-_49rem)]"><UnitsProvider units={await getUnits()}>{children}</UnitsProvider></div>
                </main>
            </div>
        </>
    )
}

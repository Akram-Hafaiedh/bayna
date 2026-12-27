import { Suspense } from "react"
import WorkspaceBar from "@/components/shell/WorkspaceBar"
import BackofficeSidebar from "@/components/shell/BackofficeSidebar"
import AppShell from "@/components/shell/AppShell"
import WorkspaceSwitcherLoader from "@/components/backoffice/WorkspaceSwitcherLoader"
import { backofficeGroups, type CompanyNavPerm } from "@/lib/backoffice/sidebar-nav"
import { requireCompanyArea } from "@/lib/companies/company-auth"
import { companyCan } from "@/lib/access/page"
import { effective, has } from "@/lib/access/evaluate"
import { pickActiveShop } from "@/lib/access/active-shop"
import { readActiveShopHint } from "@/lib/access/active-cookie"
import { visibleSections } from "@/lib/shops/shop-sections"
import { prisma } from "@/lib/prisma"
import { auth } from "@/auth"
import { manrope, plexMono } from "@/lib/account-fonts"
import type { ShopPermission } from "@/lib/access/catalogue"
import { stillWaiting } from "@/lib/orders/order-status"

type Params = Promise<{ publicCompanyId: string }>

// The back office: one sidebar for the whole product. Company pages live under
// /companies/[publicCompanyId]; shop-scoped entries point at the person's current
// shop inside this company (or at its Shops page when there is none to open).
export default function CompanyLayout({
    children,
    params,
}: {
    children: React.ReactNode
    params: Params
}) {
    return (
        <div className={`${manrope.variable} ${plexMono.variable} font-account [--font-geist-mono:var(--font-account-plex-mono)] min-h-screen bg-[#F1EEE5]`}>
            <Suspense
                fallback={
                    <div className="flex h-screen flex-col overflow-hidden min-[720px]:flex-row">
                        <div className="hidden h-screen w-[272px] shrink-0 bg-[#0A2A30] min-[720px]:block" />
                        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                            <div className="h-16 shrink-0 border-b border-[#DAD4C6] bg-white" />
                            <div className="flex-1 overflow-y-auto bg-[#F1EEE5]">
                                <div className="mx-auto w-full max-w-4xl space-y-4 px-4 py-8 sm:max-w-5xl md:max-w-6xl lg:max-w-7xl xl:max-w-screen-xl 2xl:max-w-screen-2xl">
                                <div className="h-8 w-56 animate-pulse rounded bg-zinc-200" />
                                <div className="grid gap-4 sm:grid-cols-3">
                                    <div className="h-28 animate-pulse rounded-xl bg-zinc-200" />
                                    <div className="h-28 animate-pulse rounded-xl bg-zinc-200" />
                                    <div className="h-28 animate-pulse rounded-xl bg-zinc-200" />
                                </div>
                                </div>
                            </div>
                        </div>
                    </div>
                }
            >
                <CompanyShell params={params}>{children}</CompanyShell>
            </Suspense>
        </div>
    )
}

// The links need the company named in the URL, the person's permissions and the
// current shop — all known only at request time. Everything shown here is cosmetic:
// the pages and API routes check permissions themselves.
async function CompanyShell({ params, children }: { params: Params; children: React.ReactNode }) {
    const { publicCompanyId } = await params
    const { company, access } = await requireCompanyArea(publicCompanyId)
    const base = `/companies/${company.publicCompanyId}`
    const perms = await companyCan(company.id, [
        "company.profile.view",
        "company.team.view",
        "company.role.view",
        "company.shop.create",
        "company.shop.change_status",
        "billing.subscription.view",
        "activity.log.view",
    ] as const)

    const companyPerms: Record<CompanyNavPerm, boolean> = {
        shops: perms["company.shop.create"] || perms["company.shop.change_status"] || perms["company.profile.view"],
        team: perms["company.team.view"],
        roles: perms["company.role.view"],
        subscription: perms["billing.subscription.view"],
        profile: perms["company.profile.view"],
        activity: perms["activity.log.view"],
    }

    // The shop shop-scoped entries point at: the remembered one when it belongs to this
    // company, else the first openable one. Its sections decide what may be linked.
    const shopIds = access.companyShops[company.id] ?? []
    const activeShopRowId = pickActiveShop(shopIds, await readActiveShopHint())
    let currentShop: { publicShopId: string; name: string } | null = null
    let shopSections: ReturnType<typeof visibleSections> = []
    let pendingOrders = 0
    if (activeShopRowId) {
        const s = await prisma.shop.findUnique({
            where: { id: activeShopRowId },
            select: { publicShopId: true, name: true },
        })
        if (s) {
            currentShop = s
            const eff = effective(access.assignments, { shopId: activeShopRowId, companyId: company.id })
            const allowed = (k: ShopPermission) => access.status === "ACTIVE" && has(eff, k)
            shopSections = visibleSections(allowed)
            if (shopSections.some((x) => x.key === "orders")) {
                pendingOrders = await prisma.orderShop.count({ where: { shopId: activeShopRowId, ...stillWaiting() } })
            }
        }
    }

    const groups = backofficeGroups({
        context: "company",
        companyPublicId: company.publicCompanyId,
        shopPublicId: currentShop?.publicShopId ?? null,
        shopSections,
        companyPerms,
    })

    const session = await auth()
    const navItems = groups.flatMap((g) => g.items).flatMap((i) => (i.path ? [{ href: i.path, label: i.label, exact: i.exact }] : []))

    return (
        <AppShell
            sidebar={
                <BackofficeSidebar
                    shopName={currentShop?.name ?? company.name}
                    companyName={currentShop ? company.name : ""}
                    ordersBadge={pendingOrders}
                    basePath={base}
                    switcher={
                        <Suspense fallback={<div className="h-[62px] animate-pulse rounded-[10px]" />}>
                            <WorkspaceSwitcherLoader />
                        </Suspense>
                    }
                    groups={groups}
                />
            }
            bar={
                <WorkspaceBar
                    companyName={company.name}
                    shopName={currentShop?.name ?? null}
                    userName={session?.user?.name ?? null}
                    userEmail={session?.user?.email ?? null}
                    navItems={navItems}
                />
            }
        >
            {children}
        </AppShell>
    )
}

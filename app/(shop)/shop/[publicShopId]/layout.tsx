import { Suspense } from "react"
import WorkspaceBar from "@/components/shell/WorkspaceBar"
import BackofficeSidebar from "@/components/shell/BackofficeSidebar"
import AppShell from "@/components/shell/AppShell"
import { UnitsProvider } from "@/components/units/UnitsProvider"
import { getUnits } from "@/lib/catalogue/unit-store"
import WorkspaceSwitcherLoader from "@/components/backoffice/WorkspaceSwitcherLoader"
import { backofficeGroups, type CompanyNavPerm } from "@/lib/backoffice/sidebar-nav"
import { requireShopPage } from "@/lib/shops/shop-auth"
import { visibleSections } from "@/lib/shops/shop-sections"
import { storePath } from "@/lib/catalogue/store-query"
import { auth } from "@/auth"
import { loadAccess } from "@/lib/access/load"
import { can, effective, has } from "@/lib/access/evaluate"
import { prisma } from "@/lib/prisma"
import { manrope, plexMono } from "@/lib/account-fonts"
import type { ShopPermission } from "@/lib/access/catalogue"
import { stillWaiting } from "@/lib/orders/order-status"

type Params = Promise<{ publicShopId: string }>

export default function ShopLayout({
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
                <ShopShell params={params}>{children}</ShopShell>
            </Suspense>
        </div>
    )
}

// The sidebar, top bar and section links need the shop's public id and the person's
// permissions, which are only known at request time. Everything shown here is
// cosmetic: pages and API routes still check permissions themselves.
async function ShopShell({ params, children }: { params: Params; children: React.ReactNode }) {
    const { publicShopId } = await params
    const shop = await requireShopPage(publicShopId)

    const session = await auth()
    const access = session?.user?.id ? await loadAccess(session.user.id) : null
    const live = !!access && access.status === "ACTIVE"
    // One evaluation answers "what may this person do in this shop": shop assignments plus the
    // company-level ones that reach every shop of the company.
    const eff = access ? effective(access.assignments, { shopId: shop.id, companyId: shop.companyId }) : null
    const allowed = (k: ShopPermission) => live && !!eff && has(eff, k)
    const sections = visibleSections(allowed)

    // The orders badge counts only when the person can see orders at all
    const canSeeOrders = sections.some((s) => s.key === "orders")
    const pendingOrders = canSeeOrders
        ? await prisma.orderShop.count({ where: { shopId: shop.id, ...stillWaiting() } })
        : 0

    // The company the sidebar's Company group links into, and what this person may do there.
    // Pointed at this shop's own company, not whichever one the picker last chose.
    const company = await prisma.company.findUnique({
        where: { id: shop.companyId },
        select: { name: true, publicCompanyId: true },
    })
    const ownerCompany = (k: string) => live && !!access && can(access.assignments, k, { companyId: shop.companyId })
    const companyPerms: Record<CompanyNavPerm, boolean> = {
        shops: ownerCompany("company.shop.create") || ownerCompany("company.shop.change_status") || ownerCompany("company.profile.view"),
        team: ownerCompany("company.team.view"),
        roles: ownerCompany("company.role.view"),
        subscription: ownerCompany("billing.subscription.view"),
        profile: ownerCompany("company.profile.view"),
        activity: ownerCompany("activity.log.view"),
    }

    const groups = backofficeGroups({
        context: "shop",
        shopPublicId: publicShopId,
        companyPublicId: company?.publicCompanyId ?? null,
        shopSections: sections,
        companyPerms,
    })

    const navItems = groups.flatMap((g) => g.items).flatMap((i) => (i.path ? [{ href: i.path, label: i.label, exact: i.exact }] : []))

    return (
        <UnitsProvider units={await getUnits()}>
        <AppShell
            sidebar={
                <BackofficeSidebar
                    shopName={shop.name}
                    companyName={company?.name ?? ""}
                    ordersBadge={pendingOrders}
                    basePath={`/shop/${publicShopId}`}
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
                    companyName={company?.name ?? ""}
                    shopName={shop.name}
                    userName={session?.user?.name ?? null}
                    userEmail={session?.user?.email ?? null}
                    navItems={navItems}
                    storefrontHref={shop.status === "ACTIVE" ? storePath(publicShopId) : null}
                />
            }
        >
            {children}
        </AppShell>
        </UnitsProvider>
    )
}

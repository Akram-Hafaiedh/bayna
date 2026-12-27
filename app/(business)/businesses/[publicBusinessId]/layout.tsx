import { Suspense } from "react"
import WorkspaceBar from "@/components/shell/WorkspaceBar"
import BackofficeSidebar from "@/components/shell/BackofficeSidebar"
import AppShell from "@/components/shell/AppShell"
import WorkspaceSwitcherLoader from "@/components/backoffice/WorkspaceSwitcherLoader"
import { backofficeGroups, type BusinessNavPerm } from "@/lib/backoffice/sidebar-nav"
import { requireBusinessArea } from "@/lib/businesses/business-auth"
import { businessCan } from "@/lib/access/page"
import { effective, has } from "@/lib/access/evaluate"
import { pickActiveShop } from "@/lib/access/active-shop"
import { readActiveShopHint } from "@/lib/access/active-cookie"
import { visibleSections } from "@/lib/shops/shop-sections"
import { prisma } from "@/lib/prisma"
import { auth } from "@/auth"
import { manrope, plexMono } from "@/lib/account-fonts"
import type { ShopPermission } from "@/lib/access/catalogue"
import { stillWaiting } from "@/lib/orders/order-status"

type Params = Promise<{ publicBusinessId: string }>

// The back office: one sidebar for the whole product. Business pages live under
// /businesses/[publicBusinessId]; shop-scoped entries point at the person's current
// shop inside this business (or at its Shops page when there is none to open).
export default function BusinessLayout({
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
                <BusinessShell params={params}>{children}</BusinessShell>
            </Suspense>
        </div>
    )
}

// The links need the business named in the URL, the person's permissions and the
// current shop — all known only at request time. Everything shown here is cosmetic:
// the pages and API routes check permissions themselves.
async function BusinessShell({ params, children }: { params: Params; children: React.ReactNode }) {
    const { publicBusinessId } = await params
    const { business, access } = await requireBusinessArea(publicBusinessId)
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

    const businessPerms: Record<BusinessNavPerm, boolean> = {
        shops: perms["business.shop.create"] || perms["business.shop.change_status"] || perms["business.profile.view"],
        team: perms["business.team.view"],
        roles: perms["business.role.view"],
        subscription: perms["billing.subscription.view"],
        profile: perms["business.profile.view"],
        activity: perms["activity.log.view"],
    }

    // The shop shop-scoped entries point at: the remembered one when it belongs to this
    // business, else the first openable one. Its sections decide what may be linked.
    const shopIds = access.businessShops[business.id] ?? []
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
            const eff = effective(access.assignments, { shopId: activeShopRowId, businessId: business.id })
            const allowed = (k: ShopPermission) => access.status === "ACTIVE" && has(eff, k)
            shopSections = visibleSections(allowed)
            if (shopSections.some((x) => x.key === "orders")) {
                pendingOrders = await prisma.orderShop.count({ where: { shopId: activeShopRowId, ...stillWaiting() } })
            }
        }
    }

    const groups = backofficeGroups({
        context: "business",
        businessPublicId: business.publicBusinessId,
        shopPublicId: currentShop?.publicShopId ?? null,
        shopSections,
        businessPerms,
    })

    const session = await auth()
    const navItems = groups.flatMap((g) => g.items).flatMap((i) => (i.path ? [{ href: i.path, label: i.label, exact: i.exact }] : []))

    return (
        <AppShell
            sidebar={
                <BackofficeSidebar
                    shopName={currentShop?.name ?? business.name}
                    companyName={currentShop ? business.name : ""}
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
                    companyName={business.name}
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

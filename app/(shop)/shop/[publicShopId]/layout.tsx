import { Suspense } from "react"
import Navbar from "@/components/Navbar"
import AppSidebar from "@/components/shell/AppSidebar"
import ShopSwitcherLoader from "@/components/shop/ShopSwitcherLoader"
import { requireShopPage } from "@/lib/shops/shop-auth"
import { visibleSections } from "@/lib/shops/shop-sections"
import { shopNavGroups } from "@/lib/shops/shop-nav"
import { auth } from "@/auth"
import { loadAccess } from "@/lib/access/load"
import { can, effective, has } from "@/lib/access/evaluate"
import { prisma } from "@/lib/prisma"
import type { ShopPermission } from "@/lib/access/catalogue"

type Params = Promise<{ publicShopId: string }>

export default function ShopLayout({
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
    // business-level ones that reach every shop of the business.
    const eff = access ? effective(access.assignments, { shopId: shop.id, businessId: shop.businessId }) : null
    const allowed = (k: ShopPermission) => live && !!eff && has(eff, k)
    const sections = visibleSections(allowed)

    // The orders badge counts only when the person can see orders at all
    const canSeeOrders = sections.some((s) => s.key === "orders")
    const pendingOrders = canSeeOrders
        ? await prisma.orderShop.count({ where: { shopId: shop.id, status: "REQUESTED" } })
        : 0

    // The business layer shows up as one link, and only for people holding business-level roles —
    // pointed at this shop's own business, not whichever one the picker last chose
    const canBusiness =
        live && !!access && can(access.assignments, "business.profile.view", { businessId: shop.businessId })
    const businessPublicId = canBusiness
        ? (await prisma.business.findUnique({ where: { id: shop.businessId }, select: { publicBusinessId: true } }))?.publicBusinessId
        : null

    const groups = shopNavGroups(sections, publicShopId, pendingOrders)
    const footer = canBusiness
        ? [{ href: businessPublicId ? `/businesses/${businessPublicId}` : "/business", label: "Business settings" }]
        : []

    return (
        <>
            <Navbar
                shopSections={sections.map((s) => ({ key: s.key, label: s.label }))}
                ordersBadge={pendingOrders}
            />
            <div className="flex">
                <AppSidebar
                    groups={groups}
                    top={<ShopSwitcherLoader publicShopId={publicShopId} />}
                    footer={footer}
                />
                <main className="min-w-0 flex-1 px-4 py-8 sm:px-6 lg:px-8">
                    <div className="mx-auto w-full max-w-5xl min-[98rem]:ml-[calc(50vw_-_49rem)]">{children}</div>
                </main>
            </div>
        </>
    )
}

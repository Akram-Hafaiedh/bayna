import { Suspense } from "react"
import Navbar from "@/components/Navbar"
import ShopSwitcherLoader from "@/components/shop/ShopSwitcherLoader"
import { SubNav } from "@/components/DashboardShell"
import { shopPath } from "@/lib/shops/shop-paths"
import { requireShopPage } from "@/lib/shops/shop-auth"
import { visibleSections } from "@/lib/shops/shop-sections"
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
                        <div className="h-11 border-b border-zinc-200 bg-white" />
                    </>
                }
            >
                <ShopChrome params={params} />
            </Suspense>
            <main className="max-w-6xl mx-auto px-4 py-8">{children}</main>
        </div>
    )
}

// The top bar and the section links need the shop's public id and the person's permissions, which
// are only known at request time — so they sit in their own Suspense. Everything shown here is
// cosmetic: pages and API routes still check permissions themselves.
async function ShopChrome({ params }: { params: Params }) {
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

    // The business layer shows up as one link, and only for people holding business-level roles
    const canBusiness =
        live && !!access && can(access.assignments, "business.profile.view", { businessId: shop.businessId })

    return (
        <>
            <Navbar shopSections={sections.map((s) => s.key)} ordersBadge={pendingOrders} />
            <SubNav
                leading={<ShopSwitcherLoader publicShopId={publicShopId} />}
                items={[
                    ...sections.map((s) => ({ href: shopPath(publicShopId, s.key), label: s.label })),
                    ...(canBusiness ? [{ href: "/business/profile", label: "Business" }] : []),
                ]}
            />
        </>
    )
}

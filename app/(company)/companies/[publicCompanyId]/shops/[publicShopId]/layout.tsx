import { Suspense } from "react"
import Link from "next/link"
import { notFound } from "next/navigation"
import { requireCompanyArea } from "@/lib/companies/company-auth"
import { companyCan } from "@/lib/access/page"
import { prisma } from "@/lib/prisma"
import { actionsFor } from "@/lib/shops/shop-status"
import { shopPath } from "@/lib/shops/shop-paths"
import ShopActionsMenu from "@/components/company/ShopActionsMenu"
import StatusPill from "@/components/company/StatusPill"

// The shop's header in the Company area: status, the actions a company role may take, and the way
// into the shop's own dashboard (where its team, products, stock and orders are managed — the same
// pages for everyone, reached through the shop's address).
type Params = Promise<{ publicCompanyId: string; publicShopId: string }>

export default function CompanyShopLayout({ children, params }: { children: React.ReactNode; params: Params }) {
    return (
        <div className="space-y-6">
            <Suspense fallback={<div className="h-28 animate-pulse rounded-xl bg-zinc-200" />}>
                <ShopHeader params={params} />
            </Suspense>
            {children}
        </div>
    )
}

async function ShopHeader({ params }: { params: Params }) {
    const { publicCompanyId, publicShopId } = await params
    const { company, access } = await requireCompanyArea(publicCompanyId)
    const base = `/companies/${company.publicCompanyId}`

    // Found by its public id, and only inside the company the person is working in
    const shop = await prisma.shop.findFirst({
        where: { publicShopId, companyId: company.id, deletedAt: null },
        select: { id: true, name: true, status: true },
    })
    if (!shop) notFound()

    const perms = await companyCan(company.id, ["company.shop.change_status"] as const)
    const moves = perms["company.shop.change_status"] ? actionsFor(shop.status, "owner") : []
    const canOpen = shop.status === "ACTIVE" && (access.companyShops[company.id] ?? []).includes(shop.id)

    return (
        <div>
            <Link href={`${base}/shops`} className="text-sm text-zinc-500 underline underline-offset-2 hover:text-zinc-900">
                All shops of {company.name}
            </Link>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <h1 className="min-w-0 truncate text-2xl font-semibold tracking-tight text-zinc-900">{shop.name}</h1>
                <div className="flex items-center gap-2">
                    <StatusPill status={shop.status} />
                    {canOpen && (
                        <Link
                            href={shopPath(publicShopId, "dashboard")}
                            className="inline-flex h-9 items-center rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800"
                        >
                            Open shop →
                        </Link>
                    )}
                    {(canOpen || moves.length > 0) && (
                        <ShopActionsMenu
                            shopId={shop.id}
                            shopPublicId={publicShopId}
                            shopName={shop.name}
                            canOpen={canOpen}
                            moves={moves.map((m) => m.action as "submit" | "close" | "reopen")}
                        />
                    )}
                </div>
            </div>
            <p className="mt-2 text-sm text-zinc-500">
                Everything about running this shop — orders, products, stock, team — lives in the shop dashboard.
            </p>
        </div>
    )
}

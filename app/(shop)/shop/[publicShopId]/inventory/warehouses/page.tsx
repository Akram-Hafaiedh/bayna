import { Suspense } from "react"
import { requireShopPage } from "@/lib/shops/shop-auth"
import { shopPath } from "@/lib/shops/shop-paths"
import { companyCan, shopCan } from "@/lib/access/page"
import { linkableWarehouses, listWarehouses } from "@/lib/inventory/warehouses"
import WarehousesManager from "@/components/inventory/WarehousesManager"
import EnsureWarehouse from "@/components/inventory/EnsureWarehouse"

type Params = Promise<{ publicShopId: string }>

export default function WarehousesPage({ params }: { params: Params }) {
    return (
        <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-zinc-200" />}>
            <Content params={params} />
        </Suspense>
    )
}

async function Content({ params }: { params: Params }) {
    const { publicShopId } = await params
    const shop = await requireShopPage(publicShopId)
    if (shop.status !== "ACTIVE") {
        return <div className="rounded-lg border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-800">Warehouses are available once an admin approves your shop.</div>
    }
    const [warehouses, linkable, perms, shared] = await Promise.all([
        listWarehouses(shop.id, { includeArchived: true }),
        linkableWarehouses(shop.id),
        shopCan(shop.id, ["inventory.location.manage"] as const),
        companyCan(shop.companyId, ["inventory.location.manage"] as const),
    ])
    if (warehouses.length === 0) return <EnsureWarehouse />
    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.02em] text-[#0A2A30]">Warehouses</h1>
                <p className="mt-2 max-w-[62ch] text-[15px] leading-relaxed text-[#5B6D6B]">
                    The places your stock lives. Each warehouse keeps its own counts and history.
                </p>
            </div>
            <WarehousesManager
                warehouses={warehouses}
                historyBase={shopPath(publicShopId, "inventory/history")}
                linkable={linkable}
                canLink={shared["inventory.location.manage"]}
                canManage={perms["inventory.location.manage"]}
            />
        </div>
    )
}

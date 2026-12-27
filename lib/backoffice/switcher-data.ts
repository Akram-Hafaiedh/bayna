// lib/backoffice/switcher-data.ts
// Everything the workspace switcher popover shows, gathered server-side: the companies
// (companies) the person can act for, their shops with live order counts, plan names and
// how many more shops the plan allows. Serializable — handed to a client component as-is.
import { prisma } from "@/lib/prisma"
import { loadAccess, type Access } from "@/lib/access/load"
import { loadMyCompanies } from "@/lib/access/my-companies"
import { loadMyShops } from "@/lib/access/shops"
import { isLive, type AssignmentInput } from "@/lib/access/evaluate"
import { pickActiveShop } from "@/lib/access/active-shop"
import { readActiveShopHint } from "@/lib/access/active-cookie"
import { limitOf } from "@/lib/plans/plans"
import { planForCompany, usageFor } from "@/lib/plans/plan-limits"
import { stillWaiting } from "@/lib/orders/order-status"

export type SwitcherShop = {
    id: string
    publicShopId: string
    name: string
    /** ACTIVE opens; PENDING is an application still waiting for approval */
    status: "ACTIVE" | "PENDING"
    /** Orders waiting in this shop right now (REQUESTED) */
    waitingOrders: number
}

export type SwitcherCompany = {
    id: string
    publicCompanyId: string
    name: string
    /** e.g. "Pro plan · 2 shops" or "Manager · 1 shop" */
    subtitle: string
    planName: string
    /** Shops the plan still allows; null = unlimited */
    shopsLeft: number | null
    shops: SwitcherShop[]
}

export type WorkspaceSwitcherData = {
    companies: SwitcherCompany[]
    activeCompanyId: string | null
    activeShopId: string | null
}

const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? `1 ${one}` : `${n} ${many}`)

function hasLiveCompanyRole(access: Access, companyId: string, now: Date): boolean {
    return access.assignments.some(
        (a: AssignmentInput) => isLive(a, now) && a.scope === "COMPANY" && a.companyId === companyId
    )
}

/** null when the person has no companies and no shops at all. */
export async function loadWorkspaceSwitcher(userId: string): Promise<WorkspaceSwitcherData | null> {
    const now = new Date()
    const [access, shops, mine] = await Promise.all([loadAccess(userId), loadMyShops(userId), loadMyCompanies(userId)])
    if (!access || access.status !== "ACTIVE") return null

    // Companies = companies with a company-level role, plus the companies of reachable shops
    // (a shop-only member still needs their company listed)
    const companyIds = new Set<string>([
        ...(mine?.companies.map((b) => b.id) ?? []),
        ...shops.map((s) => s.companyId),
    ])
    if (companyIds.size === 0) return null

    const known = new Map((mine?.companies ?? []).map((b) => [b.id, b]))
    const missing = [...companyIds].filter((id) => !known.has(id))
    if (missing.length > 0) {
        const rows = await prisma.company.findMany({
            where: { id: { in: missing }, deletedAt: null },
            select: { id: true, publicCompanyId: true, name: true },
        })
        for (const r of rows) known.set(r.id, { ...r, shopCount: 0 })
    }

    // Orders waiting per shop, one grouped count for all of them
    const shopIds = shops.map((s) => s.id)
    const waitingRows = shopIds.length
        ? await prisma.orderShop.groupBy({
              by: ["shopId"],
              where: { shopId: { in: shopIds }, ...stillWaiting() },
              _count: { _all: true },
          })
        : []
    const waiting = new Map(waitingRows.map((r) => [r.shopId, r._count._all]))

    const companies: SwitcherCompany[] = []
    for (const id of companyIds) {
        const company = known.get(id)
        if (!company) continue

        const companyShops: SwitcherShop[] = shops
            .filter((s) => s.companyId === id)
            .map((s) => ({
                id: s.id,
                publicShopId: s.publicShopId,
                name: s.name,
                status: s.status,
                waitingOrders: waiting.get(s.id) ?? 0,
            }))
            .sort((a, b) => Number(b.status === "ACTIVE") - Number(a.status === "ACTIVE") || a.name.localeCompare(b.name))

        const [{ plan }, usedShops] = await Promise.all([planForCompany(id, now), usageFor(id, "shops")])
        const limit = limitOf(plan.limits, "shops")
        const shopsLeft = limit === null ? null : Math.max(0, limit - usedShops)

        const count = companyShops.length
        const shopWord = plural(count, "shop")
        let subtitle: string
        if (hasLiveCompanyRole(access, id, now)) {
            subtitle = `${plan.name} plan · ${shopWord}`
        } else {
            const roles = [...new Set(shops.filter((s) => s.companyId === id).flatMap((s) => s.roles))]
            subtitle = roles.length > 0 ? `${roles.join(" + ")} · ${shopWord}` : `${plan.name} plan · ${shopWord}`
        }

        companies.push({
            id,
            publicCompanyId: company.publicCompanyId,
            name: company.name,
            subtitle,
            planName: plan.name,
            shopsLeft,
            shops: companyShops,
        })
    }
    companies.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))

    const activeShopId = pickActiveShop(shopIds, await readActiveShopHint())
    const activeCompanyId =
        mine?.activeId ??
        (activeShopId ? (shops.find((s) => s.id === activeShopId)?.companyId ?? null) : null) ??
        companies[0]?.id ??
        null

    return { companies, activeCompanyId, activeShopId }
}

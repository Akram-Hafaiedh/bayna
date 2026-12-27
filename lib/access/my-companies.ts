// lib/access/my-companies.ts
// The companies a person holds a company-level role in (what the Company area is about), with
// the one that is active. Server only. Used by the Company pages, the picker and the account menu.
import { prisma } from "@/lib/prisma"
import { loadAccess, type Access } from "./load"
import { pickActiveCompany } from "./active-company"
import { readActiveCompanyHint } from "./active-company-cookie"
import { pickActiveShop } from "./active-shop"
import { readActiveShopHint } from "./active-cookie"
import { reachableCompanyIds, reachableShopIds } from "./reach"

export type MyCompany = { id: string; /** what addresses and requests name the company by */ publicCompanyId: string; name: string; /** shops it has, so two companies are never just two identical names */ shopCount: number }

export type MyCompanies = {
    access: Access
    companies: MyCompany[]
    activeId: string | null
}

/** null when the person is not signed in or holds no company-level role. */
export async function loadMyCompanies(userId: string, now: Date = new Date()): Promise<MyCompanies | null> {
    const access = await loadAccess(userId)
    if (!access || access.status !== "ACTIVE") return null

    const reachable = reachableCompanyIds(access.assignments, now)
    if (reachable.length === 0) return null

    const rows = await prisma.company.findMany({
        where: { id: { in: reachable }, deletedAt: null },
        select: { id: true, publicCompanyId: true, name: true, _count: { select: { shops: { where: { deletedAt: null } } } } },
    })
    const companies: MyCompany[] = rows
        .map((r) => ({ id: r.id, publicCompanyId: r.publicCompanyId, name: r.name, shopCount: r._count.shops }))
        .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
    if (companies.length === 0) return null

    // The company of the shop they are working in is the fallback when nothing was chosen
    const hint = await readActiveCompanyHint()
    let ofActiveShop: string | null = null
    if (!(hint && companies.some((b) => b.id === hint))) {
        const shopIds = reachableShopIds(access.assignments, access.companyShops, now)
        const activeShop = pickActiveShop(shopIds, await readActiveShopHint())
        if (activeShop) {
            const shop = await prisma.shop.findUnique({ where: { id: activeShop }, select: { companyId: true } })
            ofActiveShop = shop?.companyId ?? null
        }
    }
    const activeId = pickActiveCompany(companies.map((b) => b.id), hint, ofActiveShop)
    return { access, companies, activeId }
}

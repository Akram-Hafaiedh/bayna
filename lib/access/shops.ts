// lib/access/shops.ts
// The shops a person works in (and applications still waiting), for the shop switcher.
// A shop counts when the person has a shop-level assignment for it, or a company-level assignment
// for the company it belongs to.
import { prisma } from "@/lib/prisma"

export type MyShop = {
    id: string
    /** the opaque id used in the shop's URLs (/shop/[publicShopId]/...) */
    publicShopId: string
    name: string
    city: string
    /** the company this shop belongs to */
    companyId: string
    companyName: string
    /** role names that give access, e.g. ["Company owner"] or ["Manager"] */
    roles: string[]
    /** PENDING = an application an admin has not approved yet: shown, but cannot be opened */
    status: "ACTIVE" | "PENDING"
}

const live = (now: Date) => ({ status: "ACTIVE" as const, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] })

export async function loadMyShops(userId: string, now: Date = new Date()): Promise<MyShop[]> {
    const [shopLevel, companyLevel, pending] = await Promise.all([
        prisma.accessAssignment.findMany({
            where: {
                userId,
                scope: "SHOP",
                shopId: { not: null },
                ...live(now),
                shop: { deletedAt: null, status: "ACTIVE" },
            },
            select: {
                role: { select: { name: true } },
                shop: { select: { id: true, publicShopId: true, name: true, city: true, company: { select: { id: true, name: true } } } },
            },
        }),
        prisma.accessAssignment.findMany({
            where: {
                userId,
                scope: "COMPANY",
                companyId: { not: null },
                ...live(now),
                company: { deletedAt: null },
            },
            select: {
                role: { select: { name: true } },
                company: {
                    select: {
                        id: true,
                        name: true,
                        shops: {
                            where: { deletedAt: null, status: "ACTIVE" },
                            select: { id: true, publicShopId: true, name: true, city: true },
                        },
                    },
                },
            },
        }),
        prisma.shop.findMany({
            where: { applicantId: userId, status: { in: ["DRAFT", "PENDING"] }, deletedAt: null },
            select: { id: true, publicShopId: true, name: true, city: true, company: { select: { id: true, name: true } } },
        }),
    ])

    const byShop = new Map<string, MyShop>()
    const add = (shop: { id: string; publicShopId: string; name: string; city: string }, company: { id: string; name: string }, roleName: string) => {
        const existing = byShop.get(shop.id)
        if (existing) {
            if (!existing.roles.includes(roleName)) existing.roles.push(roleName)
            return
        }
        byShop.set(shop.id, {
            id: shop.id,
            publicShopId: shop.publicShopId,
            name: shop.name,
            city: shop.city,
            companyId: company.id,
            companyName: company.name,
            roles: [roleName],
            status: "ACTIVE",
        })
    }
    for (const a of shopLevel) {
        if (a.shop) add(a.shop, a.shop.company, a.role.name)
    }
    for (const a of companyLevel) {
        if (!a.company) continue
        for (const shop of a.company.shops) add(shop, { id: a.company.id, name: a.company.name }, a.role.name)
    }

    const byName = (x: MyShop, y: MyShop) => x.name.localeCompare(y.name) || x.id.localeCompare(y.id)
    const active = [...byShop.values()].sort(byName)
    const waiting: MyShop[] = pending
        .filter((p) => !byShop.has(p.id))
        .map((p) => ({
            id: p.id,
            publicShopId: p.publicShopId,
            name: p.name,
            city: p.city,
            companyId: p.company.id,
            companyName: p.company.name,
            roles: [],
            status: "PENDING" as const,
        }))
        .sort(byName)
    return [...active, ...waiting]
}

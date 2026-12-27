// lib/access/company-options.ts
// The companies a person may add a shop to: those where they hold company.shop.create
// (a company owner does). Used by the "Create shop" form and the apply route.
import { prisma } from "@/lib/prisma"
import { can } from "./evaluate"
import { loadAccess } from "./load"
import { reachableCompanyIds } from "./reach"

export async function companiesForNewShop(userId: string, now: Date = new Date()): Promise<{ id: string; name: string }[]> {
    const access = await loadAccess(userId)
    if (!access || access.status !== "ACTIVE") return []

    const ids = reachableCompanyIds(access.assignments, now).filter((id) =>
        can(access.assignments, "company.shop.create", { companyId: id }, now)
    )
    if (ids.length === 0) return []

    const rows = await prisma.company.findMany({
        where: { id: { in: ids }, deletedAt: null },
        select: { id: true, name: true },
        orderBy: [{ name: "asc" }, { id: "asc" }],
    })
    return rows
}

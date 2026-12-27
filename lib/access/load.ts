// lib/access/load.ts
// Reads a user's account state and assignments. Nothing is cached across requests, so a role
// change, suspension or revoked assignment applies on the very next request.
import { cache } from "react"
import { prisma } from "@/lib/prisma"
import type { Role, UserStatus } from "@/app/generated/prisma/enums"
import type { AssignmentInput } from "./evaluate"

export type Access = {
    userId: string
    name: string | null
    email: string
    /** Only for deciding which dashboard to open. Never used to authorize. */
    routingRole: Role
    status: UserStatus
    assignments: AssignmentInput[]
    /** For each company the person holds a company-level assignment for: that company's approved shops */
    companyShops: Record<string, string[]>
}

export const loadAccess = cache(async (userId: string): Promise<Access | null> => {
    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
            id: true,
            name: true,
            email: true,
            role: true,
            status: true,
            deletedAt: true,
            accessAssignments: {
                select: {
                    scope: true,
                    shopId: true,
                    companyId: true,
                    status: true,
                    expiresAt: true,
                    role: { select: { name: true, permissions: true } },
                },
            },
        },
    })
    if (!user || user.deletedAt) return null

    // Company-level assignments reach every shop of the company: find those shops
    const companyIds = [
        ...new Set(user.accessAssignments.flatMap((a) => (a.scope === "COMPANY" && a.companyId ? [a.companyId] : []))),
    ]
    const companyShops: Record<string, string[]> = {}
    if (companyIds.length > 0) {
        const shops = await prisma.shop.findMany({
            // approved shops only: a shop still waiting for approval cannot be worked in
            where: { companyId: { in: companyIds }, deletedAt: null, status: "ACTIVE" },
            select: { id: true, companyId: true },
        })
        for (const s of shops) {
            if (!s.companyId) continue
                ; (companyShops[s.companyId] ??= []).push(s.id)
        }
    }

    return {
        userId: user.id,
        name: user.name,
        email: user.email,
        routingRole: user.role,
        status: user.status,
        assignments: user.accessAssignments,
        companyShops,
    }
})

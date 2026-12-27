// lib/access/role-actions.ts
// Server helpers for the role routes: the guard (who may manage the roles of a company or a shop),
// how many people use a role, and the "there is always an owner" check for a role edit.
import type { Tx } from "@/lib/audit/run"
import type { AuditActor } from "@/lib/audit/actor"
import { prisma } from "@/lib/prisma"
import type { Prisma } from "@/app/generated/prisma/client"
import { OWNERSHIP_KEY } from "./catalogue"
import { isLive, type AssignmentInput } from "./evaluate"
import { requireCompany, requireShop } from "./guard"
import { checkRoleEditKeepsOwner, type RoleMember } from "./role-rules"

export type RoleTarget = { scope: "COMPANY"; companyId: string } | { scope: "SHOP"; shopId: string }

export type RoleGuard = {
    ok: true
    userId: string
    actor: AuditActor
    level: "COMPANY" | "SHOP"
    /** the shop the role belongs to (shop roles only) */
    shopId: string | null
    companyId: string | null
    can: (key: string) => boolean
}
export type RoleGuardFail = { ok: false; error: string; status: 401 | 403 | 404 }

/**
 * Company roles are managed with company.role.*, shop roles with team.role.* in that shop (a
 * company-level role that holds it reaches every shop of its company). The person must really work there.
 */
export async function guardRoles(target: RoleTarget, name: "view" | "manage", req: Request): Promise<RoleGuard | RoleGuardFail> {
    if (target.scope === "COMPANY") {
        const g = await requireCompany(name === "manage" ? "company.role.manage" : "company.role.view", req, { companyId: target.companyId })
        if (!g.ok) return g
        return { ok: true, userId: g.userId, actor: g.actor, level: "COMPANY", shopId: null, companyId: g.company.id, can: (k) => g.can(k as never) }
    }
    const g = await requireShop(name === "manage" ? "team.role.manage" : "team.role.view", req, { shopId: target.shopId })
    if (!g.ok) return g
    return { ok: true, userId: g.userId, actor: g.actor, level: "SHOP", shopId: g.shop.id, companyId: g.shop.companyId, can: (k) => g.can(k as never) }
}

/** The owner of a stored role as a target, or null for a platform role (those are not managed here). */
export function targetOfRole(role: { companyId: string | null; shopId: string | null }): RoleTarget | null {
    if (role.shopId) return { scope: "SHOP", shopId: role.shopId }
    if (role.companyId) return { scope: "COMPANY", companyId: role.companyId }
    return null
}

/** People holding the role and invitations still waiting for it. */
export async function roleUsage(tx: Tx | typeof prisma, roleId: string): Promise<{ members: number; invites: number }> {
    const [members, invites] = await Promise.all([
        tx.accessAssignment.count({ where: { roleId } }),
        tx.accessInvite.count({ where: { roleId, status: "PENDING" } }),
    ])
    return { members, invites }
}

/**
 * Would saving `newPermissions` on this role leave its level without an owner? A company role is
 * measured against the company team; a shop role against the shop team plus the company-level team
 * of its company (a company owner owns every shop).
 */
export async function assertRoleEditKeepsOwner(
    tx: Tx,
    role: { id: string; companyId: string | null; shopId: string | null },
    newPermissions: readonly string[],
    now: Date = new Date()
): Promise<{ ok: true } | { ok: false; error: string }> {
    let where: Prisma.AccessAssignmentWhereInput
    let key: string
    if (role.shopId) {
        const shop = await tx.shop.findUnique({ where: { id: role.shopId }, select: { companyId: true } })
        where = {
            OR: [
                { scope: "SHOP" as const, shopId: role.shopId },
                ...(shop?.companyId ? [{ scope: "COMPANY" as const, companyId: shop.companyId }] : []),
            ],
        }
        key = OWNERSHIP_KEY.SHOP
    } else if (role.companyId) {
        where = { scope: "COMPANY" as const, companyId: role.companyId }
        key = OWNERSHIP_KEY.COMPANY
    } else {
        return { ok: true }
    }
    const rows = await tx.accessAssignment.findMany({
        where,
        select: {
            roleId: true,
            scope: true,
            shopId: true,
            companyId: true,
            status: true,
            expiresAt: true,
            role: { select: { name: true, permissions: true } },
            user: { select: { status: true, deletedAt: true } },
        },
    })
    const members: RoleMember[] = rows.map((r) => {
        const input: AssignmentInput = r
        return {
            roleId: r.roleId,
            permissions: r.role.permissions,
            live: isLive(input, now) && r.user.status === "ACTIVE" && r.user.deletedAt === null,
        }
    })
    return checkRoleEditKeepsOwner(members, role.id, newPermissions, key)
}

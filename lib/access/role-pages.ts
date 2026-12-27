// lib/access/role-pages.ts
// What the role screens need on the server: for one company or shop, what this person may do with its
// roles (view, manage, which keys they may hand out), the roles as list rows, and one role for the
// editor. Server only. The routes check everything again; this only decides what to show.
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { requireShopPage } from "@/lib/shops/shop-auth"
import { shopPath } from "@/lib/shops/shop-paths"
import { requireCompanyArea } from "@/lib/companies/company-auth"
import { loadAccess, type Access } from "./load"
import { ALL_COMPANY_KEYS, ALL_SHOP_KEYS } from "./catalogue"
import { effective, has } from "./evaluate"
import { loadRoleRows } from "./roles-data"
import { targetOfRole } from "./role-actions"
import type { RoleListItem } from "./role-list"

/** One place that owns roles (a company or a shop), as this person can use it. */
export type OwnerOption = {
    scope: "COMPANY" | "SHOP"
    /** the public company id or the public shop id: what screens and requests name the owner by */
    id: string
    label: string
    canView: boolean
    canManage: boolean
    /** every permission that can be chosen for a role of this owner */
    keys: string[]
    /** the keys this person holds, so the ones they may hand out */
    grantable: string[]
    canEverything: boolean
}

/** The shop a person is working in: its roles can hand out the roles of its company, so they may look at those. */
export type ViaShop = { id: string; companyId: string | null }

export function companyOwner(access: Access, company: { id: string; publicCompanyId: string; name: string }, via?: ViaShop | null): OwnerOption {
    const eff = effective(access.assignments, { companyId: company.id })
    const keys = [...ALL_COMPANY_KEYS]
    const viaShop =
        !!via && via.companyId === company.id && has(effective(access.assignments, { shopId: via.id, companyId: company.id }), "team.role.view")
    return {
        scope: "COMPANY",
        id: company.publicCompanyId,
        label: company.name,
        canView: has(eff, "company.role.view") || viaShop,
        canManage: has(eff, "company.role.manage"),
        keys,
        grantable: keys.filter((k) => has(eff, k)),
        canEverything: eff.all,
    }
}

export function shopOwner(access: Access, shop: { id: string; publicShopId: string; name: string }, companyId: string | null): OwnerOption {
    const eff = effective(access.assignments, { shopId: shop.id, companyId })
    const keys = [...ALL_SHOP_KEYS]
    return {
        scope: "SHOP",
        id: shop.publicShopId,
        label: shop.name,
        canView: has(eff, "team.role.view"),
        canManage: has(eff, "team.role.manage"),
        keys,
        grantable: keys.filter((k) => has(eff, k)),
        canEverything: eff.all,
    }
}

/** The roles of every owner this person may look at, as rows for the list screen. */
export async function loadRoleItems(owners: readonly OwnerOption[]): Promise<RoleListItem[]> {
    const lists = await Promise.all(
        owners
            .filter((o) => o.canView)
            .map(async (o) => {
                const rows = await loadRoleRows(
                    o.scope === "COMPANY" ? { scope: "COMPANY", publicCompanyId: o.id } : { scope: "SHOP", publicShopId: o.id },
                    (k) => o.canEverything || o.grantable.includes(k),
                    o.canManage
                )
                return rows.map((r): RoleListItem => ({ ...r, owner: { scope: o.scope, id: o.id, name: o.label } }))
            })
    )
    return lists.flat()
}

export type EditorRole = {
    id: string
    name: string
    description: string | null
    permissions: string[]
    members: number
    invites: number
    owner: OwnerOption
    /** this person may change it: they manage roles there and hold every key it holds */
    editable: boolean
}

/** One stored role for the editor, or null when it does not exist or this person may not look at it. */
export async function loadEditorRole(access: Access, roleId: string, via?: ViaShop | null): Promise<EditorRole | null> {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(roleId)) return null
    const role = await prisma.accessRole.findUnique({
        where: { publicRoleId: roleId },
        select: { id: true, publicRoleId: true, name: true, description: true, permissions: true, companyId: true, shopId: true },
    })
    if (!role) return null
    const target = targetOfRole(role)
    if (!target) return null // platform roles are not edited here

    let owner: OwnerOption
    if (target.scope === "COMPANY") {
        const b = await prisma.company.findFirst({ where: { id: target.companyId, deletedAt: null }, select: { id: true, publicCompanyId: true, name: true } })
        if (!b) return null
        owner = companyOwner(access, b, via)
    } else {
        const s = await prisma.shop.findFirst({ where: { id: target.shopId, deletedAt: null }, select: { id: true, publicShopId: true, name: true, companyId: true } })
        if (!s) return null
        owner = shopOwner(access, s, s.companyId)
    }
    if (!owner.canView) return null

    const [members, invites] = await Promise.all([
        prisma.accessAssignment.count({ where: { roleId: role.id } }),
        prisma.accessInvite.count({ where: { roleId: role.id, status: "PENDING" } }),
    ])
    const holdsAll = role.permissions.every((k) => owner.canEverything || owner.grantable.includes(k))
    return {
        id: role.publicRoleId,
        name: role.name,
        description: role.description,
        permissions: role.permissions,
        members,
        invites,
        owner,
        editable: owner.canManage && holdsAll,
    }
}

export type ShopRolesContext =
    | { ready: false; reason: "not-approved" | "no-access" }
    | {
        ready: true
        access: Access
        shop: { id: string; publicShopId: string; name: string; /** the shop's address, "/shop/<publicShopId>" */ base: string }
        /** the shop's own roles first, then (when this person may look at them) the company's */
        owners: OwnerOption[]
        via: ViaShop
    }

/** Everything the shop-area role pages need: the active shop, who this is, and the places that own roles. */
export async function loadShopRolesContext(publicShopId: string): Promise<ShopRolesContext> {
    const shop = await requireShopPage(publicShopId)
    const session = await auth()
    const access = session?.user?.id ? await loadAccess(session.user.id) : null
    if (shop?.status !== "ACTIVE" || !access) return { ready: false, reason: "not-approved" }

    const found = await prisma.shop.findUnique({
        where: { id: shop.id },
        select: { name: true, companyId: true, company: { select: { id: true, publicCompanyId: true, name: true, deletedAt: true } } },
    })
    const company = found?.company && !found.company.deletedAt ? found.company : null
    const via: ViaShop = { id: shop.id, companyId: company?.id ?? null }
    const shopOpt = shopOwner(access, { id: shop.id, publicShopId: shop.publicShopId, name: found?.name ?? shop.name }, company?.id ?? null)
    const owners = [shopOpt, ...(company ? [companyOwner(access, company, via)] : [])]
    if (!owners.some((o) => o.canView)) return { ready: false, reason: "no-access" }
    return { ready: true, access, shop: { id: shop.id, publicShopId: shop.publicShopId, name: found?.name ?? shop.name, base: shopPath(shop.publicShopId, "") }, owners, via }
}

/** Everything the Company-area role pages need: the company, who this is, and the company plus each of its shops as owners. */
export async function loadCompanyRolesContext(publicCompanyId: string): Promise<{ access: Access; company: { id: string; publicCompanyId: string; name: string }; owners: OwnerOption[] }> {
    const { company, access } = await requireCompanyArea(publicCompanyId)
    const shops = await prisma.shop.findMany({
        where: { companyId: company.id, deletedAt: null, status: "ACTIVE" },
        orderBy: [{ name: "asc" }, { id: "asc" }],
        select: { id: true, publicShopId: true, name: true },
    })
    return {
        access,
        company: { id: company.id, publicCompanyId: company.publicCompanyId, name: company.name },
        owners: [companyOwner(access, company), ...shops.map((s) => shopOwner(access, s, company.id))],
    }
}

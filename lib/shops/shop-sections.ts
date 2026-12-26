// lib/shops/shop-sections.ts
// The shop's pages as named sections, each gated by the permission keys that let someone use it.
// The navigation (icon bar and sub-nav) and the dashboard ask this file what the person may see;
// pages and API routes still check permissions themselves — this only decides what is shown.
// Pure (unit tested): `allowed` is any "do I hold this key?" function.
import type { ShopPermission } from "@/lib/access/catalogue"

export type ShopSection = {
    /** url section under /shop/[publicShopId], for example "orders" */
    key: string
    label: string
    /** Sidebar group the section sits under */
    group: "top" | "sell" | "manage" | "settings"
    /** The person sees the section when they hold ANY of these keys (empty = everyone in the shop) */
    anyOf: readonly ShopPermission[]
}

export const SHOP_SECTIONS: readonly ShopSection[] = [
    { key: "dashboard", label: "Overview", group: "top", anyOf: [] },
    {
        key: "orders",
        label: "Orders",
        group: "top",
        anyOf: ["order.request.view_all", "order.request.view_assigned", "order.request.accept", "order.request.update_status"],
    },
    { key: "products", label: "Products", group: "sell", anyOf: ["product.listing.view"] },
    {
        key: "inventory",
        label: "Inventory",
        group: "sell",
        anyOf: ["inventory.movement.view", "product.stock.edit", "inventory.location.manage", "inventory.adjustment.create", "inventory.transfer.create"],
    },
    { key: "inventory/warehouses", label: "Warehouses", group: "sell", anyOf: ["inventory.location.manage"] },
    { key: "inventory/history", label: "Movements", group: "sell", anyOf: ["inventory.movement.view"] },
    { key: "team", label: "Team", group: "manage", anyOf: ["team.member.view", "team.role.view"] },
    { key: "roles", label: "Roles", group: "manage", anyOf: ["team.role.view", "team.role.manage"] },
    { key: "activity", label: "Activity", group: "manage", anyOf: ["activity.log.view"] },
    { key: "taxes", label: "Taxes", group: "settings", anyOf: ["pricing.tax.manage"] },
    { key: "profile", label: "Shop profile", group: "settings", anyOf: ["shop.profile.view"] },
] as const

/** The sections this person may open in this shop. `allowed(key)` answers "do they hold this permission?" */
export function visibleSections(allowed: (key: ShopPermission) => boolean): ShopSection[] {
    return SHOP_SECTIONS.filter((s) => s.anyOf.length === 0 || s.anyOf.some(allowed))
}

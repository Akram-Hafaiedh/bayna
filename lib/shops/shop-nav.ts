// lib/shops/shop-nav.ts
// Turns the sections a person may open (lib/shops/shop-sections.ts) into the grouped
// links the sidebar and the top-bar "Workspace" menu draw. Pure, so it is unit tested.
import { lastShopPath, shopPath } from "@/lib/shops/shop-paths"
import type { SidebarGroup, SidebarLink } from "@/components/shell/AppSidebar"
import type { ShopSection } from "@/lib/shops/shop-sections"

const GROUP_TITLES: Record<ShopSection["group"], string | null> = {
    top: null,
    sell: "Sell",
    manage: "Manage",
    settings: "Settings",
}

const GROUP_ORDER: ShopSection["group"][] = ["top", "sell", "manage", "settings"]

/** Sidebar groups for one shop. `ordersBadge` marks the Orders link while requests wait. */
export function shopNavGroups(sections: readonly ShopSection[], publicShopId: string, ordersBadge = 0): SidebarGroup[] {
    return GROUP_ORDER.map((g) => ({
        title: GROUP_TITLES[g],
        links: sections
            .filter((s) => s.group === g)
            .map((s): SidebarLink => ({
                href: shopPath(publicShopId, s.key),
                label: s.label,
                badge: s.key === "orders" ? ordersBadge : undefined,
            })),
    })).filter((g) => g.links.length > 0)
}

/** The same sections as a flat link list, for menus that do not group (the top-bar dropdown). */
export function shopNavLinks(sections: readonly ShopSection[], publicShopId: string | null, ordersBadge = 0): SidebarLink[] {
    return sections.map((s) => ({
        href: publicShopId ? shopPath(publicShopId, s.key) : lastShopPath(s.key),
        label: s.label,
        badge: s.key === "orders" ? ordersBadge : undefined,
    }))
}

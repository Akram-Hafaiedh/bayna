// lib/backoffice/sidebar-nav.ts
// The one sidebar of the back office: the same groups everywhere, resolved against
// the area the person is in. Shop-scoped items point at /shop/[publicShopId], company
// items at /companies/[publicCompanyId]; an item may offer both and the current
// context decides (falling back to the other area when the primary target is not
// available to this person). Pure — layouts compute permissions, this only maps.
import { shopPath } from "@/lib/shops/shop-paths"
import type { ShopSection } from "@/lib/shops/shop-sections"

export type IconName =
    | "home"
    | "bag"
    | "box"
    | "file"
    | "users"
    | "layers"
    | "truck"
    | "percent"
    | "receipt"
    | "chart"
    | "store"
    | "shield"
    | "activity"
    | "help"
    | "back"
    | "chevrons"
    | "chevron"
    | "building"
    | "plus"
    | "card"
    | "updown"

export type BackofficeSidebarItem = {
    key: string
    label: string
    icon: IconName
    /** Section under /shop/[publicShopId] ("dashboard" = the shop overview) */
    shop?: string
    /** Section under /companies/[publicCompanyId] ("" = the company home) */
    company?: string
    /** Which company permission bucket must allow the company link; absent = any company access */
    companyPerm?: CompanyNavPerm
    /** Page does not exist yet: muted with a "Coming soon" pill */
    soon?: boolean
    /** Match the pathname exactly (parents of sub-pages, so Warehouses does not also light up Inventory) */
    exact?: boolean
}

export type BackofficeSidebarGroup = {
    /** null = untitled top group */
    title: string | null
    items: BackofficeSidebarItem[]
}

/** Resolved item handed to the sidebar component: `path` is always absolute. */
export type ResolvedNavItem = {
    key: string
    label: string
    icon: IconName
    path?: string
    soon?: boolean
    /** Match the pathname exactly (area home pages are prefixes of all their subpages) */
    exact?: boolean
}

export type ResolvedNavGroup = {
    title: string | null
    items: ResolvedNavItem[]
}

/** The company-level permission buckets the sidebar understands. */
export type CompanyNavPerm = "shops" | "team" | "roles" | "subscription" | "profile" | "activity"

/** The designed navigation, in order (the mockup's Sales / Purchases / Stock / Money IA). */
export const BACKOFFICE_NAV_GROUPS: BackofficeSidebarGroup[] = [
    {
        title: null,
        items: [
            { key: "overview", label: "Overview", icon: "home", shop: "dashboard", company: "" },
            { key: "orders", label: "Orders", icon: "bag", shop: "orders" },
        ],
    },
    {
        title: "Sales",
        items: [
            { key: "clients", label: "Clients", icon: "users", soon: true },
            { key: "quotes", label: "Quotes", icon: "file", soon: true },
            { key: "invoices", label: "Invoices", icon: "file", soon: true },
            { key: "delivery-notes", label: "Delivery notes", icon: "truck", soon: true },
            { key: "credit-notes", label: "Credit notes", icon: "file", soon: true },
            { key: "receipts", label: "Receipts", icon: "receipt", soon: true },
            { key: "payments-received", label: "Payments received", icon: "card", soon: true },
        ],
    },
    {
        title: "Purchases",
        items: [
            { key: "providers", label: "Providers", icon: "truck", soon: true },
            { key: "purchase-orders", label: "Purchase orders", icon: "file", soon: true },
            { key: "goods-receipts", label: "Goods receipts", icon: "box", soon: true },
            { key: "provider-invoices", label: "Provider invoices", icon: "file", soon: true },
            { key: "provider-credit-notes", label: "Provider credit notes", icon: "file", soon: true },
            { key: "payments-made", label: "Payments made", icon: "card", soon: true },
        ],
    },
    {
        title: "Stock",
        items: [
            { key: "products", label: "Products", icon: "box", shop: "products" },
            { key: "inventory", label: "Inventory", icon: "layers", shop: "inventory", exact: true },
            { key: "warehouses", label: "Warehouses", icon: "store", shop: "inventory/warehouses" },
            { key: "movements", label: "Movements", icon: "updown", shop: "inventory/history" },
        ],
    },
    {
        title: "Money",
        items: [
            { key: "bank-accounts", label: "Bank accounts", icon: "card", soon: true },
            { key: "taxes", label: "Taxes", icon: "percent", shop: "taxes" },
            { key: "accounting", label: "Accounting", icon: "layers", soon: true },
            { key: "expenses", label: "Expenses", icon: "receipt", soon: true },
            { key: "reports", label: "Reports", icon: "chart", soon: true },
        ],
    },
    {
        title: "People",
        items: [
            { key: "team", label: "Team", icon: "users", shop: "team", company: "team", companyPerm: "team" },
            { key: "roles", label: "Roles", icon: "shield", shop: "roles", company: "roles", companyPerm: "roles" },
        ],
    },
    {
        title: "Company",
        items: [
            { key: "shops", label: "Shops", icon: "store", company: "shops", companyPerm: "shops" },
            { key: "company-profile", label: "Company profile", icon: "building", company: "profile", companyPerm: "profile" },
            { key: "document-design", label: "Document design", icon: "file", soon: true },
            { key: "subscription", label: "Subscription", icon: "receipt", company: "subscription", companyPerm: "subscription" },
            { key: "activity", label: "Activity", icon: "activity", shop: "activity", company: "activity", companyPerm: "activity" },
        ],
    },
]

export const BACKOFFICE_FOOTER_ITEMS: ResolvedNavItem[] = [
    { key: "help", label: "Help and support", icon: "help", path: "/help", soon: true },
    { key: "marketplace", label: "Back to the marketplace", icon: "back", path: "/" },
]

export type BackofficeNavContext = {
    /** Which area the person is looking at right now */
    context: "shop" | "company"
    /** The shop shop-scoped items point at: the page's shop, or the resolved "current" shop on company pages */
    shopPublicId?: string | null
    companyPublicId?: string | null
    /** Sections this person may open in `shopPublicId` (visibleSections output) */
    shopSections?: readonly ShopSection[]
    /** What they may do at company level; absent/false hides the link */
    companyPerms?: Partial<Record<CompanyNavPerm, boolean>>
}

/**
 * The nav for one render, filtered by what the person may see. Items whose page does not
 * exist stay as "Coming soon" placeholders; items the person cannot open are dropped.
 * In the company area, shop-scoped items point at the current shop when there is one,
 * else at the company's Shops page (where a shop can be picked).
 */
export function backofficeGroups(ctx: BackofficeNavContext): ResolvedNavGroup[] {
    const shopBase = ctx.shopPublicId ? `/shop/${ctx.shopPublicId}` : null
    const companyBase = ctx.companyPublicId ? `/companies/${ctx.companyPublicId}` : null
    const visible = new Set((ctx.shopSections ?? []).map((s) => s.key))
    const perms = ctx.companyPerms ?? {}
    const anyCompanyAccess = Object.values(perms).some(Boolean)

    const shopPathFor = (section: string): string | null => {
        if (!shopBase) return null
        if (!visible.has(section)) return null
        return shopPath(ctx.shopPublicId!, section)
    }

    const companyPathFor = (item: BackofficeSidebarItem): string | null => {
        if (!companyBase || item.company === undefined) return null
        // In the company area the person is already inside it, so ungated links (Overview) always show;
        // from a shop page a company link needs at least one company permission to be worth showing.
        if (item.companyPerm ? !perms[item.companyPerm] : ctx.context === "shop" && !anyCompanyAccess) return null
        return item.company ? `${companyBase}/${item.company}` : companyBase
    }

    // When the company area has no current shop, shop items still lead somewhere useful
    const shopsFallback = companyBase ? `${companyBase}/shops` : null

    const resolve = (item: BackofficeSidebarItem): ResolvedNavItem | null => {
        if (item.soon) return { key: item.key, label: item.label, icon: item.icon, soon: true }

        const shopFirst = ctx.context === "shop"
        const targets: (() => string | null)[] = shopFirst
            ? [() => (item.shop ? shopPathFor(item.shop) : null), () => companyPathFor(item)]
            : [() => companyPathFor(item), () => (item.shop ? shopPathFor(item.shop) ?? shopsFallback : null)]

        for (const target of targets) {
            const path = target()
            if (path) return { key: item.key, label: item.label, icon: item.icon, path, exact: item.exact || item.key === "overview" || undefined }
        }
        return null
    }

    return BACKOFFICE_NAV_GROUPS.map((g) => ({
        title: g.title,
        items: g.items.map(resolve).filter((i): i is ResolvedNavItem => i !== null),
    })).filter((g) => g.items.length > 0)
}

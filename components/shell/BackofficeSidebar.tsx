"use client"
// components/shell/BackofficeSidebar.tsx
// The single left navigation of the back office, shared by the shop and business
// areas: identity block (the workspace switcher trigger), grouped links and a
// small footer. Groups arrive already resolved and permission-filtered
// (lib/backoffice/sidebar-nav.ts); this only draws them. `active` marks the
// current page; when omitted the pathname is matched against each link's href.
import Link from "next/link"
import { usePathname } from "next/navigation"
import { IBM_Plex_Mono, Manrope } from "next/font/google"
import type { ReactNode } from "react"
import { isActiveLink } from "@/lib/shared/active-link"
import { NavIcon } from "./NavIcon"
import {
    BACKOFFICE_FOOTER_ITEMS,
    type ResolvedNavGroup,
    type ResolvedNavItem,
} from "@/lib/backoffice/sidebar-nav"

const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope" })
const plexMono = IBM_Plex_Mono({
    subsets: ["latin"],
    weight: ["400", "500", "600"],
    variable: "--font-plex-mono",
})

function initialsOf(name: string): string {
    const words = name.trim().split(/\s+/).filter(Boolean)
    if (words.length === 0) return "?"
    return words
        .slice(0, 2)
        .map((w) => w[0]!.toUpperCase())
        .join("")
}

export type BackofficeSidebarProps = {
    /** Identity block fallback (used when no `switcher` is given, and on mobile) */
    shopName: string
    companyName: string
    /** Avatar letters; derived from `shopName` when omitted */
    initials?: string
    /** Key of the current page; derived from the pathname when omitted */
    active?: string
    /** Count shown as the amber badge on Orders */
    ordersBadge?: number
    /** Path prefix used to resolve items that carry no absolute `path` */
    basePath?: string
    /** Replaces the identity block — pass the workspace switcher trigger here */
    switcher?: ReactNode
    /** Called when the fallback identity block is clicked */
    onSwitcherClick?: () => void
    groups?: ResolvedNavGroup[]
    footer?: ResolvedNavItem[]
}

export default function BackofficeSidebar({
    shopName,
    companyName,
    initials,
    active,
    ordersBadge = 0,
    basePath = "",
    switcher,
    onSwitcherClick,
    groups = [],
    footer = BACKOFFICE_FOOTER_ITEMS,
}: BackofficeSidebarProps) {
    const pathname = usePathname()

    const itemHref = (item: ResolvedNavItem): string => {
        if (item.path?.startsWith("/")) return item.path
        if (item.path) return `${basePath}/${item.path}`.replace(/\/$/, "") || basePath || "/"
        return `${basePath}/${item.key}`.replace(/\/$/, "") || basePath || "/"
    }

    const resolveActive = (item: ResolvedNavItem): boolean => {
        if (active) return item.key === active
        const href = itemHref(item)
        return item.exact ? pathname === href : isActiveLink(pathname, href)
    }

    const navLink = (item: ResolvedNavItem, mobile = false) => {
        const isActive = !item.soon && resolveActive(item)
        const badge = item.key === "orders" && ordersBadge > 0 ? ordersBadge : 0

        const className = mobile
            ? `flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-medium transition ${
                  isActive
                      ? "border-[#124047] bg-[#124047] text-white"
                      : "border-[#0E353B] bg-[#0A2A30] text-[#CFC8B8] hover:text-white"
              }`
            : `flex h-10 items-center gap-3 rounded-[9px] px-3 text-[13.5px] transition ${
                  item.soon
                      ? "text-[#7E8B88]"
                      : isActive
                        ? "bg-[#124047] font-semibold text-white"
                        : "font-medium text-[#CFC8B8] hover:bg-[#0F3A41]"
              }`

        const inner = (
            <>
                <NavIcon name={item.icon} />
                <span className="min-w-0 flex-1 truncate text-left">{item.label}</span>
                {badge > 0 && (
                    <span className="flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-[#E9A23B] px-1.5 text-[11px] font-semibold text-[#1A1206] [font-family:var(--font-plex-mono),monospace]">
                        {badge > 99 ? "99+" : badge}
                    </span>
                )}
                {item.soon && (
                    <span className="shrink-0 rounded-full border border-[#0E353B] px-2 py-0.5 text-[10px] font-semibold text-[#7E8B88]">
                        Coming soon
                    </span>
                )}
            </>
        )

        if (item.soon) {
            return (
                <span key={item.key} className={className} aria-disabled="true">
                    {inner}
                </span>
            )
        }
        return (
            <Link key={item.key} href={itemHref(item)} aria-current={isActive ? "page" : undefined} className={className}>
                {inner}
            </Link>
        )
    }

    const avatarInitials = initials ?? initialsOf(shopName)

    return (
        <>
            {/* Small screens: slim top strip with the same links, refined later */}
            <div className={`${manrope.variable} ${plexMono.variable} w-full min-w-0 min-[720px]:hidden`}>
                <div className="flex items-center gap-3 border-b border-[#0E353B] bg-[#0A2A30] px-4 py-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#0E4F57] text-[13px] font-bold text-white">
                        {avatarInitials}
                    </span>
                    <div className="min-w-0 flex-1 leading-tight">
                        <p className="truncate text-[14px] font-semibold text-white">{shopName}</p>
                        <p className="truncate text-[11.5px] text-[#8A9794]">{companyName}</p>
                    </div>
                </div>
                <nav aria-label="Back-office sections" className="overflow-x-auto bg-[#0A2A30] px-3 py-2">
                    <div className="flex items-center gap-1">
                        {groups.flatMap((g) => g.items).map((item) => navLink(item, true))}
                    </div>
                </nav>
            </div>

            {/* Desktop / tablet: the fixed sidebar, full viewport height (AppShell keeps the page from scrolling) */}
            <aside
                className={`${manrope.variable} ${plexMono.variable} hidden h-screen w-[272px] shrink-0 flex-col overflow-y-auto bg-[#0A2A30] px-3 pb-4 pt-4 text-[#CFC8B8] [font-family:var(--font-manrope),sans-serif] min-[720px]:flex`}
            >
                {/* Identity block (or the provided switcher trigger) */}
                {switcher ?? (
                    <button
                        type="button"
                        onClick={onSwitcherClick}
                        className="flex w-full items-center gap-3 rounded-[10px] px-1 py-1 text-left transition hover:bg-[#0F3A41]"
                    >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#0E4F57] text-[15px] font-bold text-white">
                            {avatarInitials}
                        </span>
                        <span className="min-w-0 flex-1 leading-tight">
                            <span className="block truncate text-[15px] font-semibold text-white">{shopName}</span>
                            <span className="block truncate text-[12.5px] text-[#8A9794]">{companyName}</span>
                        </span>
                        <NavIcon name="chevrons" />
                    </button>
                )}

                {/* Navigation */}
                <nav aria-label="Back-office sections" className="mt-2 flex-1">
                    {groups.map((g, gi) => (
                        <div key={g.title ?? gi}>
                            {g.title && (
                                <p className="px-3 pb-1.5 pt-[18px] text-[11px] font-semibold uppercase tracking-[0.09em] text-[#8A9794]">
                                    {g.title}
                                </p>
                            )}
                            <ul className="space-y-0.5">
                                {g.items.map((item) => (
                                    <li key={item.key}>{navLink(item)}</li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </nav>

                {/* Footer */}
                <div className="mt-4 border-t border-[#0E353B] pt-3">
                    <ul className="space-y-0.5">
                        {footer.map((item) => (
                            <li key={item.key}>{navLink(item)}</li>
                        ))}
                    </ul>
                </div>
            </aside>
        </>
    )
}

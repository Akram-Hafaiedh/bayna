"use client"
// The shop's sections as icons next to the logo — a quick switch between the pages the sub-nav
// lists. Only the sections the person may open are shown (the layout works that out from their
// permissions); the orders icon carries a badge while requests wait for an answer.
// The name shows as a tooltip under the icon, and the icon turns green while you are inside it.
import Link from "next/link"
import { useParams, usePathname } from "next/navigation"
import { isActiveLink } from "@/lib/shared/active-link"
import { lastShopPath, shopPath } from "@/lib/shops/shop-paths"
import type { ReactNode } from "react"

type Module = { /** section key, same as lib/shops/shop-sections.ts */ key: string; label: string; icon: ReactNode }

const svg = (children: ReactNode) => (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {children}
    </svg>
)

const ICONS: Record<string, ReactNode> = {
    orders: svg(<><path d="M9 5h11v14H9z" /><path d="M9 5a3 3 0 0 0-6 0v14a3 3 0 0 0 6 0" /><path d="M12 9h5M12 13h5" /></>),
    products: svg(<><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z" /><path d="M4 7.5 12 12l8-4.5" /><path d="M12 12v9" /></>),
    inventory: svg(<><path d="M3 9.5 12 4l9 5.5" /><path d="M5 8.5V20h14V8.5" /><path d="M9 20v-6h6v6" /></>),
    team: svg(<><circle cx="9" cy="8" r="3.2" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" /><path d="M16 5.2a3 3 0 0 1 0 5.6" /><path d="M18 14.4c1.9.9 3 2.8 3 5.6" /></>),
    roles: svg(<><circle cx="8" cy="15" r="4" /><path d="m10.9 12.1 8.6-8.6" /><path d="m15 6 2.5 2.5M18 3l2.5 2.5" /></>),
    activity: svg(<><path d="M3 12h4l3-8 4 16 3-8h4" /></>),
    taxes: svg(<><path d="M19 5 5 19" /><circle cx="7" cy="7" r="2.2" /><circle cx="17" cy="17" r="2.2" /></>),
    profile: svg(<><path d="M4 9.5 5.5 4h13L20 9.5" /><path d="M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0" /><path d="M5 12.5V20h14v-7.5" /><path d="M10 20v-4.5h4V20" /></>),
}

const LABELS: Record<string, string> = {
    orders: "Orders",
    products: "Products",
    inventory: "Inventory",
    team: "Team",
    roles: "Roles",
    activity: "Activity",
    taxes: "Taxes",
    profile: "Shop profile",
}

export default function ModuleNav({ allowed, ordersBadge = 0 }: { allowed?: string[]; ordersBadge?: number }) {
    const pathname = usePathname()
    const params = useParams<{ publicShopId?: string }>()
    const publicShopId = typeof params?.publicShopId === "string" ? params.publicShopId : null

    // Without a list from the server (pages outside the shop area) every icon stays reachable;
    // the shop's own pages are the only ones that know which sections the person may open.
    const keys = allowed ?? Object.keys(ICONS)
    const modules = keys.filter((k) => ICONS[k]).map((key) => ({ key, label: LABELS[key], icon: ICONS[key] }))

    return (
        <nav aria-label="Shop modules" className="flex items-center gap-0.5">
            {modules.map((m) => {
                // Inside a shop the icons stay in that shop; elsewhere they open the shop you used last
                const href = publicShopId ? shopPath(publicShopId, m.key) : lastShopPath(m.key)
                const active = publicShopId ? isActiveLink(pathname, href) : false
                return (
                    <Link
                        key={m.key}
                        href={href}
                        aria-label={m.label}
                        aria-current={active ? "page" : undefined}
                        className={`group relative flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 ${active ? "bg-emerald-50 text-emerald-600" : "text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
                            }`}
                    >
                        {m.icon}
                        {m.key === "orders" && ordersBadge > 0 && (
                            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white">
                                {ordersBadge > 9 ? "9+" : ordersBadge}
                            </span>
                        )}
                        <span
                            role="tooltip"
                            className="pointer-events-none absolute left-1/2 top-full z-50 mt-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-zinc-900 px-2 py-1 text-xs font-medium text-white opacity-0 shadow-md transition-opacity delay-150 group-hover:opacity-100 group-focus-visible:opacity-100"
                        >
                            {m.label}
                        </span>
                    </Link>
                )
            })}
        </nav>
    )
}

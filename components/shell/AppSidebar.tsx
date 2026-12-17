"use client"
// components/shell/AppSidebar.tsx
// The back-office navigation: a grouped left sidebar on desktop and a scrollable
// strip on small screens. Used by the shop, business and admin areas so every
// level of the app navigates the same way. Groups and links are worked out by
// the server layout (permissions already applied); this only draws them.
import Link from "next/link"
import { usePathname } from "next/navigation"
import { isActiveLink } from "@/lib/shared/active-link"
import type { ReactNode } from "react"

export type SidebarLink = {
    href: string
    label: string
    /** Small count shown on the right (for example orders waiting) */
    badge?: number
}

export type SidebarGroup = {
    /** Small uppercase heading; null for the untitled first group */
    title: string | null
    links: SidebarLink[]
}

function LinkList({ groups, mobile = false }: { groups: SidebarGroup[]; mobile?: boolean }) {
    const pathname = usePathname()
    return (
        <>
            {groups.map((g, gi) => (
                <div key={g.title ?? gi} className={mobile ? "contents" : "mt-5 first:mt-0"}>
                    {g.title && !mobile && (
                        <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                            {g.title}
                        </p>
                    )}
                    <ul className={mobile ? "flex items-center gap-1" : "space-y-0.5"}>
                        {g.links.map((l) => {
                            const active = isActiveLink(pathname, l.href)
                            return (
                                <li key={l.href} className={mobile ? "shrink-0" : undefined}>
                                    <Link
                                        href={l.href}
                                        aria-current={active ? "page" : undefined}
                                        className={
                                            mobile
                                                ? `flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-medium transition ${
                                                      active
                                                          ? "border-zinc-900 bg-zinc-900 text-white"
                                                          : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900"
                                                  }`
                                                : `flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm transition ${
                                                      active
                                                          ? "bg-zinc-100 font-medium text-zinc-900"
                                                          : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900"
                                                  }`
                                        }
                                    >
                                        <span className="truncate">{l.label}</span>
                                        {!!l.badge && l.badge > 0 && (
                                            <span
                                                className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold ${
                                                    mobile
                                                        ? active
                                                            ? "bg-white/20 text-white"
                                                            : "bg-red-500 text-white"
                                                        : "bg-red-500 text-white"
                                                }`}
                                            >
                                                {l.badge > 99 ? "99+" : l.badge}
                                            </span>
                                        )}
                                    </Link>
                                </li>
                            )
                        })}
                    </ul>
                </div>
            ))}
        </>
    )
}

export default function AppSidebar({
    groups,
    top,
    footer,
}: {
    groups: SidebarGroup[]
    /** Rendered above the links on desktop and above the strip on mobile (the area switcher) */
    top?: ReactNode
    /** Pinned to the bottom of the desktop sidebar (for example "Back to the marketplace") */
    footer?: SidebarLink[]
}) {
    return (
        <>
            {/* Mobile: switcher + scrollable link strip under the top bar */}
            <div className="border-b border-zinc-200 bg-white md:hidden">
                {top && <div className="px-4 pt-3">{top}</div>}
                <nav aria-label="Sections" className="overflow-x-auto px-4 py-3">
                    <LinkList groups={groups} mobile />
                </nav>
            </div>

            {/* Desktop: sticky grouped sidebar */}
            <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-60 shrink-0 flex-col overflow-y-auto border-r border-zinc-200 bg-white px-3 pb-4 pt-6 md:flex">
                {top && <div className="px-1 pb-3">{top}</div>}
                <nav aria-label="Sections" className="flex-1">
                    <LinkList groups={groups} />
                </nav>
                {footer && footer.length > 0 && (
                    <div className="mt-4 space-y-0.5 border-t border-zinc-100 pt-3">
                        {footer.map((l) => (
                            <Link
                                key={l.href}
                                href={l.href}
                                className="block rounded-lg px-3 py-2 text-sm text-zinc-500 transition hover:bg-zinc-50 hover:text-zinc-900"
                            >
                                {l.label}
                            </Link>
                        ))}
                    </div>
                )}
            </aside>
        </>
    )
}

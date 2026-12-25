"use client"
// components/shell/WorkspaceBar.tsx
// The top bar of the back office: breadcrumb (Company › Shop › page), global
// search, a shortcut to the public storefront, notifications and the user avatar.
// Sits above the sidebar + content on every shop and business page.
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useRef } from "react"
import NotificationBell from "@/components/NotificationBell"
import UserMenu from "./UserMenu"
import { IBM_Plex_Mono, Manrope } from "next/font/google"

const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope" })
const plexMono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-plex-mono" })

export type CrumbItem = { href: string; label: string; exact?: boolean }

function fallbackLabel(pathname: string): string {
    const last = pathname.split("/").filter(Boolean).pop() ?? ""
    const words = last.replace(/[-_]+/g, " ").trim()
    return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Overview"
}

function Chevron() {
    return (
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-[#B9B2A2]">
            <path d="m9 18 6-6-6-6" />
        </svg>
    )
}

export type WorkspaceBarProps = {
    companyName: string
    /** Current shop name; omitted on business pages with no current shop */
    shopName?: string | null
    userName?: string | null
    userEmail?: string | null
    /** Flattened nav links used to name the current page in the breadcrumb */
    navItems?: CrumbItem[]
    /** Public storefront URL; the button is hidden until the storefront route exists */
    storefrontHref?: string | null
    searchPlaceholder?: string
    /** Extra text links shown before the search (areas without a sidebar, like Account) */
    links?: { href: string; label: string }[]
    /** Where the avatar menu's "Back to dashboard" goes; set on areas outside the back office */
    dashboardHref?: string | null
    /** Classes of the centered container inside the bar — match the page's contentClassName */
    containerClassName?: string
}

export default function WorkspaceBar({ companyName, shopName, userName, userEmail, navItems = [], storefrontHref, searchPlaceholder = "Search orders, products, people", links = [], dashboardHref, containerClassName = "mx-auto flex min-h-16 w-full max-w-4xl items-center gap-4 px-4 py-2.5 sm:max-w-5xl md:max-w-6xl lg:max-w-7xl xl:max-w-screen-xl 2xl:max-w-screen-2xl" }: WorkspaceBarProps) {
    const pathname = usePathname()
    const searchRef = useRef<HTMLInputElement>(null)

    // "/" focuses search from anywhere (except while typing)
    useEffect(() => {
        function onKey(e: KeyboardEvent) {
            if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return
            const el = document.activeElement as HTMLElement | null
            if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return
            e.preventDefault()
            searchRef.current?.focus()
        }
        document.addEventListener("keydown", onKey)
        return () => document.removeEventListener("keydown", onKey)
    }, [])

    // Current page = the longest nav href matching the pathname
    const current = navItems
        .filter((i) => (i.exact ? pathname === i.href : pathname === i.href || pathname.startsWith(i.href + "/")))
        .sort((a, b) => b.href.length - a.href.length)[0]
    const pageLabel = current?.label ?? fallbackLabel(pathname)

    const crumbs: { label: string; href?: string; current?: boolean }[] = [
        { label: companyName },
        ...(shopName ? [{ label: shopName }] : []),
        { label: pageLabel, current: true },
    ]

    return (
        <header
            className={`${manrope.variable} ${plexMono.variable} border-b border-[#DAD4C6] bg-white [font-family:var(--font-manrope),sans-serif]`}
        >
            <div className={containerClassName}>
            {/* Breadcrumb */}
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13.5px]">
                {crumbs.map((c, i) => (
                    <span key={i} className="flex min-w-0 items-center gap-1.5">
                        {i > 0 && <Chevron />}
                        {c.current ? (
                            <span className="truncate font-semibold text-[#0A2A30]">{c.label}</span>
                        ) : (
                            <span className="truncate text-[#5B6D6B]">{c.label}</span>
                        )}
                    </span>
                ))}
            </nav>

            <div className="flex-1" />

            {/* Area links (account area has no sidebar to carry them) */}
            {links.length > 0 && (
                <nav aria-label="Account" className="hidden items-center gap-5 lg:flex">
                    {links.map((l) => (
                        <Link
                            key={l.href}
                            href={l.href}
                            className={`text-[13.5px] font-medium transition ${
                                pathname === l.href || pathname.startsWith(l.href + "/")
                                    ? "font-semibold text-[#0A2A30] underline decoration-[#E9A23B] decoration-2 underline-offset-[6px]"
                                    : "text-[#5B6D6B] hover:text-[#0A2A30]"
                            }`}
                        >
                            {l.label}
                        </Link>
                    ))}
                </nav>
            )}

            {/* Global search */}
            <label className="relative hidden w-[340px] shrink-0 sm:block">
                <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8A8F8C]"
                >
                    <circle cx="11" cy="11" r="8" />
                    <path d="m21 21-4.3-4.3" />
                </svg>
                <input
                    ref={searchRef}
                    type="search"
                    placeholder={searchPlaceholder}
                    className="h-11 w-full rounded-[10px] border border-[#D8D2C3] bg-[#FBFAF6] pl-10 pr-10 text-[13.5px] text-zinc-900 placeholder:text-[#9AA09D] focus:border-[#0E4F57] focus:outline-none focus:ring-2 focus:ring-[#0E4F57]/20"
                />
                <kbd className="pointer-events-none absolute right-3 top-1/2 flex h-5 min-w-5 -translate-y-1/2 items-center justify-center rounded border border-[#D8D2C3] bg-white px-1.5 text-[11px] font-medium text-[#8A8F8C] [font-family:var(--font-plex-mono),monospace]">
                    /
                </kbd>
            </label>

            {/* View storefront */}
            {storefrontHref && (
                <Link
                    href={storefrontHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hidden h-11 items-center gap-2 rounded-[10px] border border-[#D8D2C3] bg-white px-4 text-[13.5px] font-medium text-zinc-800 transition hover:bg-[#FBFAF6] md:inline-flex"
                >
                    View storefront
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M7 17 17 7" />
                        <path d="M8 7h9v9" />
                    </svg>
                </Link>
            )}

            {/* Notifications */}
            <NotificationBell
                dot
                className="relative flex h-11 w-11 items-center justify-center rounded-[10px] border border-[#D8D2C3] bg-white text-zinc-600 transition hover:bg-[#FBFAF6] hover:text-zinc-900"
            />

            {/* User avatar → account dropdown */}
            <UserMenu userName={userName} userEmail={userEmail} dashboardHref={dashboardHref} />
            </div>
        </header>
    )
}

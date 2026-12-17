"use client"

import Link from "next/link"
import { useSession, signOut } from "next-auth/react"
import { useState, useRef, useEffect } from "react"
import { useParams, usePathname } from "next/navigation"
import NotificationBell from "@/components/NotificationBell"
import { lastShopPath, shopPath } from "@/lib/shops/shop-paths"
import { isActiveLink } from "@/lib/shared/active-link"

type Role = "CLIENT" | "COMPANY" | "ADMIN"
type Section = { key: string; label: string }

function getDashboardHref(role?: string) {
    if (role === "ADMIN") return "/admin/dashboard"
    if (role === "COMPANY") return "/shop"
    return "/dashboard"
}

function getRoleLabel(role?: string) {
    if (role === "ADMIN") return "Admin"
    if (role === "COMPANY") return "Company"
    return "Client"
}

function getRoleBadgeClass(role?: string) {
    if (role === "ADMIN") return "bg-violet-50 text-violet-700"
    if (role === "COMPANY") return "bg-emerald-50 text-emerald-700"
    return "bg-zinc-100 text-zinc-600"
}

const menuLink =
    "block px-3.5 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
const menuHeader = "px-3.5 pb-1 pt-2.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400"

export default function Navbar({
    shopSections,
    ordersBadge = 0,
}: {
    /** The shop sections this person may open (labels already resolved by the layout) */
    shopSections?: Section[]
    ordersBadge?: number
}) {
    const { data: session, status } = useSession()
    const pathname = usePathname()
    const params = useParams<{ publicShopId?: string }>()
    const publicShopId = typeof params?.publicShopId === "string" ? params.publicShopId : null
    const [menuOpen, setMenuOpen] = useState(false)
    const [workspaceOpen, setWorkspaceOpen] = useState(false)
    const [mobileOpen, setMobileOpen] = useState(false)
    const [cartCount, setCartCount] = useState(0)
    const menuRef = useRef<HTMLDivElement>(null)
    const workspaceRef = useRef<HTMLDivElement>(null)

    // Leaving while viewing as someone ends the view first (and clears its cookie), so it cannot outlive the sign-out
    async function leave() {
        if (session?.impersonation) {
            await fetch("/api/admin/impersonation/end", { method: "POST" }).catch(() => { })
        }
        await signOut({ callbackUrl: "/" })
    }
    const [hasBusiness, setHasBusiness] = useState(false)
    // Direct link to the business area (/businesses/<publicBusinessId>); falls back to the
    // legacy /business redirect while the list is still loading or unavailable
    const [businessHref, setBusinessHref] = useState("/business")

    useEffect(() => {
        function handleClickOutside(e: MouseEvent) {
            if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
                setMenuOpen(false)
            }
            if (workspaceRef.current && !workspaceRef.current.contains(e.target as Node)) {
                setWorkspaceOpen(false)
            }
        }
        document.addEventListener("mousedown", handleClickOutside)
        return () => document.removeEventListener("mousedown", handleClickOutside)
    }, [])

    // Close the mobile panel and the dropdowns when the page changes
    useEffect(() => {
        setMobileOpen(false)
        setWorkspaceOpen(false)
        setMenuOpen(false)
    }, [pathname])

    const user = session?.user
    const role = user?.role as Role | undefined

    // The "Business" entry is only for people who hold a business-level role (owner, accountant)
    useEffect(() => {
        if (role !== "COMPANY") return
        let cancelled = false
        fetch("/api/me/businesses", { cache: "no-store" })
            .then((r) => (r.ok ? r.json() : { businesses: [] }))
            .then((d) => {
                if (cancelled) return
                const list = Array.isArray(d.businesses) ? d.businesses : []
                setHasBusiness(list.length > 0)
                const active = list.find((b: { id: string }) => b.id === d.activeId) ?? list[0]
                if (active?.publicBusinessId) setBusinessHref(`/businesses/${active.publicBusinessId}`)
            })
            .catch(() => { if (!cancelled) setHasBusiness(false) })
        return () => { cancelled = true }
    }, [role])

    // The cart badge: how many lines the buyer has waiting
    useEffect(() => {
        if (!user) {
            setCartCount(0)
            return
        }
        let cancelled = false
        fetch("/api/cart", { cache: "no-store" })
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => { if (!cancelled && d) setCartCount(typeof d.count === "number" ? d.count : 0) })
            .catch(() => { })
        return () => { cancelled = true }
    }, [user, pathname])

    const dashboardHref = getDashboardHref(role)

    const initials = user?.name
        ? user.name
            .split(" ")
            .map((n) => n[0])
            .join("")
            .slice(0, 2)
            .toUpperCase()
        : user?.email?.[0]?.toUpperCase() ?? "?"

    const sectionHref = (key: string) => (publicShopId ? shopPath(publicShopId, key) : lastShopPath(key))
    const workspaceSections = shopSections ?? []
    const inWorkspace = workspaceSections.some((s) => isActiveLink(pathname, sectionHref(s.key)))

    return (
        <header className="sticky top-0 z-50 border-b border-zinc-200 bg-white/80 backdrop-blur-md">
            <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
                {/* Logo, search, and (for company accounts) the workspace menu */}
                <div className="flex min-w-0 items-center gap-2 sm:gap-4">
                    <button
                        type="button"
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100 md:hidden"
                        aria-label="Menu"
                        aria-expanded={mobileOpen}
                        onClick={() => setMobileOpen((v) => !v)}
                    >
                        <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                            {mobileOpen ? <path d="M5 5l10 10M15 5L5 15" /> : <path d="M3 5h14M3 10h14M3 15h14" />}
                        </svg>
                    </button>
                    <Link href="/" className="flex items-center gap-2">
                        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-zinc-900 text-xs font-bold text-white">
                            B
                        </div>
                        <span className="hidden text-[15px] font-semibold tracking-tight text-zinc-900 sm:inline">
                            Bayna
                        </span>
                    </Link>
                    <Link
                        href="/search"
                        className="hidden rounded-lg px-2.5 py-1.5 text-sm font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 sm:inline-block"
                    >
                        Search
                    </Link>
                    {role === "COMPANY" && workspaceSections.length > 0 && (
                        <div className="relative hidden sm:block" ref={workspaceRef}>
                            <button
                                type="button"
                                onClick={() => setWorkspaceOpen((v) => !v)}
                                aria-haspopup="menu"
                                aria-expanded={workspaceOpen}
                                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                                    inWorkspace || workspaceOpen
                                        ? "bg-zinc-100 text-zinc-900"
                                        : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                                }`}
                            >
                                Workspace
                                <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 text-zinc-400" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M6 8l4 4 4-4" />
                                </svg>
                            </button>
                            {workspaceOpen && (
                                <div className="absolute left-0 top-full z-50 mt-2 w-56 rounded-xl border border-zinc-200 bg-white py-1.5 shadow-lg" role="menu">
                                    {workspaceSections.map((s) => {
                                        const href = sectionHref(s.key)
                                        const active = isActiveLink(pathname, href)
                                        return (
                                            <Link
                                                key={s.key}
                                                href={href}
                                                role="menuitem"
                                                onClick={() => setWorkspaceOpen(false)}
                                                className={`flex items-center justify-between gap-2 px-3.5 py-2 text-sm ${active ? "font-medium text-zinc-900" : "text-zinc-700 hover:bg-zinc-50"}`}
                                            >
                                                <span className="truncate">{s.label}</span>
                                                {s.key === "orders" && ordersBadge > 0 && (
                                                    <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-semibold text-white">
                                                        {ordersBadge > 99 ? "99+" : ordersBadge}
                                                    </span>
                                                )}
                                            </Link>
                                        )
                                    })}
                                    {hasBusiness && (
                                        <>
                                            <div className="my-1 border-t border-zinc-100" />
                                            <Link
                                                href={businessHref}
                                                role="menuitem"
                                                onClick={() => setWorkspaceOpen(false)}
                                                className={menuLink}
                                            >
                                                Business settings
                                            </Link>
                                        </>
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Mobile panel */}
                {mobileOpen && (
                    <div className="absolute inset-x-0 top-14 z-40 border-b border-zinc-200 bg-white px-4 py-3 shadow-lg md:hidden">
                        <nav className="flex flex-col gap-0.5">
                            <Link href="/search" className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50">
                                Search
                            </Link>
                            {role === "COMPANY" &&
                                workspaceSections.map((s) => (
                                    <Link
                                        key={s.key}
                                        href={sectionHref(s.key)}
                                        className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium ${isActiveLink(pathname, sectionHref(s.key)) ? "bg-zinc-100 text-zinc-900" : "text-zinc-700 hover:bg-zinc-50"}`}
                                    >
                                        {s.label}
                                        {s.key === "orders" && ordersBadge > 0 && (
                                            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-semibold text-white">
                                                {ordersBadge > 99 ? "99+" : ordersBadge}
                                            </span>
                                        )}
                                    </Link>
                                ))}
                            {user && (
                                <>
                                    <Link href="/cart" className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50">
                                        Cart{cartCount > 0 ? ` (${cartCount})` : ""}
                                    </Link>
                                    <Link href="/orders" className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50">
                                        Orders
                                    </Link>
                                    <Link href={dashboardHref} className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50">
                                        Dashboard
                                    </Link>
                                    {role === "COMPANY" && hasBusiness && (
                                        <Link href={businessHref} className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50">
                                            Business settings
                                        </Link>
                                    )}
                                </>
                            )}
                            {!user && (
                                <>
                                    <Link href="/plans" className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50">
                                        Plans
                                    </Link>
                                    <Link href="/login" className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50">
                                        Log in
                                    </Link>
                                    <Link href="/register" className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-50">
                                        Sign up
                                    </Link>
                                </>
                            )}
                        </nav>
                    </div>
                )}

                {/* Right side only */}
                <div className="flex items-center gap-2 sm:gap-3">
                    {status === "loading" ? (
                        <div className="h-8 w-8 animate-pulse rounded-full bg-zinc-200" />
                    ) : user ? (
                        <>
                            <Link
                                href="/cart"
                                className="relative hidden rounded-lg px-2.5 py-1.5 text-sm font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 sm:inline-block"
                            >
                                Cart
                                {cartCount > 0 && (
                                    <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-zinc-900 px-1 text-[10px] font-semibold text-white">
                                        {cartCount > 99 ? "99+" : cartCount}
                                    </span>
                                )}
                            </Link>
                            <Link
                                href="/orders"
                                className="hidden rounded-lg px-2.5 py-1.5 text-sm font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 sm:inline-block"
                            >
                                Orders
                            </Link>
                            <NotificationBell />
                            <div className="relative" ref={menuRef}>
                                <button
                                    onClick={() => setMenuOpen((v) => !v)}
                                    className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-900 text-xs font-medium text-white ring-2 ring-white transition hover:ring-zinc-300 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                                    aria-label="Account menu"
                                    aria-expanded={menuOpen}
                                >
                                    {initials}
                                </button>

                                {menuOpen && (
                                    <div className="absolute right-0 mt-2 w-60 rounded-xl border border-zinc-200 bg-white py-1.5 shadow-lg">
                                        <div className="border-b border-zinc-100 px-3.5 py-2.5">
                                            <p className="truncate text-sm font-medium text-zinc-900">
                                                {user.name || "User"}
                                            </p>
                                            <p className="truncate text-xs text-zinc-500">
                                                {user.email}
                                            </p>
                                            <span
                                                className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${getRoleBadgeClass(role)}`}
                                            >
                                                {getRoleLabel(role)}
                                            </span>
                                        </div>

                                        <p className={menuHeader}>Account</p>
                                        <Link href={dashboardHref} onClick={() => setMenuOpen(false)} className={menuLink}>
                                            Dashboard
                                        </Link>
                                        <Link href="/profile" onClick={() => setMenuOpen(false)} className={menuLink}>
                                            Profile
                                        </Link>
                                        <Link href="/orders" onClick={() => setMenuOpen(false)} className={menuLink}>
                                            My orders
                                        </Link>

                                        {role === "CLIENT" && (
                                            <>
                                                <p className={menuHeader}>Selling</p>
                                                <Link href="/become-shop" onClick={() => setMenuOpen(false)} className={menuLink}>
                                                    Open a shop
                                                </Link>
                                            </>
                                        )}

                                        {role === "COMPANY" && (
                                            <>
                                                <p className={menuHeader}>Selling</p>
                                                <Link href={lastShopPath("products")} onClick={() => setMenuOpen(false)} className={menuLink}>
                                                    My products
                                                </Link>
                                                <Link href="/shop" onClick={() => setMenuOpen(false)} className={menuLink}>
                                                    My shops
                                                </Link>
                                                {hasBusiness && (
                                                    <Link href={businessHref} onClick={() => setMenuOpen(false)} className={menuLink}>
                                                        Business settings
                                                    </Link>
                                                )}
                                            </>
                                        )}

                                        {role === "ADMIN" && (
                                            <>
                                                <p className={menuHeader}>Admin</p>
                                                <Link href="/admin/dashboard" onClick={() => setMenuOpen(false)} className={menuLink}>
                                                    Admin dashboard
                                                </Link>
                                                <Link href="/admin/shops" onClick={() => setMenuOpen(false)} className={menuLink}>
                                                    Shops
                                                </Link>
                                                <Link href="/admin/users" onClick={() => setMenuOpen(false)} className={menuLink}>
                                                    Users
                                                </Link>
                                            </>
                                        )}

                                        <div className="my-1 border-t border-zinc-100" />

                                        <button
                                            onClick={() => {
                                                setMenuOpen(false)
                                                void leave()
                                            }}
                                            className="block w-full px-3.5 py-2 text-left text-sm text-red-600 hover:bg-red-50"
                                        >
                                            Log out
                                        </button>
                                    </div>
                                )}
                            </div>
                        </>
                    ) : (
                        <div className="flex items-center gap-2">
                            <Link
                                href="/plans"
                                className="hidden rounded-lg px-3 py-1.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-100 hover:text-zinc-900 sm:inline-block"
                            >
                                Plans
                            </Link>
                            <Link
                                href="/login"
                                className="rounded-lg px-3 py-1.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-100 hover:text-zinc-900"
                            >
                                Log in
                            </Link>
                            <Link
                                href="/register"
                                className="rounded-lg bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-zinc-800"
                            >
                                Sign up
                            </Link>
                        </div>
                    )}
                </div>
            </div>
        </header>
    )
}

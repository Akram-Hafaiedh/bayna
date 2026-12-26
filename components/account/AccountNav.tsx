"use client"
// components/account/AccountNav.tsx
// The side menu of every account page: a column beside the page on a computer, a scrolling row above it on a phone.
import Link from "next/link"
import { usePathname } from "next/navigation"
import { signOut } from "next-auth/react"
import { useState } from "react"
import { useAccountLocale } from "@/lib/i18n/use-account-locale"

const NAV = [
    {
        href: "/profile",
        key: "nav.profile",
        icon: (
            <>
                <circle cx="12" cy="8" r="4" />
                <path d="M4 21a8 8 0 0 1 16 0" />
            </>
        ),
    },
    {
        href: "/orders",
        key: "orders.title",
        icon: <path d="M6 7h12l1 14H5zM9 7V5a3 3 0 0 1 6 0v2M9 12h6" />,
    },
    {
        href: "/profile/security",
        key: "nav.security",
        icon: <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" />,
    },
    {
        href: "/profile/notifications",
        key: "nav.notifications",
        icon: (
            <>
                <path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8" />
                <path d="M10 20a2 2 0 0 0 4 0" />
            </>
        ),
    },
    {
        href: "/profile/businesses",
        key: "nav.businesses",
        icon: <path d="M3 21h18M5 21V7l7-4 7 4v14M9 9h.01M9 13h.01M15 9h.01M15 13h.01" />,
    },
    {
        href: "/profile/subscription",
        key: "nav.subscription",
        icon: (
            <>
                <rect x="2" y="5" width="20" height="14" rx="2" />
                <path d="M2 10h20" />
            </>
        ),
    },
]

function NavIcon({ children }: { children: React.ReactNode }) {
    return (
        <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="shrink-0"
        >
            {children}
        </svg>
    )
}

/** `home` is the person's dashboard; without one the menu offers to open a shop instead */
export default function AccountNav({ home }: { home: string | null }) {
    const pathname = usePathname()
    const { t } = useAccountLocale()
    const [busy, setBusy] = useState(false)
    const isActive = (href: string) => (href === "/profile" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`))
    const last = home
        ? { href: home, key: "topbar.dashboard", icon: <path d="M4 4h7v7H4zM13 4h7v4h-7zM13 11h7v9h-7zM4 14h7v6H4z" /> }
        : { href: "/become-shop", key: "nav.becomeShop", icon: <path d="M4 9h16l-1.5-5h-13zM5 9v11h14V9M10 20v-6h4v6" /> }

    async function logout() {
        setBusy(true)
        await signOut({ callbackUrl: "/" })
    }

    return (
        <nav aria-label={t("topbar.account")} className="min-w-0 lg:w-[220px] lg:shrink-0">
            <ul className="-mx-[18px] flex gap-1 overflow-x-auto [scrollbar-width:none] px-[18px] pb-1 md:mx-0 md:px-0 lg:sticky lg:top-[102px] lg:flex-col lg:overflow-visible">
                {[...NAV, last].map((item) => {
                    const active = isActive(item.href)
                    return (
                        <li key={item.href} className={item === last ? "lg:mt-3 lg:border-t lg:border-line lg:pt-3" : ""}>
                            <Link
                                href={item.href}
                                aria-current={active ? "page" : undefined}
                                className={`flex h-[46px] items-center gap-3 whitespace-nowrap rounded-full px-4 text-[15px] font-bold transition ${active ? "bg-ink text-white" : "text-muted hover:bg-[#E8E4D8] hover:text-ink"}`}
                            >
                                <NavIcon>{item.icon}</NavIcon>
                                {t(item.key)}
                            </Link>
                        </li>
                    )
                })}
                <li>
                    <button
                        type="button"
                        onClick={() => void logout()}
                        disabled={busy}
                        className="flex h-[46px] w-full items-center gap-3 whitespace-nowrap rounded-full px-4 text-[15px] font-bold text-danger hover:bg-[#FCE8E6] disabled:opacity-50"
                    >
                        <NavIcon>
                            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
                        </NavIcon>
                        {busy ? t("nav.signingOut") : t("nav.signOut")}
                    </button>
                </li>
            </ul>
        </nav>
    )
}

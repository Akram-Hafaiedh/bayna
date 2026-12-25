"use client"
// components/account/AccountPageShell.tsx
// The account-area page frame from the design: a 280px left nav (Profile, Security,
// Notifications, My businesses + Sign out) beside the page content and a sticky
// info-card column. Under 900px the nav collapses to a horizontal scroll row.
// Pages render <main> and <aside> as children.
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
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

export default function AccountPageShell({ children }: { children: React.ReactNode }) {
    const pathname = usePathname()
    const router = useRouter()
    const { t } = useAccountLocale()
    const [busy, setBusy] = useState(false)

    async function logout() {
        setBusy(true)
        await signOut({ callbackUrl: "/" })
        router.refresh()
    }

    const isActive = (href: string) => (href === "/profile" ? pathname === "/profile" : pathname.startsWith(href))

    return (
        <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col min-[901px]:flex-row">
            {/* Left nav — vertical pills on desktop, horizontal scroll row on mobile */}
            <nav
                aria-label="Account sections"
                className="shrink-0 px-4 pb-2 pt-5 min-[901px]:w-[280px] min-[901px]:px-6 min-[901px]:pb-0 min-[901px]:pt-8"
            >
                <div className="flex gap-1 overflow-x-auto min-[901px]:flex-col min-[901px]:overflow-visible">
                    {NAV.map((item) => {
                        const active = isActive(item.href)
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                aria-current={active ? "page" : undefined}
                                className={`flex h-[46px] shrink-0 items-center gap-3 whitespace-nowrap rounded-full px-4 text-[15px] font-bold transition ${
                                    active ? "bg-[#0A2A30] text-white" : "text-[#5B6D6B] hover:bg-[#F1EEE5] hover:text-[#0A2A30]"
                                }`}
                            >
                                <NavIcon>{item.icon}</NavIcon>
                                {t(item.key)}
                            </Link>
                        )
                    })}
                </div>
                <button
                    type="button"
                    onClick={() => void logout()}
                    disabled={busy}
                    className="ml-4 mt-7 hidden items-center gap-2.5 text-[14.5px] font-bold text-[#A3231B] hover:underline min-[901px]:inline-flex"
                >
                    <NavIcon>
                        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
                    </NavIcon>
                    {busy ? t("nav.signingOut") : t("nav.signOut")}
                </button>
            </nav>

            {/* Content + aside */}
            <div className="flex min-w-0 flex-1 flex-wrap items-start gap-x-10 gap-y-2 px-4 pb-10 sm:px-6 min-[901px]:px-8 min-[901px]:py-0">
                {children}
            </div>
        </div>
    )
}

// components/storefront/StoreFrame.tsx
// The header and footer of the public shop pages: languages, search across all shops, the buyer's request.
import Link from "next/link"
import { STORE_WIDTH } from "./width"
import type { AuthLocale } from "@/lib/i18n/auth"
import { storefrontT } from "@/lib/i18n/storefront"
import Logo from "@/components/Logo"
import NotificationBell from "@/components/NotificationBell"
import LangSwitch from "@/components/auth/LangSwitch"
import { AuthLocaleProvider } from "@/components/auth/AuthLocaleProvider"
import { bricolage, manrope, plexArabic, plexMono } from "@/lib/account-fonts"
import { UnitsProvider } from "@/components/units/UnitsProvider"
import { getUnits } from "@/lib/catalogue/unit-store"
import { AccountLink, RequestButton, StoreRequestProvider } from "./StoreRequest"


/** Goes around the whole page, loading state included */
export const STORE_SURFACE = `${manrope.variable} ${plexMono.variable} ${bricolage.variable} ${plexArabic.variable} font-account min-h-screen bg-[#F4F1EA] text-ink`

/** Language, the buyer's request, header and footer: the same around every storefront page. */
export async function StoreShell({ lang, signedIn, role, children }: { lang: AuthLocale; signedIn: boolean; role?: string; children: React.ReactNode }) {
    return (
        <AuthLocaleProvider locale={lang}>
            <UnitsProvider units={await getUnits()}>
            <StoreRequestProvider lang={lang} signedIn={signedIn}>
                <div lang={lang} dir={lang === "ar" ? "rtl" : "ltr"} className={`group/shell flex min-h-screen flex-col ${lang === "ar" ? "font-account-arabic" : ""}`}>
                    <StoreHeader lang={lang} role={role} signedIn={signedIn} />
                    {children}
                    <StoreFooter lang={lang} />
                </div>
            </StoreRequestProvider>
            </UnitsProvider>
        </AuthLocaleProvider>
    )
}

function StoreHeader({ lang, role, signedIn }: { lang: AuthLocale; role?: string; signedIn: boolean }) {
    const t = (key: string) => storefrontT(lang, key)
    const work =
        role === "ADMIN" ? { href: "/admin/dashboard", label: t("header.admin") }
        : role === "COMPANY" ? { href: "/shop", label: t("header.myShop") }
        : { href: "/plans", label: t("header.sell") }
    return (
        <>
            <div className="bg-ink text-[13px] text-[#E4EFEE]">
                <div className={`${STORE_WIDTH} flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 py-2`}>
                    <span className="hidden text-[#9DB8B7] md:inline">{t("header.prices")}</span>
                    <span className="flex flex-1 flex-wrap items-center justify-between gap-x-5 gap-y-1.5 md:flex-none">
                        <Link href={work.href} className="font-semibold hover:text-white hover:underline">{work.label}</Link>
                        <AccountLink />
                        <LangSwitch />
                    </span>
                </div>
            </div>
            {/* Stays in view while the page scrolls; on a phone only the logo row does, to leave room for the page */}
            <header className="sticky top-0 z-40 border-b border-line bg-card">
                <div className={`${STORE_WIDTH} flex items-center justify-between gap-x-3 py-2.5 md:gap-x-7 md:py-3.5`}>
                    <Link href="/" aria-label={t("header.home")}><Logo wordmarkClassName="text-2xl font-bold" /></Link>
                    <HeaderSearch lang={lang} className="me-auto hidden max-w-[560px] flex-1 md:flex" />
                    <div className="ms-auto flex items-center gap-2.5 md:ms-0">
                        <RequestButton />
                        {signedIn && <NotificationBell dot className="relative flex h-[50px] w-[50px] items-center justify-center rounded-full border-[1.5px] border-line bg-white text-ink hover:border-ink" />}
                    </div>
                </div>
            </header>
            <div className="border-b border-line bg-card px-[18px] py-3 group-has-[[data-own-search]]/shell:hidden md:hidden">
                <HeaderSearch lang={lang} className="flex" />
            </div>
        </>
    )
}

/** Hidden on the pages that have their own, larger search */
function HeaderSearch({ lang, className }: { lang: AuthLocale; className: string }) {
    return (
        <form action="/search" role="search" className={`h-12 min-w-0 items-center gap-2.5 rounded-full border-[1.5px] border-line bg-white px-[18px] focus-within:border-teal group-has-[[data-own-search]]/shell:hidden ${className}`}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-4-4" />
            </svg>
            <input type="search" name="q" placeholder={storefrontT(lang, "header.search")} aria-label={storefrontT(lang, "header.searchLabel")} className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted" />
        </form>
    )
}

const FOOTER_LINKS = [
    { href: "/search", key: "footer.products" },
    { href: "/plans", key: "footer.plans" },
    { href: "/contact", key: "footer.contact" },
    { href: "/terms", key: "footer.terms" },
    { href: "/privacy", key: "footer.privacy" },
]

function StoreFooter({ lang }: { lang: AuthLocale }) {
    return (
        <footer className="bg-ink text-[#9DB8B7]">
            <div className={`${STORE_WIDTH} flex flex-wrap items-start justify-between gap-x-12 gap-y-7 pb-24 pt-10 lg:pb-10`}>
                <div>
                    <p className="flex items-center gap-4">
                        <Logo tone="dark" wordmarkClassName="text-xl font-bold" />
                        <span lang="ar" dir="rtl" className="font-account-arabic text-lg text-mint">بين</span>
                    </p>
                    <p className="mt-3 max-w-[46ch] text-sm">{storefrontT(lang, "footer.tagline")}</p>
                    <p className="mt-3 text-[13px]" dir="ltr">© {new Date().getFullYear()} Bayna</p>
                </div>
                <nav aria-label={storefrontT(lang, "footer.nav")} className="flex flex-wrap gap-x-7 gap-y-2.5 text-[14.5px] font-semibold text-[#E4EFEE]">
                    {FOOTER_LINKS.map((l) => (
                        <Link key={l.href} href={l.href} className="hover:text-white hover:underline">{storefrontT(lang, l.key)}</Link>
                    ))}
                </nav>
            </div>
        </footer>
    )
}

// components/storefront/StoreFrame.tsx
// The header and footer of the public shop pages: languages, search across all shops, the buyer's request.
import Link from "next/link"
import type { AuthLocale } from "@/lib/i18n/auth"
import { storefrontT } from "@/lib/i18n/storefront"
import Logo from "@/components/Logo"
import LangSwitch from "@/components/auth/LangSwitch"
import { RequestButton } from "./StoreRequest"

export const STORE_WIDTH = "mx-auto w-full max-w-[1320px] px-[18px] md:px-10"

export function StoreHeader({ lang, signedIn, signInHref }: { lang: AuthLocale; signedIn: boolean; signInHref: string }) {
    const t = (key: string) => storefrontT(lang, key)
    return (
        <>
            <div className="bg-ink text-[13px] text-[#E4EFEE]">
                <div className={`${STORE_WIDTH} flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 py-2`}>
                    <span className="text-[#9DB8B7]">{t("header.prices")}</span>
                    <span className="flex items-center gap-4">
                        <Link href={signedIn ? "/profile" : signInHref} className="font-semibold hover:text-white hover:underline">
                            {t(signedIn ? "header.account" : "header.signIn")}
                        </Link>
                        <LangSwitch />
                    </span>
                </div>
            </div>
            <header className="border-b border-line bg-card">
                <div className={`${STORE_WIDTH} flex flex-wrap items-center justify-between gap-x-7 gap-y-3.5 py-3.5`}>
                    <Link href="/" aria-label={t("header.home")}><Logo wordmarkClassName="text-2xl font-bold" /></Link>
                    <form action="/search" role="search" className="order-last flex h-12 w-full items-center gap-2.5 rounded-full border-[1.5px] border-line bg-white px-[18px] focus-within:border-teal md:order-none md:me-auto md:max-w-[560px] md:flex-1">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                            <circle cx="11" cy="11" r="7" />
                            <path d="m20 20-4-4" />
                        </svg>
                        <input type="search" name="q" placeholder={t("header.search")} aria-label={t("header.searchLabel")} className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted" />
                    </form>
                    <RequestButton />
                </div>
            </header>
        </>
    )
}

export function StoreFooter({ lang }: { lang: AuthLocale }) {
    return (
        <footer className="bg-ink text-[#9DB8B7]">
            <div className={`${STORE_WIDTH} flex flex-wrap items-center justify-between gap-x-12 gap-y-6 pb-24 pt-9 lg:pb-9`}>
                <Logo tone="dark" wordmarkClassName="text-xl font-bold" />
                <span className="max-w-[46ch] text-sm">{storefrontT(lang, "footer.tagline")}</span>
                <span lang="ar" dir="rtl" className="font-account-arabic text-lg text-mint">بين</span>
            </div>
        </footer>
    )
}

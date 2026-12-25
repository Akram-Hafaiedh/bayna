// components/auth/AuthShell.tsx
// The split-screen chrome of every signed-out page (sign in, register, invite,
// onboarding): dark brand panel on the left, form column on the right — the
// same structure as the Auth-*.dc.html designs. Strings come from lib/i18n/auth.
import Link from "next/link"
import Logo from "@/components/Logo"
import LangSwitch from "@/components/auth/LangSwitch"
import { AuthLocaleProvider } from "@/components/auth/AuthLocaleProvider"
import { manrope, plexMono, bricolage, plexArabic } from "@/lib/account-fonts"
import { getAuthLocale } from "@/lib/i18n/server-locale"
import { authT } from "@/lib/i18n/auth"

function CheckIcon() {
    return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="mt-0.5 flex-none text-[#E9A23B]">
            <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.6" />
            <path d="M8 12.5l2.5 2.5L16 9.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    )
}

async function Year() {
    "use cache"
    return <>{new Date().getFullYear()}</>
}

export default async function AuthShell({ children }: { children: React.ReactNode }) {
    const lang = await getAuthLocale()
    const t = (key: string) => authT(lang, key)
    const STATS = [
        { title: t("brand.stat1t"), body: t("brand.stat1b") },
        { title: t("brand.stat2t"), body: t("brand.stat2b") },
        { title: t("brand.stat3t"), body: t("brand.stat3b") },
    ]

    return (
        <AuthLocaleProvider locale={lang}>
        <div
            className={`${manrope.variable} ${plexMono.variable} ${bricolage.variable} ${plexArabic.variable} font-account flex min-h-screen flex-col bg-[#F4F1EA] text-[#0A2A30] lg:flex-row`}
        >
            {/* Brand panel */}
            <aside className="relative overflow-hidden bg-[#0A2A30] px-6 pb-7 pt-6 text-white lg:flex lg:w-[46%] lg:max-w-[46%] lg:flex-none lg:flex-col lg:px-14 lg:py-11">
                <Link href="/" aria-label="Bayna home" className="relative inline-block">
                    <Logo variant="lockup" tone="dark" wordmarkClassName="text-xl" />
                </Link>
                <div className="relative hidden flex-1 flex-col items-center justify-center lg:flex">
                    <div className="w-full max-w-[480px] pb-9">
                        <div className="font-account-mono mb-[18px] text-xs uppercase tracking-[0.12em] text-[#7CC6CC]">
                            Bayna · بين
                        </div>
                        <h2 className="font-account-title m-0 text-[clamp(34px,3.4vw,50px)] font-extrabold leading-[1.04] tracking-[-0.03em]">
                            {t("brand.headline")}
                        </h2>
                        <div className="mt-[34px] flex flex-col gap-3.5">
                            {STATS.map((s) => (
                                <div key={s.title} className="flex items-start gap-3.5 text-[15.5px] leading-[1.5] text-[#CFE4E3]">
                                    <CheckIcon />
                                    <span>
                                        <b className="text-white">{s.title}</b> {s.body}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </aside>

            {/* Form column */}
            <main className="flex min-w-0 flex-1 flex-col px-6 py-6 lg:px-14 lg:py-7">
                <div className="flex items-center justify-end gap-3.5">
                    <LangSwitch />
                </div>
                <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center">{children}</div>
                <div className="flex flex-wrap gap-x-[22px] gap-y-2 text-[13px] text-[#5B6D6B]">
                    <Link href="/terms">{t("shell.terms")}</Link>
                    <Link href="/privacy">{t("shell.privacy")}</Link>
                    <Link href="/contact">{t("shell.help")}</Link>
                    <span className="flex-1" />
                    <span>
                        © <Year /> Bayna
                    </span>
                </div>
            </main>
        </div>
        </AuthLocaleProvider>
    )
}

"use client"
// components/LogoLoader.tsx
// The Bayna mark, breathing, over a thin moving line. For a whole page that is on its way: the first load of a section,
// and the moments between two sites or two steps of signing in (pass `message` to say what is happening).
// It waits a moment before it shows, so a fast page never flashes it.
import { useLayoutEffect } from "react"
import Logo from "@/components/Logo"
import { publicT } from "@/lib/i18n/public-pages"
import { useCookieLocale } from "@/lib/i18n/use-cookie-locale"

/** While one loader takes over from another (signing in, then the next page), the second must not fade in again. */
function keepShowing() {
    const root = document.documentElement
    root.dataset.loader = "shown"
    return () => void setTimeout(() => delete root.dataset.loader, 2000)
}

export default function LogoLoader({ message, cover = false }: { message?: "signingIn"; cover?: boolean }) {
    const lang = useCookieLocale()
    useLayoutEffect(() => (cover ? keepShowing() : undefined), [cover])
    return (
        <div
            role="status"
            lang={lang}
            dir={lang === "ar" ? "rtl" : "ltr"}
            className={`flex flex-col items-center justify-center gap-6 bg-[#F4F1EA] px-6 ${cover ? "fixed inset-0 z-[100]" : "min-h-screen"}`}
        >
            <div data-first={cover || undefined} className="logo-loader flex flex-col items-center gap-6">
                <Logo variant="mark" className="logo-loader-mark h-16 w-16" />
                <span aria-hidden="true" className="block h-[3px] w-28 overflow-hidden rounded-full bg-[#DAD4C6]">
                    <span className="logo-loader-line block h-full w-2/5 rounded-full bg-[#E9A23B]" />
                </span>
                <span className={`text-[15px] font-semibold text-[#5B6D6B] ${lang === "ar" ? "font-account-arabic" : ""} ${message ? "" : "opacity-0"}`}>
                    {publicT(lang, `loader.${message ?? "loading"}`)}
                </span>
            </div>
        </div>
    )
}

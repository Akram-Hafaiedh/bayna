// app/not-found.tsx
// Shown for any address that does not exist.
import { Suspense } from "react"
import Link from "next/link"
import Logo from "@/components/Logo"
import { STORE_SURFACE } from "@/components/storefront/StoreFrame"
import { publicT } from "@/lib/i18n/public-pages"
import { getAuthLocale } from "@/lib/i18n/server-locale"

export default function NotFound() {
    return (
        <div className={`${STORE_SURFACE} flex flex-col items-center justify-center px-[18px] py-16 text-center`}>
            <Link href="/" aria-label="Bayna"><Logo wordmarkClassName="text-2xl font-bold" /></Link>
            <Suspense fallback={<div className="h-[260px]" />}>
                <Message />
            </Suspense>
        </div>
    )
}

async function Message() {
    const lang = await getAuthLocale()
    return (
        <div lang={lang} dir={lang === "ar" ? "rtl" : "ltr"} className={`flex flex-col items-center ${lang === "ar" ? "font-account-arabic" : ""}`}>
            <h1 className="font-account-title mt-10 text-[clamp(30px,4vw,46px)] font-bold leading-tight tracking-[-0.025em]">{publicT(lang, "missing.title")}</h1>
            <p className="mt-3 max-w-[44ch] text-base text-muted">{publicT(lang, "missing.text")}</p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
                <Link href="/search" className="inline-flex h-[50px] items-center rounded-full bg-ink px-6 text-[15px] font-bold text-white hover:bg-teal">{publicT(lang, "missing.compare")}</Link>
                <Link href="/" className="inline-flex h-[50px] items-center rounded-full border-[1.5px] border-ink px-6 text-[15px] font-bold hover:bg-white">{publicT(lang, "missing.home")}</Link>
            </div>
        </div>
    )
}

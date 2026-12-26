"use client"
// app/error.tsx
// Shown when a page throws while rendering. `reset` tries to render the same page again.
import { useEffect } from "react"
import Link from "next/link"
import { publicT } from "@/lib/i18n/public-pages"
import { useCookieLocale } from "@/lib/i18n/use-cookie-locale"

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
    const lang = useCookieLocale()
    useEffect(() => {
        console.error(error)
    }, [error])

    return (
        <div lang={lang} dir={lang === "ar" ? "rtl" : "ltr"} className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-4 text-center text-ink">
            <h1 className="text-2xl font-bold">{publicT(lang, "crash.title")}</h1>
            <p className="mt-2 text-[15px] text-muted">{publicT(lang, "crash.text")}</p>
            {error.digest && <p className="mt-2 text-xs text-muted">{publicT(lang, "crash.reference", { code: error.digest })}</p>}
            <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button type="button" onClick={reset} className="h-11 rounded-full bg-ink px-6 text-sm font-bold text-white hover:bg-teal">
                    {publicT(lang, "crash.retry")}
                </button>
                <Link href="/" className="inline-flex h-11 items-center rounded-full border-[1.5px] border-ink px-6 text-sm font-bold hover:bg-white">
                    {publicT(lang, "missing.home")}
                </Link>
            </div>
        </div>
    )
}

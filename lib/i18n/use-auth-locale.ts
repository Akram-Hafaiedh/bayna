// lib/i18n/use-auth-locale.ts
// Locale for the signed-out pages. The value comes from AuthLocaleProvider
// (server-read cookie), so the first client render already matches the server.
"use client"

import { useCallback } from "react"
import { useAuthLocaleContext } from "@/components/auth/AuthLocaleProvider"
import { authT, type AuthLocale } from "@/lib/i18n/auth"

export function useAuthLocale(): { lang: AuthLocale; t: (key: string, vars?: Record<string, string>) => string } {
    const lang = useAuthLocaleContext()
    const t = useCallback(
        (key: string, vars?: Record<string, string>) => authT(lang, key, vars),
        [lang]
    )
    return { lang, t }
}

// lib/i18n/use-account-locale.ts
// Locale for signed-in pages. The value comes from AccountLocaleProvider
// (server-read cookie), so the first client render already matches the server.
"use client"

import { useCallback } from "react"
import { useAccountLocaleContext } from "@/components/account/AccountLocaleProvider"
import { accountT, type AccountLocale } from "@/lib/i18n/account"

export function useAccountLocale(): { lang: AccountLocale; t: (key: string, vars?: Record<string, string>) => string } {
    const lang = useAccountLocaleContext()
    const t = useCallback(
        (key: string, vars?: Record<string, string>) => accountT(lang, key, vars),
        [lang]
    )
    return { lang, t }
}

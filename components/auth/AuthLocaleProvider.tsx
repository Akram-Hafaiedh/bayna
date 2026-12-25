// components/auth/AuthLocaleProvider.tsx
// Supplies the locale (read server-side from the bayna_locale cookie) to every
// client component under AuthShell, so pages render the right language on the
// very first pass — no English flash, no hydration mismatch.
"use client"

import { createContext, useContext, useEffect, type ReactNode } from "react"
import type { AuthLocale } from "@/lib/i18n/auth"

const AuthLocaleContext = createContext<AuthLocale>("en")

export function AuthLocaleProvider({ locale, children }: { locale: AuthLocale; children: ReactNode }) {
    useEffect(() => {
        document.documentElement.lang = locale
        document.documentElement.dir = locale === "ar" ? "rtl" : "ltr"
    }, [locale])
    return <AuthLocaleContext.Provider value={locale}>{children}</AuthLocaleContext.Provider>
}

export function useAuthLocaleContext(): AuthLocale {
    return useContext(AuthLocaleContext)
}

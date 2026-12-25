// components/account/AccountLocaleProvider.tsx
// Supplies the locale (read server-side from the bayna_locale cookie — the same
// cookie the auth pages use) to every client component under the account layout,
// so signed-in pages render the right language on the first pass.
"use client"

import { createContext, useContext, useEffect, type ReactNode } from "react"
import type { AccountLocale } from "@/lib/i18n/account"

const AccountLocaleContext = createContext<AccountLocale>("en")

export function AccountLocaleProvider({ locale, children }: { locale: AccountLocale; children: ReactNode }) {
    useEffect(() => {
        document.documentElement.lang = locale
        document.documentElement.dir = locale === "ar" ? "rtl" : "ltr"
    }, [locale])
    return <AccountLocaleContext.Provider value={locale}>{children}</AccountLocaleContext.Provider>
}

export function useAccountLocaleContext(): AccountLocale {
    return useContext(AccountLocaleContext)
}

// lib/i18n/server-locale.ts
// Locale for server components on signed-out pages: reads the cookie LangSwitch
// sets. Defaults to English.
import { cookies } from "next/headers"
import { isAuthLocale, type AuthLocale } from "@/lib/i18n/auth"

export async function getAuthLocale(): Promise<AuthLocale> {
    const store = await cookies()
    const v = store.get("bayna_locale")?.value
    return isAuthLocale(v) ? v : "en"
}

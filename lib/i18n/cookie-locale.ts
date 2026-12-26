// lib/i18n/cookie-locale.ts
// The visitor's language, read from a request's Cookie header (API routes). Pages use server-locale.ts.
import type { AccountLocale } from "@/lib/i18n/account"

export function localeFromCookieHeader(header: string | null | undefined): AccountLocale {
    return (header?.match(/(?:^|;\s*)bayna_locale=(en|fr|ar)(?:;|$)/)?.[1] as AccountLocale | undefined) ?? "en"
}

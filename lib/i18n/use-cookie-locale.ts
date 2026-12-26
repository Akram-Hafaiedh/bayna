// lib/i18n/use-cookie-locale.ts
// The language for the few components that show outside every layout (the loader, the error page), so no provider can
// tell them. On the server, and until the page is live, it is English.
"use client"

import { useSyncExternalStore } from "react"
import { localeFromCookieHeader } from "@/lib/i18n/cookie-locale"

const never = () => () => {}

export const useCookieLocale = () => useSyncExternalStore(never, () => localeFromCookieHeader(document.cookie), () => "en" as const)

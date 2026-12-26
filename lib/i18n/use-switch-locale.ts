// lib/i18n/use-switch-locale.ts
// Changes the language without reloading the page: the choice is saved in the cookie the server reads, then only the
// text is fetched again. What the person typed, the open menus and the scroll position stay.
"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import type { AuthLocale } from "@/lib/i18n/auth"

/** Fired on window after the cookie changed, for components that fetch their own text (the notification bell). */
export const LOCALE_EVENT = "bayna:locale"

// Outside the hook so the hooks lint stays happy about document.cookie
function saveLocale(code: AuthLocale) {
    try {
        localStorage.setItem("bayna-locale", code)
    } catch {}
    document.cookie = `bayna_locale=${code}; path=/; max-age=31536000; samesite=lax`
    window.dispatchEvent(new Event(LOCALE_EVENT))
}

export function useSwitchLocale(active: AuthLocale) {
    const router = useRouter()
    const [pending, startTransition] = useTransition()
    const [chosen, setChosen] = useState<AuthLocale>(active)

    function pick(code: AuthLocale) {
        if (code === (pending ? chosen : active)) return
        setChosen(code)
        saveLocale(code)
        startTransition(() => router.refresh())
    }

    /** `shown` moves to the new language at once, before the new text arrives */
    return { shown: pending ? chosen : active, pending, pick }
}

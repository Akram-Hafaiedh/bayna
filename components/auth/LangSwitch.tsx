// components/auth/LangSwitch.tsx
// The EN / FR / العربية pill group on auth pages. The active language comes from
// AuthLocaleProvider (server-read cookie); picking one changes the text in place, without a reload.
"use client"

import type { AuthLocale } from "@/lib/i18n/auth"
import { useAuthLocaleContext } from "@/components/auth/AuthLocaleProvider"
import { useSwitchLocale } from "@/lib/i18n/use-switch-locale"

const LANGS: { code: AuthLocale; label: string; ar?: boolean }[] = [
    { code: "en", label: "EN" },
    { code: "fr", label: "FR" },
    { code: "ar", label: "العربية", ar: true },
]

export default function LangSwitch() {
    const { shown: active, pending, pick } = useSwitchLocale(useAuthLocaleContext())

    return (
        <div
            className="inline-flex rounded-full border-[1.5px] border-[#DAD4C6] bg-[#FBFAF6] p-[3px]"
            role="group"
            aria-label="Language"
            aria-busy={pending}
        >
            {LANGS.map((l) => (
                <button
                    key={l.code}
                    type="button"
                    onClick={() => pick(l.code)}
                    aria-pressed={active === l.code}
                    className={`rounded-full px-3.5 py-1.5 text-[13.5px] font-bold transition ${
                        l.ar ? "font-account-arabic " : ""
                    }${active === l.code ? "bg-[#0A2A30] text-white" : "text-[#5B6D6B] hover:text-[#0A2A30]"}`}
                >
                    {l.label}
                </button>
            ))}
        </div>
    )
}

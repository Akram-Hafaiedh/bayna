// components/auth/ui.tsx
// Small building blocks shared by the auth/onboarding pages, matching the
// Auth-*.dc.html designs (.step, .or, .lbl, .inp, .chk, .hint).
"use client"

import Link from "next/link"
import { useToast } from "@/components/ui/Toast"
import { accountInputClass } from "@/components/account/fields"
import { useAuthLocale } from "@/lib/i18n/use-auth-locale"

export { accountInputClass }

export function AuthTitle({ title, subtitle }: { title: string; subtitle: React.ReactNode }) {
    return (
        <div className="mb-7">
            <h1 className="font-account-title m-0 text-[40px] font-extrabold leading-[1.05] tracking-[-0.03em]">{title}</h1>
            <p className="mt-3 text-base leading-[1.55] text-[#5B6D6B]">{subtitle}</p>
        </div>
    )
}

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
    return (
        <Link
            href={href}
            className="mb-[26px] inline-flex items-center gap-2 text-sm font-bold text-[#5B6D6B] hover:text-[#0A2A30]"
        >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M15 5l-7 7 7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {children}
        </Link>
    )
}

/** The .step progress bar: `total` segments, first `done` filled teal. */
export function StepDots({ done, total, label }: { done: number; total: number; label: string }) {
    return (
        <div className="mb-[22px] flex gap-2" role="img" aria-label={label}>
            {Array.from({ length: total }, (_, i) => (
                <i key={i} className={`h-1.5 flex-1 rounded-full ${i < done ? "bg-[#0E4F57]" : "bg-[#E3DED0]"}`} />
            ))}
        </div>
    )
}

export function FieldLabel({ htmlFor, children }: { htmlFor?: string; children: React.ReactNode }) {
    return <label htmlFor={htmlFor} className="mb-[7px] block text-sm font-bold">{children}</label>
}

export function Hint({ children, className = "" }: { children: React.ReactNode; className?: string }) {
    return <p className={`mt-[7px] text-[13px] leading-[1.5] text-[#5B6D6B] ${className}`}>{children}</p>
}

export function OrDivider() {
    const { t } = useAuthLocale()
    return (
        <div className="my-[22px] flex items-center gap-3.5 text-[13px] text-[#5B6D6B]">
            <span className="h-px flex-1 bg-[#DAD4C6]" />
            {t("common.or")}
            <span className="h-px flex-1 bg-[#DAD4C6]" />
        </div>
    )
}

function GoogleGlyph() {
    return (
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M23.5 12.3c0-.9-.1-1.5-.3-2.2H12v4.1h6.5c-.1 1.1-.8 2.7-2.4 3.8l-.02.15 3.5 2.7.24.02c2.2-2 3.5-5 3.5-8.6z" />
            <path fill="#34A853" d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.8-2.9c-1 .7-2.4 1.2-4.1 1.2-3.1 0-5.8-2.1-6.8-5l-.14.01-3.6 2.8-.05.13C3.4 21.3 7.4 24 12 24z" />
            <path fill="#FBBC05" d="M5.2 14.4c-.2-.7-.4-1.5-.4-2.4s.1-1.7.4-2.4l-.01-.16-3.7-2.9-.12.06C.4 8.3 0 10.1 0 12s.4 3.7 1.1 5.3l4.1-2.9z" />
            <path fill="#EA4335" d="M12 4.6c2.3 0 3.8 1 4.7 1.8l3.4-3.3C18 1.2 15.2 0 12 0 7.4 0 3.4 2.7 1.1 6.7l3.9 3c1-2.9 3.7-5.1 7-5.1z" />
        </svg>
    )
}

function FacebookGlyph() {
    return (
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path
                fill="#1877F2"
                d="M24 12a12 12 0 1 0-13.9 11.9v-8.4h-3v-3.5h3V9.4c0-3 1.8-4.7 4.5-4.7 1.3 0 2.7.2 2.7.2v3h-1.5c-1.5 0-2 .9-2 1.9v2.3h3.3l-.5 3.5h-2.8v8.4A12 12 0 0 0 24 12Z"
            />
        </svg>
    )
}

function ComingSoonBadge({ label }: { label: string }) {
    return (
        <span className="rounded-full bg-[#E8E4D8] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-[#5B6D6B]">
            {label}
        </span>
    )
}

const socialBtnClass =
    "flex h-[52px] w-full items-center justify-center gap-2.5 rounded-full border-[1.5px] border-[#CFC8B8] bg-white px-[26px] text-[15.5px] font-bold text-[#0A2A30] transition opacity-60 hover:opacity-80"

/** Social sign-in buttons — the providers are not configured yet, so they show a
 *  "coming soon" badge and explain on click instead of failing. */
export function GoogleButton() {
    const toast = useToast()
    const { t } = useAuthLocale()
    return (
        <button
            type="button"
            onClick={() => toast.info(t("common.googleSoonTitle"), { description: t("common.googleSoonDesc") })}
            className={socialBtnClass}
        >
            <GoogleGlyph />
            {t("common.continueWithGoogle")}
            <ComingSoonBadge label={t("common.comingSoon")} />
        </button>
    )
}

export function FacebookButton() {
    const toast = useToast()
    const { t } = useAuthLocale()
    return (
        <button
            type="button"
            onClick={() => toast.info(t("common.socialSoonTitle"), { description: t("common.socialSoonDesc") })}
            className={socialBtnClass}
        >
            <FacebookGlyph />
            {t("common.continueWithFacebook")}
            <ComingSoonBadge label={t("common.comingSoon")} />
        </button>
    )
}

/** Password strength meter: 4 segments + a one-line verdict, like the signup design. */
export function PasswordStrength({ password }: { password: string }) {
    const { t } = useAuthLocale()
    if (!password) return null
    let score = 0
    if (password.length >= 8) score++
    if (password.length >= 12) score++
    if (/[0-9]/.test(password) && /[^a-zA-Z0-9]/.test(password)) score++
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++
    const verdict =
        score <= 1 ? t("common.strengthFair") : score === 2 ? t("common.strengthGood") : t("common.strengthStrong")
    return (
        <div className="mt-2.5">
            <div className="flex gap-1.5">
                {Array.from({ length: 4 }, (_, i) => (
                    <i
                        key={i}
                        className={`h-1.5 flex-1 rounded-full ${i < score ? (score >= 3 ? "bg-[#0E4F57]" : "bg-[#E9A23B]") : "bg-[#E3DED0]"}`}
                    />
                ))}
            </div>
            <div className="mt-2.5 flex justify-between text-[13px] text-[#5B6D6B]">
                <span>{verdict}</span>
                <span className="font-account-mono">{t("common.charsHint")}</span>
            </div>
        </div>
    )
}

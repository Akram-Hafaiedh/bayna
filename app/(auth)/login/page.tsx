"use client"

import { useEffect, useState } from "react"
import { signIn } from "next-auth/react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { readAuthReturn } from "@/lib/auth/auth-return"
import { messageForSignInCode } from "@/lib/users/user-status"
import { messageForRateLimitCode } from "@/lib/rate-limit/policies"
import { AuthTitle, FieldLabel, FacebookButton, GoogleButton, accountInputClass } from "@/components/auth/ui"
import { pickClass } from "@/components/account/PickButton"
import { useAuthLocale } from "@/lib/i18n/use-auth-locale"

export default function LoginPage() {
    const router = useRouter()
    const { t } = useAuthLocale()
    const [email, setEmail] = useState("")
    const [password, setPassword] = useState("")
    const [keepSignedIn, setKeepSignedIn] = useState(true)
    const [error, setError] = useState("")
    const [loading, setLoading] = useState(false)

    // An invitation link brings the address it was sent to
    useEffect(() => {
        const { email } = readAuthReturn(window.location.search)
        if (!email) return
        const timer = setTimeout(() => setEmail((e) => e || email), 0)
        return () => clearTimeout(timer)
    }, [])

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault()
        setError("")
        setLoading(true)

        const result = await signIn("credentials", {
            email,
            password,
            redirect: false,
        })

        setLoading(false)

        if (result?.error) {
            // A suspended or closed account says so (only after the right password); anything else is generic
            const code = (result as { code?: unknown }).code
            setError(messageForSignInCode(code) ?? messageForRateLimitCode(code) ?? "Invalid email or password")
            return
        }

        // Come back to where they were going (for example an invitation link), else home
        router.push(readAuthReturn(window.location.search).next ?? "/")
        router.refresh()
    }

    return (
        <div>
            <AuthTitle title={t("login.title")} subtitle={t("login.subtitle")} />

            <form onSubmit={handleSubmit}>
                <div className="mb-[18px]">
                    <FieldLabel htmlFor="email">{t("login.emailOrPhone")}</FieldLabel>
                    <input
                        id="email"
                        type="text"
                        required
                        autoComplete="username"
                        placeholder={t("login.emailPlaceholder")}
                        className={accountInputClass}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                    />
                </div>

                <div className="mb-[18px]">
                    <div className="mb-[7px] flex items-baseline justify-between">
                        <FieldLabel htmlFor="password">{t("login.password")}</FieldLabel>
                        <Link href="/forgot-password" className="text-[13.5px] font-bold text-[#0E4F57] hover:underline">
                            {t("login.forgotIt")}
                        </Link>
                    </div>
                    <input
                        id="password"
                        type="password"
                        required
                        autoComplete="current-password"
                        placeholder={t("login.passwordPlaceholder")}
                        className={accountInputClass}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                    />
                </div>

                {/* TODO: session length is server-configured; this only records the preference for later */}
                <label className="mb-6 mt-1 flex items-start gap-3 text-[14.5px] leading-[1.45]">
                    <input
                        type="checkbox"
                        checked={keepSignedIn}
                        onChange={(e) => setKeepSignedIn(e.target.checked)}
                        className="mt-0.5 h-[22px] w-[22px] flex-none accent-[#0E4F57]"
                    />
                    {t("login.keepSignedIn")}
                </label>

                {error && (
                    <div role="alert" className="mb-4 rounded-[18px] border border-[#F0C4C0] bg-[#FCE8E6] px-4 py-3 text-sm text-[#A3231B]">
                        {error}
                    </div>
                )}

                <button type="submit" disabled={loading} className={pickClass("main", "w-full")}>
                    {loading ? t("login.signingIn") : t("login.signIn")}
                    {!loading && (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                            <path d="M4 12h16m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                    )}
                </button>
            </form>

            <div className="my-[22px] flex items-center gap-3.5 text-[13px] text-[#5B6D6B]">
                <span className="h-px flex-1 bg-[#DAD4C6]" />
                {t("common.or")}
                <span className="h-px flex-1 bg-[#DAD4C6]" />
            </div>
            <div className="space-y-3">
                <GoogleButton />
                <FacebookButton />
            </div>

            <p className="mt-7 text-center text-[15px] text-[#5B6D6B]">
                {t("login.newToBayna")}{" "}
                <Link href="/register" className="font-extrabold text-[#0E4F57] hover:underline">
                    {t("login.createAccount")}
                </Link>
            </p>
        </div>
    )
}

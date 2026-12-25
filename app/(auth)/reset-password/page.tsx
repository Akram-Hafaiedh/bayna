"use client"

import { useState, Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { AuthTitle, BackLink, FieldLabel, PasswordStrength, accountInputClass } from "@/components/auth/ui"
import { pickClass } from "@/components/account/PickButton"
import { useAuthLocale } from "@/lib/i18n/use-auth-locale"

function ResetPasswordForm() {
    const router = useRouter()
    const { t } = useAuthLocale()
    const searchParams = useSearchParams()
    const token = searchParams.get("token")

    const [password, setPassword] = useState("")
    const [confirmPassword, setConfirmPassword] = useState("")
    const [error, setError] = useState("")
    const [success, setSuccess] = useState(false)
    const [loading, setLoading] = useState(false)

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault()
        setError("")

        if (password !== confirmPassword) {
            setError(t("reset.errMatch"))
            return
        }

        if (password.length < 6) {
            setError(t("reset.errShort"))
            return
        }

        if (!token) {
            setError(t("reset.errInvalid"))
            return
        }

        setLoading(true)

        try {
            const res = await fetch("/api/auth/reset-password", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ token, password }),
            })

            const data = await res.json()

            if (!res.ok) {
                setError(data.error || "Something went wrong")
                return
            }

            setSuccess(true)
            setTimeout(() => router.push("/login"), 2000)
        } catch {
            setError("Something went wrong")
        } finally {
            setLoading(false)
        }
    }

    if (!token) {
        return (
            <div className="rounded-[18px] border border-[#F0C4C0] bg-[#FCE8E6] px-4 py-3 text-sm text-[#A3231B]">
                {t("reset.invalidTitle")}{" "}
                <Link href="/forgot-password" className="font-bold underline">
                    {t("reset.requestNew")}
                </Link>
            </div>
        )
    }

    return (
        <>
            {success ? (
                <div className="rounded-[18px] border border-[#BFE3CB] bg-[#E1F4E8] px-[18px] py-4 text-sm leading-[1.55] text-[#0E5C34]">
                    {t("reset.success")}
                </div>
            ) : (
                <form onSubmit={handleSubmit}>
                    <div className="mb-[18px]">
                        <FieldLabel htmlFor="password">{t("reset.newPassword")}</FieldLabel>
                        <input
                            id="password"
                            type="password"
                            required
                            minLength={6}
                            autoComplete="new-password"
                            placeholder={t("reset.newPlaceholder")}
                            className={accountInputClass}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                        />
                        <PasswordStrength password={password} />
                    </div>

                    <div className="mb-[18px]">
                        <FieldLabel htmlFor="confirmPassword">{t("reset.confirmPassword")}</FieldLabel>
                        <input
                            id="confirmPassword"
                            type="password"
                            required
                            minLength={6}
                            autoComplete="new-password"
                            placeholder={t("reset.confirmPlaceholder")}
                            className={accountInputClass}
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                        />
                    </div>

                    {error && (
                        <div role="alert" className="mb-4 rounded-[18px] border border-[#F0C4C0] bg-[#FCE8E6] px-4 py-3 text-sm text-[#A3231B]">
                            {error}
                        </div>
                    )}

                    <button type="submit" disabled={loading} className={pickClass("main", "w-full")}>
                        {loading ? t("reset.updating") : t("reset.update")}
                        {!loading && (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                                <path d="M4 12h16m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                        )}
                    </button>
                </form>
            )}
        </>
    )
}

export default function ResetPasswordPage() {
    const { t } = useAuthLocale()
    return (
        <div>
            <BackLink href="/forgot-password">{t("common.back")}</BackLink>
            <AuthTitle title={t("reset.title")} subtitle={t("reset.subtitle")} />
            <Suspense fallback={<div className="text-sm text-[#5B6D6B]">Loading…</div>}>
                <ResetPasswordForm />
            </Suspense>
        </div>
    )
}

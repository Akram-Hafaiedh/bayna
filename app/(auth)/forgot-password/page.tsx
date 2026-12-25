"use client"

import { useState } from "react"
import { AuthTitle, BackLink, FieldLabel, Hint, accountInputClass } from "@/components/auth/ui"
import { pickClass } from "@/components/account/PickButton"
import { useAuthLocale } from "@/lib/i18n/use-auth-locale"

export default function ForgotPasswordPage() {
    const { t } = useAuthLocale()
    const [email, setEmail] = useState("")
    const [error, setError] = useState("")
    const [success, setSuccess] = useState(false)
    const [loading, setLoading] = useState(false)

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault()
        setError("")
        setLoading(true)

        try {
            const res = await fetch("/api/auth/forgot-password", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email }),
            })

            const data = await res.json()

            if (!res.ok) {
                setError(data.error || "Something went wrong")
                return
            }

            setSuccess(true)
        } catch {
            setError("Something went wrong")
        } finally {
            setLoading(false)
        }
    }

    return (
        <div>
            <BackLink href="/login">{t("forgot.back")}</BackLink>
            <AuthTitle title={t("forgot.title")} subtitle={t("forgot.subtitle")} />

            {success ? (
                <div className="rounded-[18px] border border-[#BFE3CB] bg-[#E1F4E8] px-[18px] py-4 text-sm leading-[1.55] text-[#0E5C34]">
                    {t("forgot.success")}
                </div>
            ) : (
                <form onSubmit={handleSubmit}>
                    <div className="mb-[18px]">
                        <FieldLabel htmlFor="email">{t("forgot.emailOrPhone")}</FieldLabel>
                        <input
                            id="email"
                            type="text"
                            required
                            autoComplete="username"
                            placeholder={t("forgot.emailPlaceholder")}
                            className={accountInputClass}
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                        />
                        <Hint>{t("forgot.hint")}</Hint>
                    </div>

                    {error && (
                        <div role="alert" className="mb-4 rounded-[18px] border border-[#F0C4C0] bg-[#FCE8E6] px-4 py-3 text-sm text-[#A3231B]">
                            {error}
                        </div>
                    )}

                    <button type="submit" disabled={loading} className={pickClass("main", "w-full")}>
                        {loading ? t("forgot.sending") : t("forgot.send")}
                        {!loading && (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                                <path d="M4 12h16m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                        )}
                    </button>
                </form>
            )}

            <div className="mt-7 rounded-[18px] border border-[#DAD4C6] bg-[#FBFAF6] px-[18px] py-4 text-sm leading-[1.55] text-[#5B6D6B]">
                <b className="text-[#0A2A30]">{t("forgot.noAccessTitle")}</b> {t("forgot.noAccessBody")}
            </div>
        </div>
    )
}

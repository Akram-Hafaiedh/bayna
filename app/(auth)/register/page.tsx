"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { signIn } from "next-auth/react"
import { readAuthReturn } from "@/lib/auth/auth-return"
import { AuthTitle, FieldLabel, FacebookButton, GoogleButton, Hint, PasswordStrength, StepDots, accountInputClass } from "@/components/auth/ui"
import { pickClass } from "@/components/account/PickButton"
import { useAuthLocale } from "@/lib/i18n/use-auth-locale"

export default function RegisterPage() {
    const router = useRouter()
    const { t } = useAuthLocale()
    const [form, setForm] = useState({
        name: "",
        email: "",
        phone: "",
        password: "",
    })
    const [accepted, setAccepted] = useState(false)
    const [error, setError] = useState("")
    const [loading, setLoading] = useState(false)

    // An invitation link brings the address it was sent to
    useEffect(() => {
        const { email } = readAuthReturn(window.location.search)
        if (!email) return
        const timer = setTimeout(() => setForm((f) => (f.email ? f : { ...f, email })), 0)
        return () => clearTimeout(timer)
    }, [])

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault()
        setError("")
        setLoading(true)

        try {
            const res = await fetch("/api/register", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...form, acceptTerms: accepted }),
            })

            const data = await res.json()

            if (!res.ok) {
                setError(data.error || "Registration failed")
                return
            }

            // Coming from somewhere (for example an invitation link): sign them in straight away and send
            // them back there.
            const { next } = readAuthReturn(window.location.search)
            if (next) {
                const result = await signIn("credentials", { email: form.email, password: form.password, redirect: false })
                if (!result?.error) {
                    router.push(next)
                    router.refresh()
                    return
                }
                router.push(`/login?next=${encodeURIComponent(next)}`)
                return
            }
            // Fresh account: sign them in straight away and continue into onboarding
            // (the design's step 2). Falls back to the login page if sign-in fails.
            const result = await signIn("credentials", { email: form.email, password: form.password, redirect: false })
            if (!result?.error) {
                router.push("/onboarding")
                router.refresh()
                return
            }
            router.push("/login")
        } catch {
            setError("Something went wrong")
        } finally {
            setLoading(false)
        }
    }

    return (
        <div>
            <StepDots done={1} total={3} label={t("register.step")} />
            <AuthTitle title={t("register.title")} subtitle={t("register.subtitle")} />

            <form onSubmit={handleSubmit}>
                <div className="mb-[18px]">
                    <FieldLabel htmlFor="name">{t("register.fullName")}</FieldLabel>
                    <input
                        id="name"
                        type="text"
                        autoComplete="name"
                        placeholder={t("register.namePlaceholder")}
                        className={accountInputClass}
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                    />
                </div>

                <div className="mb-[18px]">
                    <FieldLabel htmlFor="email">{t("register.email")}</FieldLabel>
                    <input
                        id="email"
                        type="email"
                        required
                        autoComplete="email"
                        placeholder={t("register.emailPlaceholder")}
                        className={accountInputClass}
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                    />
                </div>

                <div className="mb-5">
                    <FieldLabel htmlFor="phone">{t("register.mobile")}</FieldLabel>
                    <div className="flex gap-2.5">
                        <span className="flex w-auto items-center gap-2 rounded-2xl border-[1.5px] border-[#CFC8B8] bg-[#FBFAF6] px-[18px] font-bold">
                            TN <span className="font-account-mono text-[#5B6D6B]">+216</span>
                        </span>
                        <input
                            id="phone"
                            type="tel"
                            inputMode="tel"
                            autoComplete="tel-national"
                            placeholder={t("register.mobilePlaceholder")}
                            className={`${accountInputClass} min-w-0 flex-1`}
                            value={form.phone}
                            onChange={(e) => setForm({ ...form, phone: e.target.value })}
                        />
                    </div>
                    {/* TODO: no SMS verification yet — the number is stored on the account for order alerts */}
                    <Hint>{t("register.mobileHint")}</Hint>
                </div>

                <div className="mb-5">
                    <FieldLabel htmlFor="password">{t("register.password")}</FieldLabel>
                    <input
                        id="password"
                        type="password"
                        required
                        minLength={10}
                        autoComplete="new-password"
                        placeholder={t("register.passwordPlaceholder")}
                        className={accountInputClass}
                        value={form.password}
                        onChange={(e) => setForm({ ...form, password: e.target.value })}
                    />
                    <PasswordStrength password={form.password} />
                </div>

                <label className="mb-6 flex items-start gap-3 text-[14.5px] leading-[1.45]">
                    <input
                        type="checkbox"
                        required
                        checked={accepted}
                        onChange={(e) => setAccepted(e.target.checked)}
                        className="mt-0.5 h-[22px] w-[22px] flex-none accent-[#0E4F57]"
                    />
                    <span>
                        {t("register.acceptPrefix")}{" "}
                        <Link href="/terms" target="_blank" className="font-bold underline">
                            {t("register.termsLink")}
                        </Link>{" "}
                        {t("register.andThe")}{" "}
                        <Link href="/privacy" target="_blank" className="font-bold underline">
                            {t("register.privacyLink")}
                        </Link>
                        .
                    </span>
                </label>

                {error && (
                    <div role="alert" className="mb-4 rounded-[18px] border border-[#F0C4C0] bg-[#FCE8E6] px-4 py-3 text-sm text-[#A3231B]">
                        {error}
                    </div>
                )}

                <button type="submit" disabled={loading} className={pickClass("main", "w-full")}>
                    {loading ? t("register.creating") : t("register.createCta")}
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
                {t("register.alreadyHave")}{" "}
                <Link href="/login" className="font-extrabold text-[#0E4F57] hover:underline">
                    {t("register.signIn")}
                </Link>
            </p>
        </div>
    )
}

"use client"

// app/onboarding/business/page.tsx — "Set up your business" (step 3 of 3)
// Collects the first details, then hands off to /become-shop, which runs the
// real shop application (admin approval, full profile, delivery settings).
import { useState } from "react"
import { useRouter } from "next/navigation"
import { AuthTitle, FieldLabel, Hint, StepDots, accountInputClass } from "@/components/auth/ui"
import { pickClass } from "@/components/account/PickButton"
import { GOVERNORATES } from "@/lib/shared/governorates"
import { useAuthLocale } from "@/lib/i18n/use-auth-locale"

const LEGAL_FORMS = ["SARL", "SUARL", "SA", "SNC", "Entreprise individuelle", "Auto-entrepreneur"]

const selectClass = `${accountInputClass} appearance-none pe-11`

function Chevron() {
    return (
        <svg
            className="pointer-events-none absolute end-5 top-1/2 -translate-y-1/2 text-[#5B6D6B]"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
        >
            <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    )
}

export default function OnboardingBusinessPage() {
    const router = useRouter()
    const { t } = useAuthLocale()
    const [form, setForm] = useState({ businessName: "", legalForm: "", taxId: "", shopName: "", city: "" })
    const [error, setError] = useState("")

    function submit(e: React.FormEvent) {
        e.preventDefault()
        if (!form.businessName.trim() || !form.shopName.trim()) {
            setError(t("business.errRequired"))
            return
        }
        try {
            sessionStorage.setItem(
                "bayna:onboarding-business",
                JSON.stringify({
                    businessName: form.businessName.trim(),
                    legalForm: form.legalForm,
                    taxId: form.taxId.trim(),
                    shopName: form.shopName.trim(),
                    city: form.city,
                })
            )
        } catch {}
        router.push("/become-shop")
    }

    return (
        <div>
            <StepDots done={3} total={3} label={t("business.step3")} />
            <AuthTitle title={t("business.title")} subtitle={t("business.subtitle")} />

            <form onSubmit={submit}>
                <div className="mb-[18px]">
                    <FieldLabel htmlFor="business-name">{t("business.name")}</FieldLabel>
                    <input
                        id="business-name"
                        type="text"
                        required
                        maxLength={100}
                        placeholder={t("business.namePlaceholder")}
                        className={accountInputClass}
                        value={form.businessName}
                        onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                    />
                </div>

                <div className="mb-6 flex flex-wrap gap-3.5">
                    <div className="min-w-[180px] flex-1">
                        <FieldLabel htmlFor="legal-form">{t("business.legalForm")}</FieldLabel>
                        <div className="relative">
                            <select
                                id="legal-form"
                                className={`${selectClass} ${form.legalForm ? "" : "text-[#8A9794]"}`}
                                value={form.legalForm}
                                onChange={(e) => setForm({ ...form, legalForm: e.target.value })}
                            >
                                <option value="" disabled>
                                    {t("common.choose")}
                                </option>
                                {LEGAL_FORMS.map((f) => (
                                    <option key={f} value={f}>
                                        {f}
                                    </option>
                                ))}
                            </select>
                            <Chevron />
                        </div>
                    </div>
                    <div className="min-w-[180px] flex-1">
                        <FieldLabel htmlFor="tax-id">{t("business.taxId")}</FieldLabel>
                        <input
                            id="tax-id"
                            type="text"
                            placeholder={t("business.taxIdPlaceholder")}
                            className={`${accountInputClass} font-account-mono`}
                            value={form.taxId}
                            onChange={(e) => setForm({ ...form, taxId: e.target.value })}
                        />
                        <Hint>{t("business.taxIdHint")}</Hint>
                    </div>
                </div>

                <div className="mb-[22px] rounded-[18px] border border-[#DAD4C6] bg-[#FBFAF6] px-[18px] pb-1 pt-4">
                    <div className="font-account-mono mb-3 text-xs uppercase tracking-[0.1em] text-[#5B6D6B]">
                        {t("business.firstShop")}
                    </div>
                    <div className="mb-[18px]">
                        <FieldLabel htmlFor="shop-name">{t("business.shopName")}</FieldLabel>
                        <input
                            id="shop-name"
                            type="text"
                            required
                            maxLength={100}
                            placeholder={t("business.shopNamePlaceholder")}
                            className={accountInputClass}
                            value={form.shopName}
                            onChange={(e) => setForm({ ...form, shopName: e.target.value })}
                        />
                    </div>
                    <div>
                        <FieldLabel htmlFor="city">{t("business.city")}</FieldLabel>
                        <div className="relative">
                            <select
                                id="city"
                                className={`${selectClass} ${form.city ? "" : "text-[#8A9794]"}`}
                                value={form.city}
                                onChange={(e) => setForm({ ...form, city: e.target.value })}
                            >
                                <option value="" disabled>
                                    {t("common.choose")}
                                </option>
                                {GOVERNORATES.map((g) => (
                                    <option key={g.name} value={g.name}>
                                        {g.name}
                                    </option>
                                ))}
                            </select>
                            <Chevron />
                        </div>
                    </div>
                </div>

                {error && (
                    <div role="alert" className="mb-4 rounded-[18px] border border-[#F0C4C0] bg-[#FCE8E6] px-4 py-3 text-sm text-[#A3231B]">
                        {error}
                    </div>
                )}

                {/* TODO: legal form and matricule fiscal have no Business columns yet; they travel in
                    sessionStorage for now and are dropped at /become-shop until the apply API accepts them */}
                <button type="submit" className={pickClass("main", "w-full")}>
                    {t("business.continueToShop")}
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <path d="M4 12h16m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                </button>
            </form>

            <p className="mt-[18px] text-center text-[13.5px] leading-[1.55] text-[#5B6D6B]">{t("business.note")}</p>
        </div>
    )
}

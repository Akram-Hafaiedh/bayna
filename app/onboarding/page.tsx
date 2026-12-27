"use client"

// app/onboarding/page.tsx — "What brings you to Bayna?" (step 2 of 3)
import { useState } from "react"
import { useRouter } from "next/navigation"
import { AuthTitle, StepDots } from "@/components/auth/ui"
import { pickClass } from "@/components/account/PickButton"
import { useAuthLocale } from "@/lib/i18n/use-auth-locale"

type Choice = "buying" | "company" | "invited"

const ICONS: Record<Choice, React.ReactNode> = {
    buying: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M6 7h12l1.5 13.5a1 1 0 0 1-1 1.1H5.5a1 1 0 0 1-1-1.1L6 7Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
            <path d="M9 10V6a3 3 0 0 1 6 0v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
    ),
    company: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M4 9.5 12 4l8 5.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1V9.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
    ),
    invited: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="10" cy="8" r="3.5" stroke="currentColor" strokeWidth="1.8" />
            <path d="M4 20c0-3.3 2.7-6 6-6s6 2.7 6 6M18.5 8v5M16 10.5h5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
    ),
}

export default function OnboardingTypePage() {
    const router = useRouter()
    const { t } = useAuthLocale()
    const [choice, setChoice] = useState<Choice | null>(null)

    const CHOICES: { id: Choice; titleKey: string; bodyKey: string }[] = [
        { id: "buying", titleKey: "onboarding.buyTitle", bodyKey: "onboarding.buyBody" },
        { id: "company", titleKey: "onboarding.companyTitle", bodyKey: "onboarding.companyBody" },
        { id: "invited", titleKey: "onboarding.invTitle", bodyKey: "onboarding.invBody" },
    ]

    function continue_() {
        if (!choice) return
        // TODO: persist the onboarding intent on the account once a field exists;
        // for now it only decides which screen comes next.
        try {
            sessionStorage.setItem("bayna:onboarding-intent", choice)
        } catch {}
        if (choice === "company") router.push("/onboarding/company")
        else if (choice === "invited") router.push("/profile/companies")
        else router.push("/dashboard")
    }

    return (
        <div>
            <StepDots done={2} total={3} label={t("onboarding.step2")} />
            <AuthTitle title={t("onboarding.typeTitle")} subtitle={t("onboarding.typeSubtitle")} />

            <div className="mb-[26px] flex flex-col gap-3.5" role="radiogroup" aria-label={t("onboarding.typeTitle")}>
                {CHOICES.map((c) => {
                    const selected = choice === c.id
                    return (
                        <button
                            key={c.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => setChoice(c.id)}
                            className={`flex items-start gap-[18px] rounded-[24px] bg-[#FBFAF6] p-6 text-start transition ${
                                selected
                                    ? "border-2 border-[#0E4F57] shadow-[0_14px_30px_-20px_rgba(10,42,48,0.6)]"
                                    : "border-[1.5px] border-[#DAD4C6] hover:border-[#CFC8B8]"
                            }`}
                        >
                            <span
                                className={`flex h-[52px] w-[52px] flex-none items-center justify-center rounded-full ${
                                    selected ? "bg-[#E9A23B] text-[#0A2A30]" : "bg-[#E8E4D8] text-[#5B6D6B]"
                                }`}
                            >
                                {ICONS[c.id]}
                            </span>
                            <span className="flex-1">
                                <b className="font-account-title block text-xl tracking-[-0.01em]">{t(c.titleKey)}</b>
                                <span className="mt-[5px] block text-[14.5px] leading-[1.5] text-[#5B6D6B]">{t(c.bodyKey)}</span>
                            </span>
                            <span
                                className={`mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full border-2 ${
                                    selected ? "border-[#0E4F57]" : "border-[#CFC8B8]"
                                }`}
                                aria-hidden="true"
                            >
                                {selected && <i className="block h-3 w-3 rounded-full bg-[#0E4F57]" />}
                            </span>
                        </button>
                    )
                })}
            </div>

            <button type="button" onClick={continue_} disabled={!choice} className={pickClass("main", "w-full")}>
                {t("onboarding.continue")}
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M4 12h16m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
            </button>
        </div>
    )
}

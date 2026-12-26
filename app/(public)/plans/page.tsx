import { Suspense } from "react"
import type { Metadata } from "next"
import Link from "next/link"
import PublicPlans from "@/components/plans/PublicPlans"
import { listPlans } from "@/lib/plans/plan-limits"
import { planWords } from "@/lib/plans/plans"
import { publicT } from "@/lib/i18n/public-pages"
import { getAuthLocale } from "@/lib/i18n/server-locale"
import type { AuthLocale } from "@/lib/i18n/auth"

export async function generateMetadata(): Promise<Metadata> {
    const lang = await getAuthLocale()
    return { title: publicT(lang, "plans.metaTitle"), description: publicT(lang, "plans.metaDescription") }
}

const NUMBERS = [1, 2, 3, 4, 5, 6]

const Check = () => (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-teal">
        <path d="M4.5 10.5l3.5 3.5 7.5-8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
)

export default async function PublicPlansPage() {
    const lang = await getAuthLocale()
    const t = (key: string) => publicT(lang, key)
    return (
        <div>
            <section className="border-b border-line bg-card">
                <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6 sm:py-20">
                    <p className="text-sm font-semibold uppercase tracking-wide text-teal">{t("plans.metaTitle")}</p>
                    <h1 className="mt-3 text-4xl font-account-title font-bold tracking-tight text-ink sm:text-5xl">{t("plans.title")}</h1>
                    <p className="mt-5 text-lg leading-relaxed text-muted">
                        {t("plans.intro")}
                    </p>
                </div>
            </section>

            <div className="mx-auto max-w-6xl px-[18px] py-12 sm:px-6 sm:py-16">
                <Suspense fallback={<div className="h-[34rem] animate-pulse rounded-2xl bg-warm" />}>
                    <Plans lang={lang} />
                </Suspense>

                <section className="mt-16 rounded-2xl border border-line bg-card p-7 sm:p-9">
                    <h2 className="text-2xl font-account-title font-bold tracking-tight text-ink">{t("plans.included.title")}</h2>
                    <ul className="mt-6 grid gap-x-10 gap-y-4 text-[15px] text-muted sm:grid-cols-2">
                        {NUMBERS.map((n) => (
                            <li key={n} className="flex gap-3">
                                <Check />
                                <span>{t(`plans.included.${n}`)}</span>
                            </li>
                        ))}
                    </ul>
                </section>

                <section className="mx-auto mt-16 max-w-3xl">
                    <h2 className="text-2xl font-account-title font-bold tracking-tight text-ink">{t("plans.questions")}</h2>
                    <div className="mt-6 divide-y divide-line rounded-2xl border border-line bg-card">
                        {NUMBERS.map((n) => (
                            <details key={n} className="group px-6 py-4">
                                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-medium text-ink">
                                    {t(`plans.q${n}`)}
                                    <span aria-hidden="true" className="text-xl leading-none text-muted transition group-open:rotate-45">+</span>
                                </summary>
                                <p className="mt-3 text-sm leading-relaxed text-muted">{t(`plans.a${n}`)}</p>
                            </details>
                        ))}
                    </div>
                </section>

                <section className="mt-16 rounded-2xl bg-ink px-6 py-12 text-center sm:px-10">
                    <h2 className="text-2xl font-account-title font-bold tracking-tight text-white sm:text-3xl">{t("plans.ctaTitle")}</h2>
                    <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#CFE4E3]">
                        {t("plans.ctaText")}
                    </p>
                    <div className="mt-7 flex flex-wrap justify-center gap-3">
                        <Link href="/register" className="inline-flex h-11 items-center rounded-lg bg-card px-6 text-sm font-medium text-ink transition hover:bg-warm">
                            {t("plans.startFree")}
                        </Link>
                        <Link href="/login" className="inline-flex h-11 items-center rounded-lg border border-white/55 px-6 text-sm font-medium text-white transition hover:bg-teal">
                            {t("plans.logIn")}
                        </Link>
                    </div>
                </section>
            </div>
        </div>
    )
}

async function Plans({ lang }: { lang: AuthLocale }) {
    const plans = await listPlans()
    return (
        <PublicPlans
            lang={lang}
            plans={plans.map(({ key, name, description, priceMonthly, priceYearly, limits, features }) => ({ key, ...planWords({ key, name, description: description ?? "" }, lang), priceMonthly, priceYearly, limits, features }))}
        />
    )
}

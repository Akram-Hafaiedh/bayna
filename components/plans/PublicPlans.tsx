"use client"

// The pricing section of the public plans page: the switch, one card per plan, then the full comparison.
// Prices and limits are read from the database by the page and passed in, so changing them there changes this.
import { useState } from "react"
import Link from "next/link"
import BillingToggle from "./BillingToggle"
import ComparisonTable from "./ComparisonTable"
import type { AuthLocale } from "@/lib/i18n/auth"
import { publicT } from "@/lib/i18n/public-pages"
import type { PlanRow } from "./types"
import { POPULAR_PLAN_KEY, FREE_PLAN_KEY, planHighlights, priceDisplay, yearlySaving, type BillingPeriod } from "@/lib/plans/plans"

const Check = () => (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-teal">
        <path d="M4.5 10.5l3.5 3.5 7.5-8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
)

export default function PublicPlans({ plans, lang }: { plans: PlanRow[]; lang: AuthLocale }) {
    const t = (key: string, vars?: Record<string, string>) => publicT(lang, key, vars)
    const [period, setPeriod] = useState<BillingPeriod>("yearly")
    const best = Math.max(0, ...plans.map((p) => yearlySaving(p)?.percent ?? 0))

    return (
        <div className="text-ink">
            <div className="flex justify-center">
                <BillingToggle period={period} onChange={setPeriod} saving={best} size="large" lang={lang} />
            </div>

            <div className="mt-10 grid gap-6 md:grid-cols-3 md:items-stretch">
                {plans.map((p) => {
                    const price = priceDisplay(p, period, lang)
                    const popular = p.key === POPULAR_PLAN_KEY
                    const free = p.key === FREE_PLAN_KEY
                    return (
                        <div
                            key={p.key}
                            className={`relative flex flex-col rounded-2xl bg-card p-7 ${popular ? "border-2 border-ink shadow-lg" : "border border-line"}`}
                        >
                            {popular && (
                                <span className="absolute -top-3 start-7 rounded-full bg-ink px-3 py-1 text-xs font-semibold text-white">{t("plans.recommended")}</span>
                            )}
                            <h3 className="text-lg font-semibold text-ink">{p.name}</h3>
                            <p className="mt-1 min-h-[2.5rem] text-sm leading-relaxed text-muted">{p.description}</p>

                            <div className="mt-6 flex items-baseline gap-1.5">
                                <span className={`font-account-title font-bold tracking-tight text-ink ${price.unit ? "text-5xl" : "text-3xl"}`}>{price.amount}</span>
                                {price.unit && <span className="text-sm text-muted">{price.unit}</span>}
                            </div>
                            <div className="mt-1 flex min-h-[1.5rem] flex-wrap items-center gap-2 text-sm text-muted">
                                {price.sub && <span>{price.sub}</span>}
                                {price.badge && <span className="rounded-full bg-focus-ring px-2 py-0.5 text-xs font-medium text-teal">{price.badge}</span>}
                            </div>

                            <Link
                                href="/register"
                                className={`mt-6 inline-flex h-11 items-center justify-center rounded-lg px-5 text-sm font-medium transition ${popular ? "bg-ink text-white hover:bg-teal" : "border border-[#B9B4A4] bg-card text-ink hover:bg-warm"}`}
                            >
                                {free ? t("plans.startFree") : t("plans.start", { plan: p.name })}
                            </Link>
                            {!free && <p className="mt-2 text-center text-xs text-muted">{t("plans.startHint")}</p>}

                            <ul className="mt-6 space-y-3 border-t border-line pt-6 text-sm text-muted">
                                {planHighlights(p, 3, lang).map((line) => (
                                    <li key={line.text} className="flex gap-2.5">
                                        {line.soon ? <span aria-hidden="true" className="w-4 shrink-0 text-center">·</span> : <Check />}
                                        <span>
                                            {line.text}
                                            {line.soon && <span className="ms-2 rounded-full bg-warm px-2 py-0.5 text-[11px] font-medium">{t("plans.soon")}</span>}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )
                })}
            </div>

            <div className="mt-16">
                <h2 className="text-2xl font-account-title font-bold tracking-tight text-ink">{t("plans.compare")}</h2>
                <p className="mt-2 text-sm text-muted">{t("plans.compareHint")}</p>
                <div className="mt-6 overflow-hidden rounded-2xl border border-line bg-card">
                    <ComparisonTable plans={plans} period={period} roomy lang={lang} />
                </div>
            </div>
        </div>
    )
}

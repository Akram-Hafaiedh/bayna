"use client"

// The Monthly / Yearly switch. `saving` is the biggest yearly saving on offer (a percent), shown on the
// Yearly button so the reason to switch is visible.
import type { BillingPeriod } from "@/lib/plans/plans"
import type { AuthLocale } from "@/lib/i18n/auth"
import { publicT } from "@/lib/i18n/public-pages"

const PERIODS: BillingPeriod[] = ["monthly", "yearly"]

export default function BillingToggle({
    period,
    onChange,
    saving,
    size = "normal",
    lang = "en",
}: {
    period: BillingPeriod
    onChange: (p: BillingPeriod) => void
    saving: number
    size?: "normal" | "large"
    lang?: AuthLocale
}) {
    const pad = size === "large" ? "px-5 py-2 text-sm" : "px-3 py-1 text-sm"
    return (
        <div role="group" aria-label={publicT(lang, "plans.period")} className="inline-flex rounded-xl bg-zinc-100 p-1">
            {PERIODS.map((p) => {
                const on = period === p
                return (
                    <button
                        key={p}
                        type="button"
                        aria-pressed={on}
                        onClick={() => onChange(p)}
                        className={`rounded-lg font-medium transition ${pad} ${on ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-600 hover:text-zinc-900"}`}
                    >
                        {publicT(lang, `plans.${p}`)}
                        {p === "yearly" && saving > 0 && <span className="ms-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">{publicT(lang, "plan.save", { n: saving })}</span>}
                    </button>
                )
            })}
        </div>
    )
}

"use client"
// app/(account)/profile/subscription/page.tsx
// Account · Subscription — matches Account-Subscription.dc.html.
// Real data: plan in force, all public plans, usage bars, billing fields and invoice
// history via GET /api/me/subscription. "Choose" creates a PENDING invoice (POST); the
// plan only moves when the platform team confirms payment in /admin/billing.
// TODO (phase 2): payment-gateway webhook confirming invoices automatically.
import { useEffect, useState } from "react"
import Link from "next/link"
import AccountPageShell from "@/components/account/AccountPageShell"
import PageHeader from "@/components/account/PageHeader"
import SettingsRow from "@/components/account/SettingsRow"
import Badge from "@/components/account/Badge"
import { pickClass } from "@/components/account/PickButton"
import { accountInputClass, accountTableClass, accountTdClass, accountThClass } from "@/components/account/fields"
import { useToast } from "@/components/ui/Toast"
import { useAccountLocale } from "@/lib/i18n/use-account-locale"
import type { AccountLocale } from "@/lib/i18n/account"
import { limitOf, type LimitKey } from "@/lib/plans/plans"

type T = (key: string, vars?: Record<string, string>) => string

type PlanView = {
    key: string
    name: string
    description: string
    priceMonthly: number | null
    priceYearly: number | null
    limits: Record<string, number | null | undefined>
}

type InvoiceLine = { name: string; quantity: number; unitAmount: number; amount: number }

type Invoice = {
    publicId: string
    number: string
    kind: "PLAN_CHANGE" | "CANCELLATION" | "ADD_ON"
    planName: string | null
    planKey: string | null
    period: string
    amount: number
    currency: string
    status: "PENDING" | "CONFIRMED" | "VOID"
    dueAt: string | null
    confirmedAt: string | null
    createdAt: string
    lines: InvoiceLine[]
}

type AddOn = {
    id: string
    key: string
    name: string
    description: string | null
    limitKey: string
    unitQty: number
    prices: { monthly?: Record<string, number>; yearly?: Record<string, number> }
}

type AddOnPurchase = { addOnId: string; name: string; limitKey: string; unitQty: number; quantity: number }

type SubscriptionData = {
    business: {
        id: string
        publicBusinessId: string
        name: string
        legalName: string | null
        taxId: string | null
        billingEmail: string | null
    }
    canManage: boolean
    plan: PlanView
    reason: string
    subscription: { status: string; planKey: string; trialEndsAt: string | null; currentPeriodEnd: string | null; note: string | null } | null
    plans: PlanView[]
    usage: Record<LimitKey, number>
    invoices: Invoice[]
    pendingInvoice: Invoice | null
    addons: AddOn[]
    addonPurchases: AddOnPurchase[]
}

type MyBusiness = { id: string; publicBusinessId: string; name: string; shopCount: number }
type Period = "monthly" | "yearly"

const USAGE_ROWS: { key: LimitKey; labelKey: string }[] = [
    { key: "shops", labelKey: "sub.usageShops" },
    { key: "teamSeats", labelKey: "sub.usagePeople" },
    { key: "products", labelKey: "sub.usageProducts" },
]

const INVOICE_BADGE = { PENDING: "warn", CONFIRMED: "ok", VOID: "mute" } as const

const STATUS_LABEL_KEY: Record<string, string> = {
    TRIALING: "sub.statusLabel.TRIALING",
    ACTIVE: "sub.statusLabel.ACTIVE",
    PAST_DUE: "sub.statusLabel.PAST_DUE",
    CANCELED: "sub.statusLabel.CANCELED",
}
const statusLabel = (status: string, t: T) => (STATUS_LABEL_KEY[status] ? t(STATUS_LABEL_KEY[status]) : status)

const LIMIT_LABEL_KEY: Record<string, string> = { shops: "sub.limit.shops", teamSeats: "sub.limit.teamSeats", products: "sub.limit.products" }

const LOCALE_TAG: Record<AccountLocale, string> = { en: "en-GB", fr: "fr-FR", ar: "ar-TN" }

/** What one unit of an add-on costs for this plan + period; null = not sold self-serve. */
function addonUnitPrice(addon: AddOn, planKey: string, period: Period): number | null {
    const v = addon.prices[period]?.[planKey]
    return typeof v === "number" ? v : null
}

const fmt = (n: number) =>
    new Intl.NumberFormat("fr-TN", { minimumFractionDigits: 3, maximumFractionDigits: 3 })
        .format(n)
        .replace(/[  ]/g, " ")

// Counts are plain integers — the money formatter's 3 decimals would print 12 as "12,000"
const fmtCount = (n: number) => new Intl.NumberFormat("fr-TN", { maximumFractionDigits: 0 }).format(n)

const date = (iso: string | null, lang: AccountLocale) =>
    iso ? new Date(iso).toLocaleDateString(LOCALE_TAG[lang], { day: "numeric", month: "short", year: "numeric" }) : "—"

function statusLine(d: SubscriptionData, t: T, lang: AccountLocale): string {
    const s = d.subscription
    const dte = (iso: string) => date(iso, lang)
    switch (d.reason) {
        case "free":
            return t("sub.st.free")
        case "subscription":
            return s?.currentPeriodEnd ? t("sub.st.activeUntil", { date: dte(s.currentPeriodEnd) }) : t("sub.st.active")
        case "trial":
            return s?.trialEndsAt ? t("sub.st.trialUntil", { date: dte(s.trialEndsAt) }) : t("sub.st.trial")
        case "past_due":
            return t("sub.st.pastDue")
        case "trial_ended":
            return t("sub.st.trialEnded")
        case "period_ended":
            return t("sub.st.periodEnded")
        case "canceled":
            return s?.currentPeriodEnd && new Date(s.currentPeriodEnd).getTime() > Date.now()
                ? t("sub.st.canceledUntil", { date: dte(s.currentPeriodEnd) })
                : t("sub.st.canceledFree")
        default:
            return ""
    }
}

function PlanCard({
    plan,
    current,
    period,
    action,
    t,
}: {
    plan: PlanView
    current: boolean
    period: Period
    action?: { label: string; onClick: () => void; disabled: boolean }
    t: T
}) {
    const price = period === "yearly" ? plan.priceYearly : plan.priceMonthly
    const shops = limitOf(plan.limits, "shops")
    const people = limitOf(plan.limits, "teamSeats")
    const products = limitOf(plan.limits, "products")
    return (
        <div
            className={`flex min-w-[200px] flex-1 basis-[200px] flex-col rounded-[20px] border-[1.5px] p-[18px] ${
                current ? "border-2 border-[#0E4F57] bg-[#F3F8F7]" : "border-[#DAD4C6] bg-[#FBFAF6]"
            }`}
        >
            <div className="flex items-center justify-between">
                <b className="font-account-title text-[18px] text-[#0A2A30]">{plan.name}</b>
                {current && <Badge tone="mute">{t("sub.current")}</Badge>}
            </div>
            {price == null ? (
                <div className="mt-2 font-account-title text-[22px] font-semibold text-[#0A2A30]">
                    {plan.key === "FREE" ? t("sub.free") : t("sub.priceOnRequest")}
                </div>
            ) : (
                <>
                    <div className="mt-2 font-account-title text-[22px] font-semibold text-[#0A2A30]">
                        {fmt(price)}{" "}
                        <span className="text-[12.5px] font-normal text-[#5B6D6B]">{t(period === "yearly" ? "sub.perYear" : "sub.perMonth")}</span>
                    </div>
                    {period === "monthly" && plan.priceYearly != null && (
                        <div className="text-[12.5px] text-[#5B6D6B]">{fmt(plan.priceYearly)} {t("sub.perYear")}</div>
                    )}
                </>
            )}
            <div className="mt-2.5 text-[13.5px] leading-[1.6] text-[#2E4A4D]">
                {shops === null ? t("sub.unlimitedShops") : t(shops === 1 ? "sub.shopsCount" : "sub.shopsCountMany", { count: String(shops) })}
                <br />
                {people === null ? t("sub.unlimitedPeople") : t("sub.peopleCount", { count: String(people) })}
                <br />
                {products === null ? t("sub.unlimitedProducts") : t("sub.productsCount", { count: fmtCount(products) })}
            </div>
            {plan.description && (
                <p className="mt-2 text-[12.5px] leading-[1.5] text-[#5B6D6B]">{plan.description}</p>
            )}
            {action && (
                <div className="mt-auto pt-3.5">
                    <button type="button" onClick={action.onClick} disabled={action.disabled} className={`${pickClass("sm")} w-full`}>
                        {action.label}
                    </button>
                </div>
            )}
        </div>
    )
}

export default function SubscriptionPage() {
    const toast = useToast()
    const { lang, t } = useAccountLocale()
    const [businesses, setBusinesses] = useState<MyBusiness[]>([])
    const [selected, setSelected] = useState("")
    const [raw, setRaw] = useState<SubscriptionData | null>(null)
    const [loading, setLoading] = useState(true)
    const [period, setPeriod] = useState<Period>("monthly")
    const [busy, setBusy] = useState<string | null>(null)
    const [qty, setQty] = useState<Record<string, number>>({})
    const [reload, setReload] = useState(0)

    useEffect(() => {
        async function load() {
            try {
                const res = await fetch("/api/me/businesses", { cache: "no-store" })
                const json = await res.json()
                const list: MyBusiness[] = Array.isArray(json.businesses) ? json.businesses : []
                setBusinesses(list)
                if (list.length > 0) setSelected(list[0].id)
            } catch {
                toast.error(t("sub.loadBizError"))
            } finally {
                setLoading(false)
            }
        }
        load()
    }, [toast, t])

    useEffect(() => {
        if (!selected) return
        let cancelled = false
        fetch(`/api/me/subscription?businessId=${selected}`, { cache: "no-store" })
            .then(async (r) => {
                const json = await r.json()
                if (!r.ok) throw new Error(json.error ?? t("sub.loadError"))
                if (!cancelled) setRaw(json)
            })
            .catch((e) => {
                if (!cancelled) toast.error(e instanceof Error ? e.message : t("sub.loadError"))
            })
        return () => {
            cancelled = true
        }
    }, [selected, reload, toast, t])

    async function choosePlan(planKey: string) {
        if (!data) return
        setBusy(planKey)
        try {
            const res = await fetch("/api/me/subscription", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ businessId: data.business.id, planKey, period }),
            })
            const json = await res.json().catch(() => ({}))
            if (!res.ok) {
                toast.error(t("sub.errInvoice"), { description: json.error })
                return
            }
            toast.success(t("sub.invoiceCreated", { number: json.invoice.number }), {
                description: t("sub.invoiceDescPlan"),
            })
            setReload((n) => n + 1)
        } catch {
            toast.error(t("sub.errInvoice"), { description: t("sub.errConn") })
        } finally {
            setBusy(null)
        }
    }

    async function buyAddons() {
        if (!data) return
        const items = Object.entries(qty)
            .filter(([, q]) => q > 0)
            .map(([addOnId, quantity]) => ({ addOnId, quantity }))
        if (items.length === 0) return
        setBusy("addons")
        try {
            const res = await fetch("/api/me/subscription/addons", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ businessId: data.business.id, period, items }),
            })
            const json = await res.json().catch(() => ({}))
            if (!res.ok) {
                toast.error(t("sub.errInvoice"), { description: json.error })
                return
            }
            toast.success(t("sub.invoiceCreated", { number: json.invoice.number }), {
                description: t("sub.invoiceDescAddons"),
            })
            setQty({})
            setReload((n) => n + 1)
        } catch {
            toast.error(t("sub.errInvoice"), { description: t("sub.errConn") })
        } finally {
            setBusy(null)
        }
    }

    async function cancelSubscription() {
        if (!data) return
        setBusy("cancel")
        try {
            const res = await fetch("/api/me/subscription/cancel", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ businessId: data.business.id }),
            })
            const json = await res.json().catch(() => ({}))
            if (!res.ok) {
                toast.error(t("sub.errCancel"), { description: json.error })
                return
            }
            toast.success(t("sub.cancelSent", { number: json.invoice.number }), {
                description: t("sub.cancelDesc"),
            })
            setReload((n) => n + 1)
        } catch {
            toast.error(t("sub.errCancel"), { description: t("sub.errConn") })
        } finally {
            setBusy(null)
        }
    }

    if (loading) {
        return (
            <div className="flex-1 px-4 py-8 min-[901px]:px-8">
                <div className="h-9 w-64 animate-pulse rounded-lg bg-[#E4DFD2]" />
                <div className="mt-4 h-40 animate-pulse rounded-3xl bg-[#F1EEE5]" />
            </div>
        )
    }

    // Only show data that belongs to the currently selected business — switching
    // the picker keeps the previous payload until the new one arrives.
    const data = raw && raw.business.id === selected ? raw : null

    if (businesses.length === 0 || !data) {
        return (
            <AccountPageShell>
                <main className="w-full max-w-[900px] flex-1 pt-9 max-[900px]:px-1">
                    <PageHeader title={t("sub.title")} subtitle={t("sub.subtitle")} />
                    <div className="rounded-3xl border-[1.5px] border-[#DAD4C6] bg-[#FBFAF6] p-10 text-center">
                        <p className="text-[15px] text-[#5B6D6B]">
                            {businesses.length === 0
                                ? t("sub.noBusiness")
                                : t("sub.loadingSub")}
                        </p>
                        {businesses.length === 0 && (
                            <Link href="/become-shop" className={`${pickClass("sm")} mt-5`}>
                                {t("sub.createBusiness")}
                            </Link>
                        )}
                    </div>
                </main>
            </AccountPageShell>
        )
    }

    const { business, canManage, plan, subscription, plans, usage, invoices, pendingInvoice, addons, addonPurchases } = data
    const currentKey = subscription?.planKey ?? plan.key
    const isPaidPlan = plan.key !== "FREE"
    // Confirmed add-ons extend the plan's limits (they lapse on the free plan)
    const addonAllowance = addonPurchases.reduce<Record<string, number>>((acc, p) => {
        acc[p.limitKey] = (acc[p.limitKey] ?? 0) + p.unitQty * p.quantity
        return acc
    }, {})
    const effectiveLimitFor = (key: string) => {
        const base = limitOf(plan.limits, key as LimitKey)
        if (base === null || !isPaidPlan) return base
        return base + (addonAllowance[key] ?? 0)
    }
    const statusBadge: "ok" | "warn" | "mute" =
        subscription?.status === "ACTIVE" || subscription?.status === "TRIALING"
            ? "ok"
            : subscription?.status === "PAST_DUE"
              ? "warn"
              : "mute"

    return (
        <AccountPageShell>
            <main className="w-full max-w-[900px] flex-1 pt-9 max-[900px]:px-1">
                <PageHeader
                    title={t("sub.title")}
                    subtitle={
                        <>
                            {t("sub.subFor")} <b>{business.name}</b>.{" "}
                            {canManage ? t("sub.subOwners") : t("sub.subView")} {t("sub.subAmounts")}
                        </>
                    }
                />

                {businesses.length > 1 && (
                    <SettingsRow label={t("sub.business")} hint={t("sub.businessHint")}>
                        <div className="relative">
                            <select
                                value={selected}
                                onChange={(e) => setSelected(e.target.value)}
                                className={`${accountInputClass} cursor-pointer appearance-none pe-11`}
                                aria-label={t("sub.business")}
                            >
                                {businesses.map((b) => (
                                    <option key={b.id} value={b.id}>
                                        {b.name}
                                    </option>
                                ))}
                            </select>
                            <svg
                                className="pointer-events-none absolute end-5 top-1/2 -translate-y-1/2 text-[#5B6D6B]"
                                width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                                strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
                            >
                                <path d="m6 9 6 6 6-6" />
                            </svg>
                        </div>
                    </SettingsRow>
                )}

                <SettingsRow
                    label={t("sub.plan")}
                    hint={`${statusLine(data, t, lang)}${subscription ? ` ${t("sub.statusPrefix")} ${statusLabel(subscription.status, t)}.` : ""}`}
                    layout="stack"
                >
                    {pendingInvoice && (
                        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-[#E9C46A] bg-[#FFF7E6] px-4 py-3">
                            <Badge tone="warn">{t("sub.pendingBadge")}</Badge>
                            <p className="min-w-[220px] flex-1 text-sm leading-[1.5] text-[#7A4A00]">
                                {t("sub.invCol")} <b className="font-account-title">{pendingInvoice.number}</b>
                                {pendingInvoice.planName
                                    ? t("sub.pendingForPlan", { plan: pendingInvoice.planName })
                                    : pendingInvoice.kind === "ADD_ON"
                                      ? t("sub.pendingForAddons")
                                      : t("sub.pendingForCancel")}
                                {" — "}{fmt(pendingInvoice.amount)} {pendingInvoice.currency}
                                {pendingInvoice.dueAt ? t("sub.pendingDue", { date: date(pendingInvoice.dueAt, lang) }) : ""}
                                {t("sub.pendingTail")}
                            </p>
                        </div>
                    )}

                    <div className="mb-3 flex items-center gap-2">
                        <span className="text-[13px] font-bold text-[#5B6D6B]">{t("sub.billed")}</span>
                        <div className="inline-flex rounded-full border-[1.5px] border-[#0A2A30] p-[3px]">
                            {(["monthly", "yearly"] as const).map((p) => (
                                <button
                                    key={p}
                                    type="button"
                                    onClick={() => setPeriod(p)}
                                    className={`rounded-full px-[18px] py-1.5 text-sm font-bold capitalize transition ${
                                        period === p ? "bg-[#0A2A30] text-white" : "text-[#5B6D6B] hover:text-[#0A2A30]"
                                    }`}
                                >
                                    {p === "monthly" ? t("sub.monthly") : t("sub.yearly")}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="flex flex-wrap gap-3">
                        {plans.map((p) => {
                            const isCurrent = p.key === currentKey
                            const price = period === "yearly" ? p.priceYearly : p.priceMonthly
                            const eligible =
                                canManage && !pendingInvoice && !isCurrent && p.key !== "FREE" && price != null
                            return (
                                <PlanCard
                                    key={p.key}
                                    plan={p}
                                    current={isCurrent}
                                    period={period}
                                    action={
                                        eligible
                                            ? {
                                                  label: busy === p.key ? t("sub.sending") : t("sub.choose", { name: p.name }),
                                                  onClick: () => choosePlan(p.key),
                                                  disabled: busy !== null,
                                              }
                                            : undefined
                                    }
                                    t={t}
                                />
                            )
                        })}
                    </div>
                    {subscription && (
                        <div className="mt-3">
                            <Badge tone={statusBadge}>
                                {statusLabel(subscription.status, t)}
                            </Badge>
                        </div>
                    )}
                    <div className="mt-3.5 flex flex-wrap gap-2.5">
                        {canManage && subscription && !pendingInvoice && (
                            <button
                                type="button"
                                onClick={cancelSubscription}
                                disabled={busy !== null}
                                className="inline-flex h-10 items-center justify-center rounded-full border-[1.5px] border-[#DAD4C6] px-[18px] text-sm font-bold text-[#5B6D6B] transition hover:bg-[#F1EEE5] disabled:opacity-50"
                            >
                                {busy === "cancel" ? t("sub.sending") : t("sub.cancelSub")}
                            </button>
                        )}
                        {!canManage && (
                            <p className="text-sm text-[#5B6D6B]">{t("sub.askOwner", { business: business.name })}</p>
                        )}
                    </div>
                </SettingsRow>

                <SettingsRow
                    label={t("sub.addons")}
                    hint={t("sub.addonsHint", { plan: plan.name, period: t(period === "yearly" ? "sub.yearly" : "sub.monthly") })}
                    layout="stack"
                >
                    {addonPurchases.length > 0 && (
                        <div className="mb-4 flex flex-wrap gap-2">
                            {addonPurchases.map((p, i) => (
                                <Badge key={i} tone="ok">
                                    {p.quantity} × {p.name}
                                </Badge>
                            ))}
                        </div>
                    )}

                    {!isPaidPlan ? (
                        <p className="text-sm text-[#5B6D6B]">
                            {t("sub.needPaidPlan")}
                        </p>
                    ) : !canManage ? (
                        <p className="text-sm text-[#5B6D6B]">{t("sub.askOwnerAddons", { business: business.name })}</p>
                    ) : pendingInvoice ? (
                        <p className="text-sm text-[#5B6D6B]">{t("sub.waitPending")}</p>
                    ) : (
                        <>
                            <div className="flex flex-col gap-3">
                                {addons.map((a) => {
                                    const price = addonUnitPrice(a, plan.key, period)
                                    const q = qty[a.id] ?? 0
                                    return (
                                        <div
                                            key={a.id}
                                            className="flex flex-wrap items-center gap-3 rounded-2xl border-[1.5px] border-[#DAD4C6] bg-[#FBFAF6] px-4 py-3.5"
                                        >
                                            <div className="min-w-[200px] flex-1">
                                                <b className="text-[15px] text-[#0A2A30]">{a.name}</b>
                                                <div className="text-[13px] text-[#5B6D6B]">
                                                    {t("sub.perUnit", { qty: String(a.unitQty), label: t(LIMIT_LABEL_KEY[a.limitKey] ?? "sub.limit.products") })}
                                                    {a.description ? ` — ${a.description}` : ""}
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                {price === null ? (
                                                    <span className="text-[13px] font-bold text-[#5B6D6B]">{t("sub.priceOnRequest")}</span>
                                                ) : (
                                                    <span className="font-account-title text-[16px] font-semibold text-[#0A2A30]">
                                                        {fmt(price)} <span className="text-[12px] font-normal text-[#5B6D6B]">{t(period === "yearly" ? "sub.perYr" : "sub.perMo")}</span>
                                                    </span>
                                                )}
                                            </div>
                                            {price !== null && (
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        aria-label={t("sub.less", { name: a.name })}
                                                        disabled={q === 0}
                                                        onClick={() => setQty((s) => ({ ...s, [a.id]: Math.max(0, (s[a.id] ?? 0) - 1) }))}
                                                        className="flex h-9 w-9 items-center justify-center rounded-full border-[1.5px] border-[#0A2A30] text-lg font-bold text-[#0A2A30] transition hover:bg-[#F1EEE5] disabled:opacity-40"
                                                    >
                                                        −
                                                    </button>
                                                    <span className="w-8 text-center font-account-title text-[16px] font-semibold">{q}</span>
                                                    <button
                                                        type="button"
                                                        aria-label={t("sub.more", { name: a.name })}
                                                        disabled={q >= 99}
                                                        onClick={() => setQty((s) => ({ ...s, [a.id]: Math.min(99, (s[a.id] ?? 0) + 1) }))}
                                                        className="flex h-9 w-9 items-center justify-center rounded-full border-[1.5px] border-[#0A2A30] text-lg font-bold text-[#0A2A30] transition hover:bg-[#F1EEE5] disabled:opacity-40"
                                                    >
                                                        +
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    )
                                })}
                            </div>

                            {(() => {
                                const selected = addons
                                    .map((a) => ({ a, q: qty[a.id] ?? 0, price: addonUnitPrice(a, plan.key, period) }))
                                    .filter((x) => x.q > 0 && x.price !== null)
                                if (selected.length === 0) return null
                                const total = selected.reduce((s, x) => s + x.price! * x.q, 0)
                                return (
                                    <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-[#0A2A30] px-5 py-4 text-white">
                                        <div className="min-w-[200px] flex-1 text-sm">
                                            {selected.map((x) => `${x.q} × ${x.a.name}`).join(" · ")}
                                        </div>
                                        <div className="font-account-title text-lg font-semibold">
                                            {fmt(total)} <span className="text-[12px] font-normal text-[#CFE4E3]">{t(period === "yearly" ? "sub.perYear" : "sub.perMonth")}</span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={buyAddons}
                                            disabled={busy !== null}
                                            className={pickClass("sm", "!border-[#E9A23B] !bg-[#E9A23B] !text-[#0A2A30] hover:!bg-[#F0B25C]")}
                                        >
                                            {busy === "addons" ? t("sub.sending") : t("sub.getInvoice")}
                                        </button>
                                    </div>
                                )
                            })()}
                        </>
                    )}
                </SettingsRow>

                <SettingsRow label={t("sub.usage")} hint={t("sub.usageHint", { business: business.name, plan: plan.name })} layout="stack">
                    {USAGE_ROWS.map(({ key, labelKey }) => {
                        const limit = effectiveLimitFor(key)
                        const n = usage[key] ?? 0
                        const pct = limit === null || limit === 0 ? 0 : Math.min(100, Math.round((n / limit) * 100))
                        return (
                            <div key={key} className="mb-4 last:mb-0">
                                <div className="flex justify-between text-sm">
                                    <span>{t(labelKey)}</span>
                                    <span className="font-account-title text-[#5B6D6B]">
                                        {limit === null ? t("sub.usageNoLimit", { used: fmtCount(n) }) : t("sub.usageOf", { used: fmtCount(n), limit: fmtCount(limit) })}
                                    </span>
                                </div>
                                {limit !== null && (
                                    <div className="mt-1.5 h-2 rounded-full bg-[#E3DED0]">
                                        <div className="h-full rounded-full bg-[#0E4F57]" style={{ width: `${pct}%` }} />
                                    </div>
                                )}
                            </div>
                        )
                    })}
                </SettingsRow>

                <SettingsRow label={t("sub.paymentMethod")} hint={t("sub.paymentHint")}>
                    <div className="flex flex-wrap items-center gap-3.5 rounded-[18px] border-[1.5px] border-[#DAD4C6] bg-[#FBFAF6] px-4 py-3.5">
                        <span className="flex h-[30px] w-11 items-center justify-center rounded-md bg-[#0A2A30] text-[11px] font-bold text-[#7CC6CC]">
                            BANK
                        </span>
                        <span className="min-w-[160px] flex-1">
                            <b className="font-account-title">{t("sub.noMethod")}</b>
                            <div className="text-[13px] text-[#5B6D6B]">{t("sub.bankTransferNote")}</div>
                        </span>
                    </div>
                    <p className="mt-2.5 text-[13px] leading-[1.5] text-[#5B6D6B]">
                        {t("sub.transferPref")}
                    </p>
                </SettingsRow>

                <SettingsRow
                    label={t("sub.billingLabel")}
                    hint={t("sub.billingHint")}
                    layout="stack"
                >
                    <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                            <span className="mb-[7px] block text-sm font-bold">{t("sub.companyName")}</span>
                            <div className={`${accountInputClass} flex items-center bg-[#F7F5EF] text-[#2E4A4D]`}>
                                {business.legalName ?? business.name}
                            </div>
                        </div>
                        <div>
                            <span className="mb-[7px] block text-sm font-bold">{t("sub.invoicesTo")}</span>
                            <div className={`${accountInputClass} flex items-center bg-[#F7F5EF] text-[#2E4A4D]`}>
                                {business.billingEmail ?? "—"}
                            </div>
                        </div>
                        <div>
                            <span className="mb-[7px] block text-sm font-bold">{t("sub.mf")}</span>
                            <div className={`${accountInputClass} flex items-center bg-[#F7F5EF] font-account-title text-[#2E4A4D]`}>
                                {business.taxId ?? "—"}
                            </div>
                        </div>
                    </div>
                    <Link
                        href={`/businesses/${business.publicBusinessId}/profile`}
                        className="mt-3.5 inline-flex items-center gap-1.5 text-sm font-bold text-[#0E4F57] hover:underline"
                    >
                        {t("sub.editBilling")}
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                    </Link>
                </SettingsRow>

                <SettingsRow label={t("sub.history")} hint={t("sub.historyHint")} layout="stack">
                    <table className={accountTableClass}>
                        <thead>
                            <tr>
                                <th className={accountThClass}>{t("sub.invCol")}</th>
                                <th className={accountThClass}>{t("sub.dateCol")}</th>
                                <th className={accountThClass}>{t("sub.forCol")}</th>
                                <th className={`${accountThClass} text-right`}>{t("sub.ttcCol")}</th>
                                <th className={accountThClass}>{t("sub.statusCol")}</th>
                                <th className={`${accountThClass} text-right`}>{t("sub.docCol")}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {invoices.length === 0 && (
                                <tr>
                                    <td colSpan={6} className={`${accountTdClass} py-8 text-center text-[#5B6D6B]`}>
                                        {t("sub.noInvoices")}
                                    </td>
                                </tr>
                            )}
                            {invoices.map((i) => (
                                <tr key={i.publicId}>
                                    <td className={`${accountTdClass} font-account-title`}>{i.number}</td>
                                    <td className={accountTdClass}>{date(i.createdAt, lang)}</td>
                                    <td className={accountTdClass}>
                                        {i.kind === "CANCELLATION"
                                            ? t("sub.kindCancel")
                                            : i.kind === "ADD_ON"
                                              ? t("sub.kindAddons", { items: i.lines.map((l) => `${l.quantity}× ${l.name}`).join(", ") })
                                              : (i.planName ?? t("sub.kindPlanChange"))}
                                        {i.period === "yearly" && i.kind !== "CANCELLATION" ? t("sub.yearlySuffix") : ""}
                                    </td>
                                    <td className={`${accountTdClass} text-right font-account-title font-semibold`}>
                                        {fmt(i.amount)} {i.currency}
                                    </td>
                                    <td className={accountTdClass}>
                                        <Badge tone={INVOICE_BADGE[i.status]}>{t(i.status === "CONFIRMED" ? "sub.paid" : i.status === "PENDING" ? "sub.pendingStatus" : "sub.void")}</Badge>
                                    </td>
                                    <td className={`${accountTdClass} text-right`}>
                                        {i.status !== "VOID" && (
                                            <a
                                                href={`/api/me/invoices/${i.publicId}/pdf?businessId=${data.business.id}`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-1.5 text-[#0D9488] hover:underline"
                                            >
                                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                                    <path d="M14 2v6h6" />
                                                    <path d="M12 18v-6" />
                                                    <path d="m9 15 3 3 3-3" />
                                                </svg>
                                                {t("sub.download")}
                                            </a>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </SettingsRow>
            </main>
        </AccountPageShell>
    )
}

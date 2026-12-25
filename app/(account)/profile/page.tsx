"use client"
// app/(account)/profile/page.tsx
// Account · Profile — matches Account-Profile.dc.html.
// Photo, name, email, mobile, language (EN/FR/AR with RTL), price display, date & time.
// Persists through PATCH /api/profile (name, phone, locale, timezone, preferences).
import { useEffect, useState } from "react"
import { useSession } from "next-auth/react"
import { useToast } from "@/components/ui/Toast"
import AccountPageShell from "@/components/account/AccountPageShell"
import PageHeader from "@/components/account/PageHeader"
import SettingsRow from "@/components/account/SettingsRow"
import { InfoCard, InfoRow } from "@/components/account/InfoCard"
import SaveBar from "@/components/account/SaveBar"
import Badge from "@/components/account/Badge"
import { accountInputClass } from "@/components/account/fields"
import { formatMoneyExample } from "@/lib/money"
import { profileCompleteness } from "@/lib/account/profile-completeness"
import { useAccountLocale } from "@/lib/i18n/use-account-locale"

type Language = "en" | "fr" | "ar"
type PriceDisplay = "ttc" | "ht"

type ProfileData = {
    name: string | null
    email: string | null
    phone: string | null
    image: string | null
    locale: string | null
    timezone: string | null
    emailVerified: string | null
    lastLoginAt: string | null
    createdAt: string
    preferences: { priceDisplay?: string; dateFormat?: string } | null
}

const LANGS: { code: Language; label: string; native?: boolean }[] = [
    { code: "en", label: "English" },
    { code: "fr", label: "Français" },
    { code: "ar", label: "العربية", native: true },
]

const DATE_FORMATS = ["22/12/2026 · 24 h", "December 22, 2026 · 12 h", "22 déc. 2026 · 24 h"]
const TIMEZONES = ["Africa/Tunis", "Europe/Paris", "UTC"]

function applyLocale(code: Language) {
    try {
        localStorage.setItem("bayna-locale", code)
    } catch {
        // private mode: choice won't persist
    }
    document.cookie = `bayna_locale=${code}; path=/; max-age=31536000; samesite=lax`
    document.documentElement.lang = code
    document.documentElement.dir = code === "ar" ? "rtl" : "ltr"
}

export default function ProfilePage() {
    const { update } = useSession()
    const toast = useToast()
    const { t, lang } = useAccountLocale()

    const [data, setData] = useState<ProfileData | null>(null)
    const [businesses, setBusinesses] = useState<{ id: string; name: string; shopCount: number }[]>([])
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)

    // Editable fields
    const [name, setName] = useState("")
    const [phone, setPhone] = useState("")
    const [language, setLanguage] = useState<Language>("en")
    const [priceDisplay, setPriceDisplay] = useState<PriceDisplay>("ht")
    const [dateFormat, setDateFormat] = useState(DATE_FORMATS[0])
    const [timezone, setTimezone] = useState("Africa/Tunis")

    // Saved snapshot for dirty checking
    const [saved, setSaved] = useState({ name: "", phone: "", language: "en" as Language, priceDisplay: "ht" as PriceDisplay, dateFormat: DATE_FORMATS[0], timezone: "Africa/Tunis" })

    useEffect(() => {
        async function load() {
            try {
                const [profileRes, bizRes] = await Promise.all([fetch("/api/profile", { cache: "no-store" }), fetch("/api/me/businesses", { cache: "no-store" })])
                const profileJson = await profileRes.json()
                const bizJson = await bizRes.json()

                if (profileJson.user) {
                    const u = profileJson.user as ProfileData & { preferences?: { priceDisplay?: string; dateFormat?: string } | null }
                    const lang = (u.locale as Language) || "en"
                    const prefs = u.preferences ?? {}
                    const pd = prefs.priceDisplay === "ttc" ? "ttc" : "ht"
                    const df = DATE_FORMATS.includes(prefs.dateFormat ?? "") ? (prefs.dateFormat as string) : DATE_FORMATS[0]
                    const tz = TIMEZONES.includes(u.timezone ?? "") ? (u.timezone as string) : "Africa/Tunis"
                    const phoneLocal = (u.phone ?? "").replace(/^\+?216\s?/, "")

                    setData(u)
                    setName(u.name ?? "")
                    setPhone(phoneLocal)
                    setLanguage(lang)
                    setPriceDisplay(pd)
                    setDateFormat(df)
                    setTimezone(tz)
                    setSaved({ name: u.name ?? "", phone: phoneLocal, language: lang, priceDisplay: pd, dateFormat: df, timezone: tz })
                    applyLocale(lang)
                }
                if (Array.isArray(bizJson.businesses)) setBusinesses(bizJson.businesses)
            } catch {
                toast.error(t("profile.loadError"))
            } finally {
                setLoading(false)
            }
        }
        load()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const dirty =
        name !== saved.name ||
        phone !== saved.phone ||
        language !== saved.language ||
        priceDisplay !== saved.priceDisplay ||
        dateFormat !== saved.dateFormat ||
        timezone !== saved.timezone

    async function handleSave() {
        setSaving(true)
        try {
            const res = await fetch("/api/profile", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name,
                    phone: phone ? `+216${phone.replace(/\s/g, "")}` : null,
                    locale: language,
                    timezone,
                    preferences: { priceDisplay, dateFormat },
                }),
            })
            const json = await res.json()
            if (!res.ok) {
                toast.error(json.error || t("profile.saveError"))
                return
            }
            setSaved({ name, phone, language, priceDisplay, dateFormat, timezone })
            if (json.user) setData((d) => (d ? { ...d, ...json.user } : d))
            applyLocale(language)
            await update()
            toast.success(t("profile.saved"))
        } catch {
            toast.error(t("common.error"))
        } finally {
            setSaving(false)
        }
    }

    function handleDiscard() {
        setName(saved.name)
        setPhone(saved.phone)
        setLanguage(saved.language)
        setPriceDisplay(saved.priceDisplay)
        setDateFormat(saved.dateFormat)
        setTimezone(saved.timezone)
        applyLocale(saved.language)
    }

    function initials() {
        const source = (name.trim() || data?.email || "?").split(/[\s@]+/).filter(Boolean)
        return ((source[0]?.[0] ?? "?") + (source[1]?.[0] ?? "")).toUpperCase()
    }

    const completeness = profileCompleteness({
        name: data?.name ?? null,
        emailVerified: !!data?.emailVerified,
        phone: data?.phone ?? null,
        language: data?.locale ?? null,
        photoUrl: data?.image ?? null,
        twoFactorOn: false, // TODO: no 2FA backend yet
    })

    const money = formatMoneyExample()
    const dateLocale = lang === "ar" ? "ar-TN" : lang === "fr" ? "fr-TN" : "en-US"
    const memberSince = data?.createdAt ? new Date(data.createdAt).toLocaleDateString(dateLocale, { month: "long", year: "numeric" }) : "—"
    const lastLogin = data?.lastLoginAt ? new Date(data.lastLoginAt).toLocaleString(dateLocale, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—"

    if (loading) {
        return (
            <div className="flex-1 px-4 py-8 min-[901px]:px-8">
                <div className="h-9 w-56 animate-pulse rounded-lg bg-[#E4DFD2]" />
                <div className="mt-4 h-64 animate-pulse rounded-2xl bg-[#F1EEE5]" />
            </div>
        )
    }

    return (
        <AccountPageShell>
            <main className="w-full max-w-[900px] flex-1 pt-9 max-[900px]:px-1">
                <PageHeader
                    title={t("profile.title")}
                    subtitle={t("profile.subtitle")}
                />

                {/* Photo */}
                <SettingsRow label={t("profile.photo")} hint={t("profile.photoHint")}>
                    <div className="flex flex-wrap items-center gap-5">
                        {data?.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={data.image} alt="" className="h-[84px] w-[84px] rounded-full object-cover" />
                        ) : (
                            <span className="flex h-[84px] w-[84px] items-center justify-center rounded-full bg-[#DCEBEA] font-account-title text-[30px] font-bold text-[#0A3A41]">
                                {initials()}
                            </span>
                        )}
                        <div className="flex flex-wrap gap-2.5">
                            <button type="button" disabled title={t("common.comingSoon")} className="inline-flex h-10 items-center justify-center rounded-full border-[1.5px] border-[#0A2A30] px-[18px] text-sm font-bold text-[#0A2A30] opacity-50">
                                {t("profile.uploadPhoto")}
                            </button>
                            <button type="button" disabled title={t("common.comingSoon")} className="inline-flex h-10 items-center justify-center rounded-full border-[1.5px] border-[#DAD4C6] px-[18px] text-sm font-bold text-[#5B6D6B] opacity-60">
                                {t("profile.remove")}
                            </button>
                        </div>
                    </div>
                </SettingsRow>

                {/* Full name */}
                <SettingsRow label={t("profile.fullName")} hint={t("profile.fullNameHint")}>
                    <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={t("profile.namePlaceholder")}
                        autoComplete="name"
                        className={accountInputClass}
                    />
                </SettingsRow>

                {/* Email */}
                <SettingsRow label={t("profile.email")} hint={t("profile.emailHint")}>
                    <input type="email" value={data?.email ?? ""} readOnly aria-label={t("profile.email")} className={`${accountInputClass} bg-[#F7F5EF] text-[#5B6D6B]`} />
                    <div className="mt-2.5 flex items-center gap-2.5">
                        {data?.emailVerified ? (
                            <Badge tone="ok">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10" /></svg>
                                {t("profile.verified")}
                            </Badge>
                        ) : (
                            <Badge tone="warn">{t("profile.notVerified")}</Badge>
                        )}
                        <button type="button" disabled title={t("common.comingSoon")} className="text-[13.5px] font-bold text-[#8A9794]">
                            {t("profile.changeEmail")}
                        </button>
                    </div>
                </SettingsRow>

                {/* Mobile */}
                <SettingsRow label={t("profile.mobile")} hint={t("profile.mobileHint")}>
                    <div className="flex gap-2.5">
                        <span className="flex h-[54px] shrink-0 items-center gap-2 rounded-2xl border-[1.5px] border-[#CFC8B8] bg-[#FBFAF6] px-4 font-bold text-[#0A2A30]">
                            TN <span className="font-account-mono">+216</span>
                        </span>
                        <input
                            type="tel"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder={t("profile.mobilePlaceholder")}
                            inputMode="tel"
                            className={`${accountInputClass} min-w-0 flex-1`}
                        />
                    </div>
                    <div className="mt-2.5">
                        {data?.phone ? (
                            <Badge tone="ok">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10" /></svg>
                                {t("profile.verified")}
                            </Badge>
                        ) : (
                            <Badge tone="mute">{t("profile.notAdded")}</Badge>
                        )}
                    </div>
                </SettingsRow>

                {/* Language */}
                <SettingsRow label={t("profile.language")} hint={t("profile.languageHint")}>
                    <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label={t("profile.language")}>
                        {LANGS.map((l) => {
                            const active = language === l.code
                            return (
                                <button
                                    key={l.code}
                                    type="button"
                                    role="radio"
                                    aria-checked={active}
                                    onClick={() => {
                                        setLanguage(l.code)
                                        applyLocale(l.code)
                                    }}
                                    className={`rounded-full border-[1.5px] px-5 py-2.5 text-[15px] font-bold transition ${
                                        l.native ? "font-account-arabic" : ""
                                    } ${
                                        active
                                            ? "border-[#0E4F57] bg-[#DCEBEA] text-[#0A2A30]"
                                            : "border-[#DAD4C6] bg-[#FBFAF6] text-[#5B6D6B] hover:text-[#0A2A30]"
                                    }`}
                                >
                                    {l.label}
                                </button>
                            )
                        })}
                    </div>
                    <p className="mt-2.5 text-[13px] text-[#5B6D6B]">{t("profile.arNote")}</p>
                </SettingsRow>

                {/* Prices */}
                <SettingsRow label={t("profile.prices")} hint={t("profile.pricesHint")}>
                    <div className="inline-flex rounded-full border-[1.5px] border-[#0A2A30] bg-[#FBFAF6] p-[3px]" role="radiogroup" aria-label={t("profile.prices")}>
                        {(["ttc", "ht"] as const).map((v) => (
                            <button
                                key={v}
                                type="button"
                                role="radio"
                                aria-checked={priceDisplay === v}
                                onClick={() => setPriceDisplay(v)}
                                className={`rounded-full px-[18px] py-2 text-sm font-bold uppercase transition ${
                                    priceDisplay === v ? "bg-[#0A2A30] text-white" : "text-[#5B6D6B]"
                                }`}
                            >
                                {v}
                            </button>
                        ))}
                    </div>
                    <p className="mt-2.5 text-[13px] leading-relaxed text-[#5B6D6B]">
                        {t("profile.pricesExample", { ht: money.ht, ttc: money.ttc })}
                    </p>
                </SettingsRow>

                {/* Date and time */}
                <SettingsRow label={t("profile.dateTime")}>
                    <div className="flex flex-wrap gap-3">
                        <div className="relative min-w-[200px] flex-1">
                            <select value={dateFormat} onChange={(e) => setDateFormat(e.target.value)} className={`${accountInputClass} appearance-none pr-11`} aria-label={t("profile.dateFormat")}>
                                {DATE_FORMATS.map((f, i) => (
                                    <option key={f} value={f}>{t(`profile.datefmt${i}`)}</option>
                                ))}
                            </select>
                            <svg className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#5B6D6B]" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                        </div>
                        <div className="relative min-w-[200px] flex-1">
                            <select value={timezone} onChange={(e) => setTimezone(e.target.value)} className={`${accountInputClass} appearance-none pr-11`} aria-label={t("profile.timezone")}>
                                {TIMEZONES.map((t) => (
                                    <option key={t} value={t}>{t}</option>
                                ))}
                            </select>
                            <svg className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#5B6D6B]" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                        </div>
                    </div>
                </SettingsRow>

                <SaveBar dirty={dirty} saving={saving} onSave={handleSave} onDiscard={handleDiscard} />
            </main>

            {/* Right rail */}
            <aside className="flex w-full min-w-0 flex-1 basis-[320px] max-w-[440px] flex-col gap-5 pt-9 max-[900px]:max-w-none">
                <InfoCard title={t("profile.atAGlance")}>
                    <InfoRow label={t("profile.memberSince")}>{memberSince}</InfoRow>
                    <InfoRow label={t("profile.businesses")}>{businesses.length}</InfoRow>
                    <InfoRow label={businesses[0] ? t("profile.roleIn", { name: businesses[0].name }) : t("profile.role")}>{t("profile.owner")}</InfoRow>
                    <InfoRow label={t("profile.lastSignIn")}>{lastLogin}</InfoRow>
                </InfoCard>

                <InfoCard title={t("profile.completeness")}>
                    <div className="mb-1 h-2 rounded-full bg-[#E3DED0]">
                        <div className="h-2 rounded-full bg-[#0E4F57] transition-all" style={{ width: `${completeness.percent}%` }} />
                    </div>
                    <p className="mb-1.5 font-account-mono text-[12.5px] text-[#5B6D6B]">{t("profile.doneCount", { done: String(completeness.doneCount), total: String(completeness.total) })}</p>
                    {completeness.items.map((item) => (
                        <div key={item.key} className="flex items-start gap-3 border-t border-[#ECE7DA] py-2.5 text-[14.5px] leading-[1.45]">
                            <span
                                className={`flex h-[22px] w-[22px] flex-none items-center justify-center rounded-full text-[13px] font-bold ${
                                    item.done ? "bg-[#0E4F57] text-white" : item.pending ? "bg-[#FFF1D6] text-[#7A4A00]" : "bg-[#E8E4D8] text-[#5B6D6B]"
                                }`}
                                aria-hidden="true"
                            >
                                {item.done ? "✓" : "!"}
                            </span>
                            <span className="flex-1">{t(`profile.complete.${item.key}`)}</span>
                        </div>
                    ))}
                </InfoCard>

                <InfoCard title={t("profile.goodToKnow")} tone="amber">
                    <p className="text-sm leading-[1.6] text-[#2E4A4D]">
                        {t("profile.goodToKnowBody")}
                    </p>
                </InfoCard>
            </aside>
        </AccountPageShell>
    )
}

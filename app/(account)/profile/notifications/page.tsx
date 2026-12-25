"use client"
// app/(account)/profile/notifications/page.tsx
// Account · Notifications — matches Account-Notifications.dc.html.
// Event × channel matrix (in-app / email / SMS / WhatsApp), shops, quiet hours.
// TODO: notification preferences have no backend yet — state is local and saving
// shows a placeholder toast until an endpoint exists.
import { useEffect, useState } from "react"
import { useToast } from "@/components/ui/Toast"
import AccountPageShell from "@/components/account/AccountPageShell"
import PageHeader from "@/components/account/PageHeader"
import SettingsRow from "@/components/account/SettingsRow"
import { InfoCard, InfoRow } from "@/components/account/InfoCard"
import SaveBar from "@/components/account/SaveBar"
import Toggle from "@/components/account/Toggle"
import Badge from "@/components/account/Badge"
import { accountTableClass, accountThClass, accountTdClass } from "@/components/account/fields"
import { useAccountLocale } from "@/lib/i18n/use-account-locale"

type Channel = "inApp" | "email" | "sms" | "whatsapp"
type EventRow = { key: string; labelKey: string; hintKey?: string; channels: Record<Channel, boolean> }

const INITIAL_EVENTS: EventRow[] = [
    { key: "order-request", labelKey: "notif.ev.order-request", hintKey: "notif.ev.order-request.hint", channels: { inApp: true, email: true, sms: true, whatsapp: false } },
    { key: "order-cancelled", labelKey: "notif.ev.order-cancelled", channels: { inApp: true, email: true, sms: false, whatsapp: false } },
    { key: "stock-low", labelKey: "notif.ev.stock-low", hintKey: "notif.ev.stock-low.hint", channels: { inApp: true, email: true, sms: false, whatsapp: false } },
    { key: "invoice-overdue", labelKey: "notif.ev.invoice-overdue", hintKey: "notif.ev.invoice-overdue.hint", channels: { inApp: true, email: true, sms: false, whatsapp: false } },
    { key: "payment-received", labelKey: "notif.ev.payment-received", hintKey: "notif.ev.payment-received.hint", channels: { inApp: true, email: false, sms: false, whatsapp: false } },
    { key: "payment-unmatched", labelKey: "notif.ev.payment-unmatched", hintKey: "notif.ev.payment-unmatched.hint", channels: { inApp: true, email: true, sms: false, whatsapp: false } },
    { key: "invite-answered", labelKey: "notif.ev.invite-answered", channels: { inApp: true, email: true, sms: false, whatsapp: false } },
    { key: "weekly-summary", labelKey: "notif.ev.weekly-summary", hintKey: "notif.ev.weekly-summary.hint", channels: { inApp: false, email: true, sms: false, whatsapp: false } },
]

const CHANNELS: { key: Channel; labelKey: string }[] = [
    { key: "inApp", labelKey: "notif.ch.inApp" },
    { key: "email", labelKey: "notif.ch.email" },
    { key: "sms", labelKey: "notif.ch.sms" },
    { key: "whatsapp", labelKey: "notif.ch.whatsapp" },
]

type Shop = { id: string; name: string; status: string }

export default function NotificationsPage() {
    const toast = useToast()
    const { t } = useAccountLocale()
    const [events, setEvents] = useState(INITIAL_EVENTS)
    const [quietOn, setQuietOn] = useState(true)
    const [quietFrom, setQuietFrom] = useState("21:00")
    const [quietTo, setQuietTo] = useState("07:00")
    const [shops, setShops] = useState<Shop[]>([])
    const [email, setEmail] = useState("")
    const [phone, setPhone] = useState("")
    const [saving, setSaving] = useState(false)

    const [saved, setSaved] = useState({ events: INITIAL_EVENTS, quietOn: true, quietFrom: "21:00", quietTo: "07:00" })

    useEffect(() => {
        Promise.all([
            fetch("/api/profile", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
            fetch("/api/me/shops", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
        ])
            .then(([profile, shopsData]) => {
                if (profile?.user) {
                    setEmail(profile.user.email ?? "")
                    setPhone(profile.user.phone ?? "")
                }
                if (Array.isArray(shopsData?.shops)) setShops(shopsData.shops.filter((s: Shop) => s.status === "ACTIVE"))
            })
            .catch(() => {})
    }, [])

    const dirty = JSON.stringify(events) !== JSON.stringify(saved.events) || quietOn !== saved.quietOn || quietFrom !== saved.quietFrom || quietTo !== saved.quietTo

    function setChannel(eventKey: string, channel: Channel, value: boolean) {
        setEvents((prev) => prev.map((e) => (e.key === eventKey ? { ...e, channels: { ...e.channels, [channel]: value } } : e)))
    }

    async function handleSave() {
        // TODO: no notification-preferences endpoint exists yet. Persist
        // { events, quietHours } into user.preferences once the API lands.
        setSaving(true)
        try {
            await new Promise((r) => setTimeout(r, 400))
            setSaved({ events, quietOn, quietFrom, quietTo })
            toast.info(t("notif.notSaved"))
        } finally {
            setSaving(false)
        }
    }

    function handleDiscard() {
        setEvents(saved.events)
        setQuietOn(saved.quietOn)
        setQuietFrom(saved.quietFrom)
        setQuietTo(saved.quietTo)
    }

    const maskedPhone = phone ? phone.replace(/(\d{3})\d+(\d{3})$/, "$1 ••• $2") : t("notif.notAdded")

    return (
        <AccountPageShell>
            <main className="w-full max-w-[900px] flex-1 pt-9 max-[900px]:px-1">
                <PageHeader
                    title={t("notif.title")}
                    subtitle={t("notif.subtitle")}
                />

                {/* Alerts matrix */}
                <SettingsRow layout="stack" label={t("notif.alerts")} hint={t("notif.alertsHint")}>
                    <div className="overflow-x-auto">
                        <table className={accountTableClass}>
                            <thead>
                                <tr>
                                    <th className={accountThClass}>{t("notif.event")}</th>
                                    {CHANNELS.map((c) => (
                                        <th key={c.key} className={`${accountThClass} text-center`} style={{ width: 90 }}>{t(c.labelKey)}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {events.map((ev) => (
                                    <tr key={ev.key}>
                                        <td className={`${accountTdClass} pr-5`}>
                                            <b>{t(ev.labelKey)}</b>
                                            {ev.hintKey && <div className="text-[12.5px] text-[#5B6D6B]">{t(ev.hintKey)}</div>}
                                        </td>
                                        {CHANNELS.map((c) => (
                                            <td key={c.key} className={`${accountTdClass} text-center`} style={{ width: 90 }}>
                                                <Toggle
                                                    checked={ev.channels[c.key]}
                                                    onChange={(v) => setChannel(ev.key, c.key, v)}
                                                    label={`${t(ev.labelKey)} — ${t(c.labelKey)}`}
                                                />
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <p className="mt-2.5 text-[13px] text-[#5B6D6B]">
                        {t("notif.channelsHint")}
                    </p>
                </SettingsRow>

                {/* Shops */}
                <SettingsRow label={t("notif.shops")} hint={t("notif.shopsHint")}>
                    {shops.length === 0 ? (
                        <p className="text-sm text-[#8A9794]">{t("notif.noShops")}</p>
                    ) : (
                        <div className="flex flex-wrap gap-2.5">
                            {shops.map((s) => (
                                <Badge key={s.id} tone="ok" className="h-9 px-4 text-sm">
                                    {s.name}
                                </Badge>
                            ))}
                        </div>
                    )}
                </SettingsRow>

                {/* Quiet hours */}
                <div id="quiet-hours" className="scroll-mt-24">
                <SettingsRow label={t("notif.quiet")} hint={t("notif.quietHint")}>
                    <div className="flex flex-wrap items-center gap-3">
                        <Toggle checked={quietOn} onChange={setQuietOn} label={t("notif.quiet")} />
                        <input
                            type="time"
                            value={quietFrom}
                            onChange={(e) => setQuietFrom(e.target.value)}
                            disabled={!quietOn}
                            aria-label={t("notif.quietFrom")}
                            className="font-account-mono flex h-[46px] w-auto items-center rounded-2xl border-[1.5px] border-[#CFC8B8] bg-white px-4 text-base text-[#0A2A30] focus:border-[#0E4F57] focus:outline-none focus:ring-[3px] focus:ring-[#DCEBEA] disabled:bg-[#F7F5EF] disabled:text-[#8A9794]"
                        />
                        <span className="text-[#5B6D6B]">{t("notif.to")}</span>
                        <input
                            type="time"
                            value={quietTo}
                            onChange={(e) => setQuietTo(e.target.value)}
                            disabled={!quietOn}
                            aria-label={t("notif.quietTo")}
                            className="font-account-mono flex h-[46px] w-auto items-center rounded-2xl border-[1.5px] border-[#CFC8B8] bg-white px-4 text-base text-[#0A2A30] focus:border-[#0E4F57] focus:outline-none focus:ring-[3px] focus:ring-[#DCEBEA] disabled:bg-[#F7F5EF] disabled:text-[#8A9794]"
                        />
                    </div>
                </SettingsRow>
                </div>

                <SaveBar dirty={dirty} saving={saving} onSave={handleSave} onDiscard={handleDiscard} />
            </main>

            {/* Right rail */}
            <aside className="flex w-full min-w-0 flex-1 basis-[320px] max-w-[440px] flex-col gap-5 pt-9 max-[900px]:max-w-none">
                <InfoCard title={t("notif.destTitle")}>
                    <InfoRow label={t("notif.ch.email")}>{email || "—"}</InfoRow>
                    <InfoRow label={t("notif.ch.sms")}>{maskedPhone}</InfoRow>
                    <InfoRow label={t("notif.ch.inApp")}>{t("notif.destApp")}</InfoRow>
                </InfoCard>

                <InfoCard title={t("notif.neverMuted")} tone="amber">
                    <p className="text-sm leading-[1.6] text-[#2E4A4D]">
                        {t("notif.neverMutedBody")}
                    </p>
                </InfoCard>

                <InfoCard title={t("notif.quietTitle")}>
                    <p className="mb-2 text-sm leading-[1.55] text-[#2E4A4D]">
                        {quietOn
                            ? t("notif.quietBody", { from: quietFrom, to: quietTo })
                            : t("notif.quietBodyOff")}
                    </p>
                    <a href="#quiet-hours" className="text-sm font-bold text-[#0E4F57] hover:underline">
                        {t("notif.changeHours")}
                    </a>
                </InfoCard>
            </aside>
        </AccountPageShell>
    )
}

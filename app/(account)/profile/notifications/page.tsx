"use client"
// app/(account)/profile/notifications/page.tsx
// Account · Notifications: which kinds of messages reach the bell. Only kinds Bayna really sends are listed
// (lib/notifications/preferences.ts); notify() leaves out the people who switched one off.
import { useEffect, useState } from "react"
import { useToast } from "@/components/ui/Toast"
import AccountPageShell from "@/components/account/AccountPageShell"
import PageHeader from "@/components/account/PageHeader"
import SettingsRow from "@/components/account/SettingsRow"
import { InfoCard } from "@/components/account/InfoCard"
import SaveBar from "@/components/account/SaveBar"
import Toggle from "@/components/account/Toggle"
import { NOTIFICATION_GROUPS, mutedGroups, type NotificationGroupKey } from "@/lib/notifications/preferences"
import { useAccountLocale } from "@/lib/i18n/use-account-locale"

const sameList = (a: string[], b: string[]) => [...a].sort().join() === [...b].sort().join()

export default function NotificationsPage() {
    const toast = useToast()
    const { t } = useAccountLocale()
    const [muted, setMuted] = useState<NotificationGroupKey[] | null>(null)
    const [saved, setSaved] = useState<NotificationGroupKey[]>([])
    const [hasShop, setHasShop] = useState(false)
    const [failed, setFailed] = useState(false)
    const [saving, setSaving] = useState(false)

    useEffect(() => {
        const get = (url: string) => fetch(url, { cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(url))))
        Promise.all([get("/api/profile"), get("/api/me/shops"), get("/api/me/businesses")])
            .then(([profile, shops, businesses]) => {
                const list = mutedGroups(profile.user?.preferences)
                setHasShop((shops.shops?.length ?? 0) + (businesses.businesses?.length ?? 0) > 0)
                setSaved(list)
                setMuted(list)
            })
            .catch(() => setFailed(true))
    }, [])

    async function handleSave() {
        if (!muted) return
        setSaving(true)
        try {
            const res = await fetch("/api/profile", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ preferences: { mutedNotifications: muted } }),
            })
            if (!res.ok) throw new Error()
            setSaved(muted)
            toast.success(t("notif.saved"))
        } catch {
            toast.error(t("notif.saveError"))
        } finally {
            setSaving(false)
        }
    }

    const rows = (area: "buyer" | "shop") => (
        <ul className="divide-y divide-[#EAE5D8]">
            {NOTIFICATION_GROUPS.filter((g) => g.area === area).map(({ key }) => (
                <li key={key} className="flex items-center gap-4 py-3.5 first:pt-0 last:pb-0">
                    <span className="min-w-0 flex-1">
                        <b className="block text-[15px]">{t(`notif.ev.${key}`)}</b>
                        <span className="text-[13px] text-[#5B6D6B]">{t(`notif.ev.${key}.hint`)}</span>
                    </span>
                    <Toggle
                        checked={!muted?.includes(key)}
                        disabled={!muted}
                        onChange={(on) => setMuted((m) => (m ? (on ? m.filter((k) => k !== key) : [...m, key]) : m))}
                        label={t(`notif.ev.${key}`)}
                    />
                </li>
            ))}
        </ul>
    )

    return (
        <AccountPageShell>
            <div className="min-w-0">
                <PageHeader title={t("notif.title")} subtitle={t("notif.subtitle")} />

                {failed ? (
                    <p role="alert" className="border-t border-[#DAD4C6] py-6 text-sm text-[#A3231B]">
                        {t("notif.loadError")}
                    </p>
                ) : (
                    <>
                        <SettingsRow label={t("notif.alerts")} hint={t("notif.alertsHint")}>
                            {rows("buyer")}
                        </SettingsRow>
                        {hasShop && (
                            <SettingsRow label={t("notif.shops")} hint={t("notif.shopsHint")}>
                                {rows("shop")}
                            </SettingsRow>
                        )}
                    </>
                )}

                <SaveBar dirty={!!muted && !sameList(muted, saved)} saving={saving} onSave={handleSave} onDiscard={() => setMuted(saved)} />
            </div>

            {/* Right rail */}
            <aside className="flex min-w-0 flex-col gap-5">
                <InfoCard title={t("notif.destTitle")}>
                    <p className="text-sm leading-[1.6] text-[#2E4A4D]">{t("notif.destApp")}</p>
                    <p className="mt-2 text-sm leading-[1.6] text-[#5B6D6B]">{t("notif.destLater")}</p>
                </InfoCard>
                <InfoCard title={t("notif.neverMuted")} tone="amber">
                    <p className="text-sm leading-[1.6] text-[#2E4A4D]">{t("notif.neverMutedBody")}</p>
                </InfoCard>
            </aside>
        </AccountPageShell>
    )
}

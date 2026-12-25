"use client"
// app/(account)/profile/security/page.tsx
// Account · Security — matches Account-Security.dc.html.
// Password change (real API), sign-in methods, two-step verification (placeholder),
// signed-in devices (real sessions API), delete account (real API + blockers).
import { useEffect, useState } from "react"
import { useToast } from "@/components/ui/Toast"
import { useConfirm } from "@/components/ui/ConfirmDialog"
import AccountPageShell from "@/components/account/AccountPageShell"
import PageHeader from "@/components/account/PageHeader"
import SettingsRow from "@/components/account/SettingsRow"
import { InfoCard, InfoRow } from "@/components/account/InfoCard"
import Badge from "@/components/account/Badge"
import DeleteAccountRow from "@/components/account/DeleteAccountRow"
import { pickClass } from "@/components/account/PickButton"
import { accountInputClass, accountTableClass, accountThClass, accountTdClass } from "@/components/account/fields"
import { timeAgo } from "@/lib/shared/time-ago"
import { useAccountLocale } from "@/lib/i18n/use-account-locale"

type SessionRow = {
    id: string
    deviceLabel: string
    userAgent: string | null
    ip: string | null
    createdAt: string
    lastActiveAt: string
    isCurrent: boolean
}

export default function SecurityPage() {
    const toast = useToast()
    const confirm = useConfirm()
    const t = useAccountLocale().t

    const [sessions, setSessions] = useState<SessionRow[]>([])
    const [sessionsLoading, setSessionsLoading] = useState(true)

    // Password change
    const [pwOpen, setPwOpen] = useState(false)
    const [currentPassword, setCurrentPassword] = useState("")
    const [newPassword, setNewPassword] = useState("")
    const [confirmPassword, setConfirmPassword] = useState("")
    const [pwBusy, setPwBusy] = useState(false)
    const [pwError, setPwError] = useState("")

    useEffect(() => {
        async function load() {
            try {
                const res = await fetch("/api/profile/sessions", { cache: "no-store" })
                const data = await res.json()
                if (data.sessions) setSessions(data.sessions)
            } catch {
                // sessions are nice-to-have; the page still works without them
            } finally {
                setSessionsLoading(false)
            }
        }
        load()
    }, [])

    async function changePassword(e: React.FormEvent) {
        e.preventDefault()
        setPwError("")
        if (newPassword !== confirmPassword) {
            setPwError(t("sec.errMismatch"))
            return
        }
        setPwBusy(true)
        try {
            const res = await fetch("/api/profile/password", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ currentPassword, newPassword }),
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) {
                setPwError(data.error || t("sec.errChange"))
                return
            }
            toast.success(t("sec.changed"))
            setPwOpen(false)
            setCurrentPassword("")
            setNewPassword("")
            setConfirmPassword("")
        } catch {
            setPwError(t("sec.errChange"))
        } finally {
            setPwBusy(false)
        }
    }

    async function revokeOthers() {
        const ok = await confirm({
            title: t("sec.revokeTitle"),
            message: t("sec.revokeMessage"),
            confirmLabel: t("sec.revokeConfirm"),
        })
        if (!ok) return
        try {
            await fetch("/api/profile/sessions/revoke-others", { method: "POST" })
            const res = await fetch("/api/profile/sessions", { cache: "no-store" })
            const data = await res.json()
            if (data.sessions) setSessions(data.sessions)
            toast.success(t("sec.revokeDone"))
        } catch {
            toast.error(t("sec.revokeError"))
        }
    }

    async function revokeSession(id: string) {
        // TODO: /api/profile/sessions only supports revoke-others; add a per-session
        // revoke endpoint (DELETE /api/profile/sessions/[id]) to wire this button.
        toast.info(t("sec.revokeSoon"))
        void id
    }

    const othersCount = sessions.filter((s) => !s.isCurrent).length

    return (
        <AccountPageShell>
            <main className="w-full max-w-[900px] flex-1 pt-9 max-[900px]:px-1">
                <PageHeader
                    title={t("sec.title")}
                    subtitle={t("sec.subtitle")}
                />

                {/* Password */}
                <SettingsRow label={t("sec.password")} hint={t("sec.passwordHint")}>
                    <div className="flex flex-wrap items-center gap-3.5">
                        <span className="font-account-mono text-lg tracking-[0.2em] text-[#0A2A30]" aria-label={t("sec.passwordHidden")}>
                            ••••••••••
                        </span>
                        <button type="button" onClick={() => setPwOpen((v) => !v)} className={pickClass("sm")} aria-expanded={pwOpen}>
                            {pwOpen ? t("sec.close") : t("sec.changePassword")}
                        </button>
                    </div>
                    {pwOpen && (
                        <form onSubmit={changePassword} className="mt-4 max-w-md space-y-3">
                            <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder={t("sec.currentPassword")} autoComplete="current-password" className={accountInputClass} />
                            <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder={t("sec.newPassword")} autoComplete="new-password" className={accountInputClass} />
                            <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder={t("sec.confirmPassword")} autoComplete="new-password" className={accountInputClass} />
                            {pwError && <p className="text-sm text-[#A3231B]">{pwError}</p>}
                            <button type="submit" disabled={pwBusy || !currentPassword || !newPassword} className={pickClass("main", "h-10 px-[18px] text-sm")}>
                                {pwBusy ? `${t("common.saving")}…` : t("sec.savePassword")}
                            </button>
                        </form>
                    )}
                </SettingsRow>

                {/* Sign-in methods */}
                <SettingsRow label={t("sec.methods")} hint={t("sec.methodsHint")}>
                    <div className="flex flex-col gap-3 text-[15px]">
                        <div className="flex items-center justify-between gap-2.5">
                            <span className="flex items-center gap-2.5">
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5B6D6B" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 8l7.89 5.26a2 2 0 0 0 2.22 0L21 8M5 19h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2z" /></svg>
                                <b>{t("sec.emailPassword")}</b>
                            </span>
                            <Badge tone="ok">{t("sec.on")}</Badge>
                        </div>
                    </div>
                </SettingsRow>

                {/* Two-step verification — no backend yet, UI is a placeholder */}
                <SettingsRow
                    label={t("sec.twoStep")}
                    hint={t("sec.twoStepHint")}
                >
                    <div className="overflow-hidden rounded-[20px] border-[1.5px] border-[#DAD4C6] bg-[#FBFAF6]">
                        <div className="flex flex-wrap items-center gap-3.5 px-[18px] py-4">
                            <span className="min-w-[180px] flex-1">
                                <b className="block text-[15px]">{t("sec.smsCode")}</b>
                                <span className="text-[13px] text-[#5B6D6B]">{t("sec.smsCodeSub")}</span>
                            </span>
                            <Badge tone="mute">{t("sec.off")}</Badge>
                            <button type="button" disabled title={t("common.comingSoon")} className={`${pickClass("sm")} opacity-50`}>{t("sec.setUp")}</button>
                        </div>
                        <div className="flex flex-wrap items-center gap-3.5 border-t border-[#DAD4C6] px-[18px] py-4">
                            <span className="min-w-[180px] flex-1">
                                <b className="block text-[15px]">{t("sec.authenticator")}</b>
                                <span className="text-[13px] text-[#5B6D6B]">{t("sec.authenticatorSub")}</span>
                            </span>
                            <button type="button" disabled title={t("common.comingSoon")} className={`${pickClass("sm")} opacity-50`}>{t("sec.setUp")}</button>
                        </div>
                        <div className="flex flex-wrap items-center gap-3.5 border-t border-[#DAD4C6] px-[18px] py-4">
                            <span className="min-w-[180px] flex-1">
                                <b className="block text-[15px]">{t("sec.recoveryCodes")}</b>
                                <span className="text-[13px] text-[#5B6D6B]">{t("sec.recoveryCodesSub")}</span>
                            </span>
                            <button type="button" disabled title={t("common.comingSoon")} className={`${pickClass("sm")} opacity-50`}>{t("sec.viewCodes")}</button>
                        </div>
                    </div>
                    {/* TODO: two-step verification has no backend yet — these controls are placeholders. */}
                </SettingsRow>

                {/* Signed-in devices */}
                <SettingsRow layout="stack" label={t("sec.signedInWhere")} hint={t("sec.signedInHint")}>
                    {sessionsLoading ? (
                        <p className="text-sm text-[#8A9794]">{t("sec.loadingDevices")}</p>
                    ) : sessions.length === 0 ? (
                        <p className="text-sm text-[#8A9794]">{t("sec.noSessions")}</p>
                    ) : (
                        <>
                            <div className="overflow-x-auto">
                                <table className={accountTableClass}>
                                    <thead>
                                        <tr>
                                            <th className={accountThClass}>{t("sec.device")}</th>
                                            <th className={accountThClass}>{t("sec.place")}</th>
                                            <th className={accountThClass}>{t("sec.lastActive")}</th>
                                            <th className={accountThClass}></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {sessions.map((s) => (
                                            <tr key={s.id}>
                                                <td className={accountTdClass}>
                                                    <b>{s.isCurrent ? t("sec.thisDevice") : s.deviceLabel}</b>
                                                    {s.userAgent && <div className="text-[12.5px] text-[#5B6D6B]">{s.userAgent}</div>}
                                                </td>
                                                <td className={accountTdClass}>{s.ip ?? "—"}</td>
                                                <td className={accountTdClass}>
                                                    {s.isCurrent ? <Badge tone="ok">{t("sec.thisDevice")}</Badge> : timeAgo(s.lastActiveAt)}
                                                </td>
                                                <td className={`${accountTdClass} text-right`}>
                                                    {!s.isCurrent && (
                                                        <button type="button" onClick={() => void revokeSession(s.id)} className="font-bold text-[#A3231B] hover:underline">
                                                            {t("menu.signOut")}
                                                        </button>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            {othersCount > 0 && (
                                <div className="mt-3.5">
                                    <button type="button" onClick={() => void revokeOthers()} className={pickClass("sm")}>
                                        {t("sec.revokeConfirm")}
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                </SettingsRow>

                {/* Delete account */}
                <SettingsRow
                    label={t("sec.deleteAccount")}
                    hint={t("sec.deleteHint")}
                >
                    <DeleteAccountRow />
                </SettingsRow>
            </main>

            {/* Right rail */}
            <aside className="flex w-full min-w-0 flex-1 basis-[320px] max-w-[440px] flex-col gap-5 pt-9 max-[900px]:max-w-none">
                <InfoCard title={t("sec.checkup")}>
                    <p className="mb-1 font-account-mono text-[12.5px] text-[#5B6D6B]">{t("sec.checkupCount")}</p>
                    <CheckItem done>{t("sec.check.strongPw")}</CheckItem>
                    <CheckItem done={false} pending>{t("sec.check.twoStep")}</CheckItem>
                    <CheckItem done={false} pending>{t("sec.check.recovery")}</CheckItem>
                    <CheckItem done={false} pending>{t("sec.check.authenticator")}</CheckItem>
                </InfoCard>

                <InfoCard title={t("sec.recent")}>
                    {sessionsLoading ? (
                        <p className="text-sm text-[#8A9794]">{t("common.loading")}</p>
                    ) : sessions.length === 0 ? (
                        <p className="text-sm text-[#8A9794]">{t("sec.noSignins")}</p>
                    ) : (
                        sessions.slice(0, 4).map((s) => (
                            <InfoRow key={s.id} label={s.isCurrent ? t("sec.thisDevice") : timeAgo(s.lastActiveAt)}>
                                {s.ip ?? s.deviceLabel}
                            </InfoRow>
                        ))
                    )}
                    {othersCount > 0 && (
                        <p className="mt-2.5 text-[13px] font-semibold text-[#A3231B]">
                            {t("sec.unknownDevice")}
                        </p>
                    )}
                </InfoCard>
            </aside>
        </AccountPageShell>
    )
}

function CheckItem({ done, pending, children }: { done: boolean; pending?: boolean; children: React.ReactNode }) {
    return (
        <div className="flex items-start gap-3 border-t border-[#ECE7DA] py-2.5 text-[14.5px] leading-[1.45]">
            <span
                className={`flex h-[22px] w-[22px] flex-none items-center justify-center rounded-full text-[13px] font-bold ${
                    done ? "bg-[#0E4F57] text-white" : pending ? "bg-[#FFF1D6] text-[#7A4A00]" : "bg-[#E8E4D8] text-[#5B6D6B]"
                }`}
                aria-hidden="true"
            >
                {done ? "✓" : "!"}
            </span>
            <span className="flex-1">{children}</span>
        </div>
    )
}

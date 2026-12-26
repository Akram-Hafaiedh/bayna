"use client"
// components/account/TwoStep.tsx
// Two-step verification on the Security page: set it up (password, QR code, first code, recovery codes), get new
// recovery codes, or turn it off. The API is /api/profile/two-factor.
import { useState } from "react"
import { useToast } from "@/components/ui/Toast"
import Badge from "@/components/account/Badge"
import { pickClass } from "@/components/account/PickButton"
import { accountInputClass } from "@/components/account/fields"
import { useAccountLocale } from "@/lib/i18n/use-account-locale"

export type TwoStepState = { enabled: boolean; enabledAt: string | null; recoveryLeft: number }

type View =
    | { at: "idle" }
    | { at: "password" }
    | { at: "scan"; secret: string; qr: { size: number; path: string } }
    | { at: "codes"; codes: string[] }
    | { at: "off" }
    | { at: "renew" }

const KNOWN = ["wrong_password", "wrong_code", "start_again", "no_password"]
const rowClass = "flex flex-wrap items-center gap-3.5 px-[18px] py-4"

export default function TwoStep({ state, onChange, day }: { state: TwoStepState | null; onChange: (s: TwoStepState) => void; day: (iso: string) => string }) {
    const { t } = useAccountLocale()
    const toast = useToast()
    const [view, setView] = useState<View>({ at: "idle" })
    const [password, setPassword] = useState("")
    const [code, setCode] = useState("")
    const [error, setError] = useState("")
    const [busy, setBusy] = useState(false)

    function go(next: View) {
        setPassword("")
        setCode("")
        setError("")
        setView(next)
    }

    /** Send it; the answer, or null after showing what went wrong. */
    async function send(path: string, method: "POST" | "DELETE", body: object): Promise<Record<string, unknown> | null> {
        setBusy(true)
        setError("")
        try {
            const res = await fetch(`/api/profile/two-factor${path}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
            const data = await res.json().catch(() => ({}))
            if (res.ok) return data
            setCode("")
            setError(res.status === 429 ? t("sec.err.too_many") : KNOWN.includes(data.code) ? t(`sec.err.${data.code}`) : t("common.error"))
        } catch {
            setError(t("common.error"))
        } finally {
            setBusy(false)
        }
        return null
    }

    async function submit(e: React.FormEvent) {
        e.preventDefault()
        if (view.at === "password") {
            const d = await send("", "POST", { password })
            if (d) go({ at: "scan", secret: d.secret as string, qr: d.qr as { size: number; path: string } })
        } else if (view.at === "scan" || view.at === "renew") {
            const first = view.at === "scan"
            const d = await send(first ? "/confirm" : "/recovery-codes", "POST", first ? { code } : { password, code })
            if (!d) return
            const codes = d.recoveryCodes as string[]
            onChange({ enabled: true, enabledAt: first ? new Date().toISOString() : state?.enabledAt ?? null, recoveryLeft: codes.length })
            if (first) toast.success(t("sec.nowOn"))
            go({ at: "codes", codes })
        } else if (view.at === "off") {
            if (!(await send("", "DELETE", { password, code }))) return
            onChange({ enabled: false, enabledAt: null, recoveryLeft: 0 })
            toast.success(t("sec.nowOff"))
            go({ at: "idle" })
        }
    }

    async function copy(codes: string[]) {
        try {
            await navigator.clipboard.writeText(codes.join("\n"))
            toast.success(t("sec.copied"))
        } catch {
            toast.error(t("common.error"))
        }
    }

    function download(codes: string[]) {
        const url = URL.createObjectURL(new Blob([`Bayna\n\n${codes.join("\r\n")}\r\n`], { type: "text/plain" }))
        const a = document.createElement("a")
        a.href = url
        a.download = "bayna-recovery-codes.txt"
        a.click()
        URL.revokeObjectURL(url)
    }

    const passwordField = (
        <input
            type="password"
            required
            autoFocus
            autoComplete="current-password"
            aria-label={t("sec.currentPassword")}
            placeholder={t("sec.currentPassword")}
            className={accountInputClass}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
        />
    )
    const codeField = (label: string, digitsOnly: boolean) => (
        <input
            type="text"
            required
            dir="ltr"
            autoFocus={digitsOnly}
            autoComplete="one-time-code"
            inputMode={digitsOnly ? "numeric" : "text"}
            maxLength={digitsOnly ? 7 : 20}
            aria-label={label}
            placeholder={label}
            className={`${accountInputClass} rtl:text-right`}
            value={code}
            onChange={(e) => setCode(e.target.value)}
        />
    )
    const actions = (label: string, danger = false) => (
        <>
            {error && (
                <p role="alert" className="text-sm text-[#A3231B]">
                    {error}
                </p>
            )}
            <div className="flex flex-wrap gap-2.5">
                <button type="submit" disabled={busy} className={danger ? pickClass("danger") : pickClass("main", "!h-10 !px-[18px] !text-sm")}>
                    {label}
                </button>
                <button type="button" onClick={() => go({ at: "idle" })} className={pickClass("sm")}>
                    {t("common.cancel")}
                </button>
            </div>
        </>
    )

    if (!state) return <p className="text-sm text-[#8A9794]">{t("common.loading")}</p>

    return (
        <div className="overflow-hidden rounded-[20px] border-[1.5px] border-[#DAD4C6] bg-[#FBFAF6]">
            <div className={rowClass}>
                <span className="min-w-[180px] flex-1">
                    <b className="block text-[15px]">{t("sec.authenticator")}</b>
                    <span className="text-[13px] text-[#5B6D6B]">
                        {state.enabled && state.enabledAt ? t("sec.onSince", { date: day(state.enabledAt) }) : t("sec.authenticatorSub")}
                    </span>
                </span>
                <Badge tone={state.enabled ? "ok" : "mute"}>{t(state.enabled ? "sec.on" : "sec.off")}</Badge>
                {view.at === "idle" && (
                    <button type="button" onClick={() => go({ at: state.enabled ? "off" : "password" })} className={pickClass(state.enabled ? "danger" : "sm")}>
                        {t(state.enabled ? "sec.turnOff" : "sec.setUp")}
                    </button>
                )}
            </div>

            {state.enabled && (
                <div className={`${rowClass} border-t border-[#DAD4C6]`}>
                    <span className="min-w-[180px] flex-1">
                        <b className="block text-[15px]">{t("sec.recoveryCodes")}</b>
                        <span className="text-[13px] text-[#5B6D6B]">{t("sec.recoveryCodesSub", { left: String(state.recoveryLeft) })}</span>
                    </span>
                    {view.at === "idle" && (
                        <button type="button" onClick={() => go({ at: "renew" })} className={pickClass("sm")}>
                            {t("sec.newCodes")}
                        </button>
                    )}
                </div>
            )}

            {view.at === "codes" ? (
                <div className="border-t border-[#DAD4C6] bg-white px-[18px] py-5">
                    <b className="block text-[15px]">{t("sec.saveCodes")}</b>
                    <p className="mt-1 text-[13.5px] leading-relaxed text-[#5B6D6B]">{t("sec.saveCodesHint")}</p>
                    <ul dir="ltr" className="my-4 grid grid-cols-1 gap-x-6 gap-y-1.5 rounded-2xl bg-[#F7F5EF] px-5 py-4 font-account-mono text-[14.5px] min-[420px]:grid-cols-2">
                        {view.codes.map((c) => (
                            <li key={c}>{c}</li>
                        ))}
                    </ul>
                    <div className="flex flex-wrap gap-2.5">
                        <button type="button" onClick={() => void copy(view.codes)} className={pickClass("sm")}>
                            {t("sec.copyCodes")}
                        </button>
                        <button type="button" onClick={() => download(view.codes)} className={pickClass("sm")}>
                            {t("sec.downloadCodes")}
                        </button>
                        <button type="button" onClick={() => go({ at: "idle" })} className={pickClass("main", "!h-10 !px-[18px] !text-sm")}>
                            {t("sec.codesSaved")}
                        </button>
                    </div>
                </div>
            ) : view.at !== "idle" ? (
                <form onSubmit={submit} className="space-y-3 border-t border-[#DAD4C6] bg-white px-[18px] py-5">
                    {view.at === "password" && (
                        <>
                            <p className="text-[13.5px] text-[#5B6D6B]">{t("sec.passwordFirst")}</p>
                            {passwordField}
                            {actions(t("sec.continue"))}
                        </>
                    )}
                    {view.at === "scan" && (
                        <>
                            <b className="block text-[15px]">{t("sec.step1")}</b>
                            <p className="text-[13.5px] leading-relaxed text-[#5B6D6B]">{t("sec.step1Hint")}</p>
                            {/* White margin of four squares: scanners need it */}
                            <svg
                                role="img"
                                aria-label={t("sec.qrAlt")}
                                viewBox={`-4 -4 ${view.qr.size + 8} ${view.qr.size + 8}`}
                                shapeRendering="crispEdges"
                                className="h-[200px] w-[200px] rounded-2xl border border-[#DAD4C6] bg-white"
                            >
                                <path d={view.qr.path} fill="#000" />
                            </svg>
                            <p className="text-[13.5px] text-[#5B6D6B]">
                                {t("sec.manualKey")}
                                <span dir="ltr" className="mt-1 block select-all break-words font-account-mono text-[14px] text-[#0A2A30] rtl:text-right">
                                    {view.secret.match(/.{1,4}/g)?.join(" ")}
                                </span>
                            </p>
                            <b className="block pt-2 text-[15px]">{t("sec.step2")}</b>
                            {codeField(t("sec.code"), true)}
                            {actions(t("sec.turnOn"))}
                        </>
                    )}
                    {(view.at === "off" || view.at === "renew") && (
                        <>
                            <p className="text-[13.5px] text-[#5B6D6B]">{t(view.at === "off" ? "sec.turnOffHint" : "sec.newCodesHint")}</p>
                            {passwordField}
                            {codeField(t("sec.codeOrRecovery"), false)}
                            {actions(t(view.at === "off" ? "sec.turnOff" : "sec.newCodes"), view.at === "off")}
                        </>
                    )}
                </form>
            ) : null}
        </div>
    )
}

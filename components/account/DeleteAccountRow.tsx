"use client"
// components/account/DeleteAccountRow.tsx
// The "Delete account" settings row on the Security page. Shows the blockers the API
// reports (for example: only owner of a business) before the person confirms, then asks
// for the password. Rules and wording: lib/users/account-deletion.ts.
import { useEffect, useState } from "react"
import { signOut } from "next-auth/react"
import { GRACE_DAYS } from "@/lib/users/account-deletion"
import { useToast } from "@/components/ui/Toast"
import { accountInputClass } from "./fields"
import { pickClass } from "./PickButton"
import { useAccountLocale } from "@/lib/i18n/use-account-locale"

export default function DeleteAccountRow() {
    const toast = useToast()
    const { t } = useAccountLocale()
    const [status, setStatus] = useState<{ canDelete: boolean; blockers: string[] } | null>(null)
    const [open, setOpen] = useState(false)
    const [password, setPassword] = useState("")
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState("")
    const [blockers, setBlockers] = useState<string[]>([])

    useEffect(() => {
        fetch("/api/profile/delete", { cache: "no-store" })
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
                if (d && typeof d.canDelete === "boolean") setStatus({ canDelete: d.canDelete, blockers: d.blockers ?? [] })
            })
            .catch(() => setStatus(null))
    }, [])

    function close() {
        setOpen(false)
        setPassword("")
        setError("")
        setBlockers([])
    }

    async function submit(e: React.FormEvent) {
        e.preventDefault()
        setBusy(true)
        setError("")
        setBlockers([])
        try {
            const res = await fetch("/api/profile/delete", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ password }),
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) {
                setError(data.error ?? t("common.error"))
                setBlockers(Array.isArray(data.blockers) ? data.blockers : [])
                return
            }
            toast.success(t("delete.deletionRequested"))
            await signOut({ callbackUrl: "/" })
        } catch {
            setError(t("common.error"))
        } finally {
            setBusy(false)
        }
    }

    const blocked = status ? !status.canDelete : false
    const firstBlocker = status?.blockers[0]

    return (
        <>
            <div className="sc">
                {blocked && firstBlocker ? (
                    <div className="rounded-[20px] bg-[#FFF1D6] px-[18px] py-4 text-[14.5px] leading-[1.55] text-[#7A4A00]">
                        <b>{t("delete.cannotDelete")}</b> {firstBlocker}
                        {status && status.blockers.length > 1 && (
                            <ul className="mt-1 list-disc pl-5">
                                {status.blockers.slice(1).map((b) => (
                                    <li key={b}>{b}</li>
                                ))}
                            </ul>
                        )}
                    </div>
                ) : (
                    <p className="text-[14.5px] leading-[1.55] text-[#2E4A4D]">
                        {t("delete.deleteDesc", { days: String(GRACE_DAYS) })}
                    </p>
                )}
                <div className="mt-3.5">
                    <button
                        type="button"
                        onClick={() => setOpen(true)}
                        disabled={blocked}
                        className={pickClass("danger", blocked ? "opacity-55" : "")}
                    >
                        {t("delete.deleteMyAccount")}
                    </button>
                </div>
            </div>

            {open && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4" role="dialog" aria-modal="true" aria-labelledby="delete-account-title">
                    <form onSubmit={submit} className="w-full max-w-md rounded-2xl border border-[#DAD4C6] bg-white p-6 shadow-xl">
                        <h3 id="delete-account-title" className="text-lg font-bold text-[#0A2A30]">{t("delete.title")}</h3>
                        <p className="mt-2 text-sm leading-6 text-[#5B6D6B]">
                            {t("delete.body", { days: String(GRACE_DAYS) })}
                        </p>
                        <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            autoComplete="current-password"
                            placeholder={t("common.password")}
                            className={`mt-4 ${accountInputClass}`}
                        />
                        {error && <p className="mt-3 text-sm text-[#A3231B]">{error}</p>}
                        {blockers.length > 0 && (
                            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#5B6D6B]">
                                {blockers.map((b) => (
                                    <li key={b}>{b}</li>
                                ))}
                            </ul>
                        )}
                        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                            <button type="button" onClick={close} className={pickClass("sm")}>
                                {t("delete.keepMyAccount")}
                            </button>
                            <button
                                type="submit"
                                disabled={busy || password.length === 0}
                                className="inline-flex h-10 items-center justify-center rounded-full border-[1.5px] border-[#A3231B] bg-[#A3231B] px-[18px] text-sm font-bold text-white transition hover:bg-[#8f1d15] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {busy ? t("delete.deleting") : t("delete.deleteMyAccount")}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </>
    )
}

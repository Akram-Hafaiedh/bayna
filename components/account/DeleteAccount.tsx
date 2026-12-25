"use client"
// components/account/DeleteAccount.tsx
// The account page's danger zone: sign out, and "Delete my account". Deletion asks for the
// password, lists what must be handed over first, and signs the person out when the request is
// accepted. Rules and wording: lib/users/account-deletion.ts.
import { useState } from "react"
import { signOut } from "next-auth/react"
import { GRACE_DAYS } from "@/lib/users/account-deletion"
import { useAccountLocale } from "@/lib/i18n/use-account-locale"

const cardClass = "rounded-[14px] border border-[#DAD4C6] bg-white p-6"

export default function DeleteAccount() {
    const { t } = useAccountLocale()
    const [open, setOpen] = useState(false)
    const [password, setPassword] = useState("")
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState("")
    const [blockers, setBlockers] = useState<string[]>([])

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
            await signOut({ callbackUrl: "/" })
        } catch {
            setError(t("common.error"))
        } finally {
            setBusy(false)
        }
    }

    return (
        <section className={cardClass}>
            <h2 className="text-base font-semibold text-[#0A2A30]">{t("delete.dangerZone")}</h2>
            <p className="mt-0.5 text-sm text-[#8A9794]">{t("delete.dangerZoneHint")}</p>

            <div className="mt-4 divide-y divide-[#EFEAE0]">
                <div className="flex items-center justify-between gap-4 py-3 first:pt-0">
                    <div>
                        <p className="text-sm font-medium text-[#0A2A30]">{t("nav.signOut")}</p>
                        <p className="mt-0.5 text-xs text-[#8A9794]">{t("delete.signOutDesc")}</p>
                    </div>
                    <button
                        type="button"
                        onClick={() => signOut({ callbackUrl: "/" })}
                        className="h-9 shrink-0 rounded-[10px] border border-[#D3CCBB] bg-white px-4 text-sm font-medium text-[#0A2A30] hover:bg-[#F7F5EF]"
                    >
                        {t("nav.signOut")}
                    </button>
                </div>

                <div className="flex items-start justify-between gap-4 py-3 last:pb-0">
                    <div className="min-w-0">
                        <p className="text-sm font-medium text-[#B3402E]">{t("delete.deleteAccount")}</p>
                        <p className="mt-0.5 text-xs text-[#8A9794]">
                            {t("delete.deleteDesc", { days: String(GRACE_DAYS) })}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => setOpen(true)}
                        className="h-9 shrink-0 rounded-[10px] border border-red-200 bg-white px-4 text-sm font-medium text-red-700 hover:bg-red-50"
                    >
                        {t("delete.deleteMyAccount")}
                    </button>
                </div>
            </div>

            {open && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
                    <form
                        onSubmit={submit}
                        className="w-full max-w-md rounded-[14px] border border-[#DAD4C6] bg-white p-6 shadow-xl"
                    >
                        <h3 className="text-lg font-semibold text-[#0A2A30]">{t("delete.title")}</h3>
                        <p className="mt-2 text-sm text-[#5B6D6B]">
                            {t("delete.body", { days: String(GRACE_DAYS) })}
                        </p>
                        <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            autoComplete="current-password"
                            placeholder={t("common.password")}
                            className="mt-4 h-11 w-full rounded-[10px] border border-[#D3CCBB] bg-white px-3.5 text-[15px] text-[#0A2A30] outline-none placeholder:text-[#8A9794] focus:border-[#0E4F57] focus:ring-2 focus:ring-[#0E4F57]/30"
                        />
                        {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
                        {blockers.length > 0 && (
                            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#5B6D6B]">
                                {blockers.map((b) => (
                                    <li key={b}>{b}</li>
                                ))}
                            </ul>
                        )}
                        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                            <button
                                type="button"
                                onClick={close}
                                className="h-11 rounded-[10px] border border-[#D3CCBB] bg-white px-5 text-sm font-medium text-[#0A2A30] hover:bg-[#F7F5EF]"
                            >
                                {t("delete.keepMyAccount")}
                            </button>
                            <button
                                type="submit"
                                disabled={busy || password.length === 0}
                                className="h-11 rounded-[10px] bg-red-600 px-5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                            >
                                {busy ? t("delete.deleting") : t("delete.deleteMyAccount")}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </section>
    )
}

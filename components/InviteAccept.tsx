"use client"
// components/InviteAccept.tsx
// The button on an invitation page. Three situations: not signed in (go sign in or register and come
// back), signed in with the wrong address (say so), signed in with the right one (accept).
import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { signOut, useSession } from "next-auth/react"
import { useToast } from "@/components/ui/Toast"
import { pickClass } from "@/components/account/PickButton"
import { useAuthLocale } from "@/lib/i18n/use-auth-locale"

export default function InviteAccept({
    token,
    inviteEmail,
    signedInEmail,
}: {
    token: string
    inviteEmail: string
    signedInEmail: string | null
}) {
    const router = useRouter()
    const toast = useToast()
    const { update } = useSession()
    const { t } = useAuthLocale()
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState("")
    const back = `/invite/${token}`

    if (!signedInEmail) {
        return (
            <div className="space-y-3">
                <Link href={`/register?next=${encodeURIComponent(back)}&email=${encodeURIComponent(inviteEmail)}`} className={pickClass("main", "w-full")}>
                    {t("accept.create")}
                </Link>
                <Link href={`/login?next=${encodeURIComponent(back)}&email=${encodeURIComponent(inviteEmail)}`} className={pickClass("default", "w-full bg-white")}>
                    {t("accept.haveAccount")}
                </Link>
                <p className="text-center text-[13.5px] text-[#5B6D6B]">
                    {t("accept.useAddress", { email: inviteEmail })}
                </p>
            </div>
        )
    }

    if (signedInEmail !== inviteEmail) {
        return (
            <div className="space-y-4">
                <div className="rounded-[18px] border border-[#EBD7A6] bg-[#FFF8E8] px-[18px] py-4 text-sm leading-[1.55] text-[#7A4A00]">
                    {t("accept.wrongEmail", { current: signedInEmail, invite: inviteEmail })}
                </div>
                <button
                    onClick={() => void signOut({ callbackUrl: `/login?next=${encodeURIComponent(back)}&email=${encodeURIComponent(inviteEmail)}` })}
                    className={pickClass("main", "w-full")}
                >
                    {t("accept.signOutUse", { email: inviteEmail })}
                </button>
            </div>
        )
    }

    async function accept() {
        setError("")
        setBusy(true)
        try {
            const res = await fetch("/api/invites/accept", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ token }),
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) {
                setError(data.error || t("accept.errAccept"))
                return
            }
            // Open the shop they were invited to (the server checks they really work there)
            if (data.shopId) {
                await fetch("/api/me/active-shop", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ shopId: data.shopId }),
                }).catch(() => undefined)
            }
            // The account type may have changed (client to company): refresh the sign-in before moving on
            await update()
            toast.success(t("accept.toastJoined", { where: data.where ?? "" }), { description: `Your role: ${data.role}` })
            router.push(typeof data.redirect === "string" ? data.redirect : "/shop")
            router.refresh()
        } catch {
            setError(t("accept.errGeneric"))
        } finally {
            setBusy(false)
        }
    }

    return (
        <div className="space-y-3">
            {error && (
                <div role="alert" className="rounded-[18px] border border-[#F0C4C0] bg-[#FCE8E6] px-4 py-3 text-sm text-[#A3231B]">
                    {error}
                </div>
            )}
            <button onClick={() => void accept()} disabled={busy} className={pickClass("main", "w-full")}>
                {busy ? t("accept.joining") : t("accept.button")}
            </button>
        </div>
    )
}

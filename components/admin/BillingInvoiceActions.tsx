"use client"

// The buttons on one pending billing invoice: confirm the payment arrived (which applies the
// plan change / cancellation) or void the request.
import { useState } from "react"
import { useRouter } from "next/navigation"
import { useToast } from "@/components/ui/Toast"

export default function BillingInvoiceActions({ publicId }: { publicId: string }) {
    const router = useRouter()
    const toast = useToast()
    const [busy, setBusy] = useState<"confirm" | "void" | null>(null)

    async function act(action: "confirm" | "void") {
        setBusy(action)
        try {
            const res = await fetch(`/api/admin/billing/${publicId}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action }),
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) {
                toast.error("Could not update the invoice", { description: data.error })
                return
            }
            toast.success(action === "confirm" ? "Invoice confirmed — the plan was updated" : "Invoice voided")
            router.refresh()
        } catch {
            toast.error("Could not update the invoice", { description: "Check your connection and try again." })
        } finally {
            setBusy(null)
        }
    }

    return (
        <span className="inline-flex gap-2">
            <button
                type="button"
                disabled={busy !== null}
                onClick={() => act("confirm")}
                className="inline-flex h-9 items-center rounded-lg bg-emerald-600 px-3 text-sm font-medium text-white transition hover:bg-emerald-700 disabled:opacity-50"
            >
                {busy === "confirm" ? "Confirming…" : "Confirm paid"}
            </button>
            <button
                type="button"
                disabled={busy !== null}
                onClick={() => act("void")}
                className="inline-flex h-9 items-center rounded-lg border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-800 transition hover:border-zinc-300 disabled:opacity-50"
            >
                {busy === "void" ? "Voiding…" : "Void"}
            </button>
        </span>
    )
}

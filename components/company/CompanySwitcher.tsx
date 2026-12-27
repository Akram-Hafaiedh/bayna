"use client"
// components/company/CompanySwitcher.tsx
// Shows which company the Company area is about, and lets a person who belongs to several pick
// another — each company has its own address (/companies/<publicCompanyId>), so switching is
// just navigation. The cookie hint is still saved for the legacy /company redirect.
import { useState } from "react"
import { useRouter } from "next/navigation"
import { useToast } from "@/components/ui/Toast"

export type SwitchableCompany = { id: string; publicCompanyId: string; name: string; shopCount: number }

export default function CompanySwitcher({
    companies,
    activePublicId,
}: {
    companies: SwitchableCompany[]
    activePublicId: string
}) {
    const router = useRouter()
    const toast = useToast()
    const [busy, setBusy] = useState(false)
    const active = companies.find((b) => b.publicCompanyId === activePublicId) ?? companies[0]

    async function choose(publicId: string) {
        if (publicId === active?.publicCompanyId) return
        const target = companies.find((b) => b.publicCompanyId === publicId)
        if (!target) return
        setBusy(true)
        try {
            // Remember the choice for the bare /company address; the URL itself carries the company now
            await fetch("/api/me/active-company", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ companyId: target.id }),
            }).catch(() => {})
            router.push(`/companies/${target.publicCompanyId}`)
        } finally {
            setBusy(false)
        }
    }

    if (companies.length <= 1) {
        return (
            <div className="flex h-8 max-w-56 items-center gap-2 text-sm">
                <span className="text-xs font-medium uppercase tracking-wide text-zinc-400">Company</span>
                <span className="truncate font-medium text-zinc-900">{active?.name}</span>
                {active && <span className="shrink-0 text-xs text-zinc-400">{active.shopCount} {active.shopCount === 1 ? "shop" : "shops"}</span>}
            </div>
        )
    }

    return (
        <label className="flex h-8 items-center gap-2 text-sm">
            <span className="text-xs font-medium uppercase tracking-wide text-zinc-400">Company</span>
            <select
                aria-label="Company"
                value={active?.publicCompanyId ?? ""}
                disabled={busy}
                onChange={(e) => void choose(e.target.value)}
                className="h-8 max-w-56 rounded-lg border border-zinc-200 bg-white px-2 text-sm font-medium text-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900 disabled:opacity-50"
            >
                {companies.map((b) => (
                    <option key={b.publicCompanyId} value={b.publicCompanyId}>{b.name} · {b.shopCount} {b.shopCount === 1 ? "shop" : "shops"}</option>
                ))}
            </select>
        </label>
    )
}

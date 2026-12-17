"use client"
// components/business/BusinessSwitcher.tsx
// Shows which business the Business area is about, and lets a person who belongs to several pick
// another — each business has its own address (/businesses/<publicBusinessId>), so switching is
// just navigation. The cookie hint is still saved for the legacy /business redirect.
import { useState } from "react"
import { useRouter } from "next/navigation"
import { useToast } from "@/components/ui/Toast"

export type SwitchableBusiness = { id: string; publicBusinessId: string; name: string; shopCount: number }

export default function BusinessSwitcher({
    businesses,
    activePublicId,
}: {
    businesses: SwitchableBusiness[]
    activePublicId: string
}) {
    const router = useRouter()
    const toast = useToast()
    const [busy, setBusy] = useState(false)
    const active = businesses.find((b) => b.publicBusinessId === activePublicId) ?? businesses[0]

    async function choose(publicId: string) {
        if (publicId === active?.publicBusinessId) return
        const target = businesses.find((b) => b.publicBusinessId === publicId)
        if (!target) return
        setBusy(true)
        try {
            // Remember the choice for the bare /business redirect; the URL itself carries the business now
            await fetch("/api/me/active-business", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ businessId: target.id }),
            }).catch(() => {})
            router.push(`/businesses/${target.publicBusinessId}`)
        } finally {
            setBusy(false)
        }
    }

    if (businesses.length <= 1) {
        return (
            <div className="flex h-8 max-w-56 items-center gap-2 text-sm">
                <span className="text-xs font-medium uppercase tracking-wide text-zinc-400">Business</span>
                <span className="truncate font-medium text-zinc-900">{active?.name}</span>
                {active && <span className="shrink-0 text-xs text-zinc-400">{active.shopCount} {active.shopCount === 1 ? "shop" : "shops"}</span>}
            </div>
        )
    }

    return (
        <label className="flex h-8 items-center gap-2 text-sm">
            <span className="text-xs font-medium uppercase tracking-wide text-zinc-400">Business</span>
            <select
                aria-label="Business"
                value={active?.publicBusinessId ?? ""}
                disabled={busy}
                onChange={(e) => void choose(e.target.value)}
                className="h-8 max-w-56 rounded-lg border border-zinc-200 bg-white px-2 text-sm font-medium text-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900 disabled:opacity-50"
            >
                {businesses.map((b) => (
                    <option key={b.publicBusinessId} value={b.publicBusinessId}>{b.name} · {b.shopCount} {b.shopCount === 1 ? "shop" : "shops"}</option>
                ))}
            </select>
        </label>
    )
}

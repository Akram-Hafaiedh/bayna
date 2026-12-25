"use client"
// components/account/Workspaces.tsx
// "Workspaces" card on the account page: a read-only summary of the companies and shops the
// person belongs to, with links into them and a shortcut to the businesses list. Feeds from
// /api/me/businesses and /api/me/shops (the same data the workspace switcher uses). Hidden for
// people who belong nowhere, so a plain client sees nothing new on their account page.
import { useEffect, useState } from "react"
import Link from "next/link"
import { useAccountLocale } from "@/lib/i18n/use-account-locale"

type Business = { id: string; publicBusinessId: string; name: string; shopCount: number }
type Shop = {
    id: string
    publicShopId: string
    name: string
    city: string
    businessId: string
    businessName: string
    roles: string[]
    status: "ACTIVE" | "PENDING"
}

const cardClass = "rounded-[14px] border border-[#DAD4C6] bg-white p-6"

export default function Workspaces() {
    const { t } = useAccountLocale()
    const [businesses, setBusinesses] = useState<Business[] | null>(null)
    const [shops, setShops] = useState<Shop[] | null>(null)

    useEffect(() => {
        let cancelled = false
        Promise.all([
            fetch("/api/me/businesses", { cache: "no-store" }).then((r) => (r.ok ? r.json() : { businesses: [] })),
            fetch("/api/me/shops", { cache: "no-store" }).then((r) => (r.ok ? r.json() : { shops: [] })),
        ])
            .then(([b, s]) => {
                if (cancelled) return
                setBusinesses(Array.isArray(b.businesses) ? b.businesses : [])
                setShops(Array.isArray(s.shops) ? s.shops : [])
            })
            .catch(() => {
                if (!cancelled) {
                    setBusinesses([])
                    setShops([])
                }
            })
        return () => {
            cancelled = true
        }
    }, [])

    if (!businesses || !shops) {
        return (
            <section className={cardClass}>
                <div className="h-5 w-32 animate-pulse rounded bg-[#E4DFD2]" />
                <div className="mt-4 space-y-2">
                    <div className="h-4 w-full animate-pulse rounded bg-[#F1EEE5]" />
                    <div className="h-4 w-2/3 animate-pulse rounded bg-[#F1EEE5]" />
                </div>
            </section>
        )
    }

    const companyCount = businesses.length
    const shopCount = shops.filter((s) => s.status === "ACTIVE").length + shops.filter((s) => s.status === "PENDING").length
    const pendingCount = shops.filter((s) => s.status === "PENDING").length
    if (companyCount === 0 && shops.length === 0) return null

    // Shops grouped under their company name; shops whose company isn't in the businesses list
    // (shop-only staff) still show under their business name.
    const groups = new Map<string, { name: string; publicBusinessId: string | null; shops: Shop[] }>()
    for (const b of businesses) groups.set(b.id, { name: b.name, publicBusinessId: b.publicBusinessId, shops: [] })
    for (const s of shops) {
        const g = groups.get(s.businessId)
        if (g) g.shops.push(s)
        else groups.set(s.businessId, { name: s.businessName, publicBusinessId: null, shops: [s] })
    }

    const plural = (base: "company" | "shop", n: number) =>
        n === 1 ? t(`workspaces.${base}`, { count: String(n) }) : t(`workspaces.${base}s`, { count: String(n) })
    const summary = [
        companyCount > 0 ? plural("company", companyCount) : null,
        plural("shop", shopCount),
        pendingCount > 0 ? t("workspaces.waitingCount", { count: String(pendingCount) }) : null,
    ]
        .filter(Boolean)
        .join(" · ")

    return (
        <section className={cardClass}>
            <div className="mb-1 flex items-start justify-between gap-3">
                <div>
                    <h2 className="text-base font-semibold text-[#0A2A30]">{t("workspaces.title")}</h2>
                    <p className="mt-0.5 text-sm text-[#8A9794]">{summary}</p>
                </div>
                {companyCount > 0 && (
                    <Link
                        href="/businesses"
                        className="shrink-0 text-sm font-medium text-[#0E4F57] underline-offset-2 hover:underline"
                    >
                        {t("workspaces.manage")}
                    </Link>
                )}
            </div>

            <div className="mt-4 space-y-4">
                {[...groups.entries()].map(([businessId, { name: business, publicBusinessId, shops: list }]) => (
                    <div key={businessId}>
                        <div className="flex items-center justify-between gap-3">
                            <p className="text-xs font-semibold uppercase tracking-wide text-[#8A9794]">{business}</p>
                            {publicBusinessId && (
                                <Link
                                    href={`/businesses/${publicBusinessId}`}
                                    className="text-xs font-medium text-[#0E4F57] hover:underline"
                                >
                                    {t("workspaces.openCompany")}
                                </Link>
                            )}
                        </div>
                        <ul className="mt-1 divide-y divide-[#EFEAE0] text-sm">
                            {list.map((s) => (
                                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                                    <span className="min-w-0">
                                        <Link
                                            href={`/shop/${s.publicShopId}`}
                                            className="font-medium text-[#0A2A30] hover:text-[#0E4F57] hover:underline"
                                        >
                                            {s.name}
                                        </Link>
                                        <span className="ml-2 text-[#8A9794]">{s.city}</span>
                                    </span>
                                    {s.status === "PENDING" ? (
                                        <span className="rounded-full bg-[#F5EBD8] px-2 py-0.5 text-xs font-medium text-[#8A6A1F]">
                                            {t("workspaces.waitingApproval")}
                                        </span>
                                    ) : (
                                        <span className="flex flex-wrap gap-1.5">
                                            {s.roles.map((r) => (
                                                <span
                                                    key={r}
                                                    className="rounded-full border border-[#DAD4C6] px-2.5 py-0.5 text-xs text-[#5B6D6B]"
                                                >
                                                    {r}
                                                </span>
                                            ))}
                                        </span>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </div>
                ))}
            </div>
        </section>
    )
}

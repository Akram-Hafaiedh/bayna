"use client"
// app/(account)/profile/businesses/page.tsx
// Account · My businesses — matches Account-Businesses.dc.html.
// Cards for each business (and shops without a business card), Open actions,
// create-business footer. TODO: leave/invitations have no account-level API yet.
import { useEffect, useState } from "react"
import Link from "next/link"
import { useToast } from "@/components/ui/Toast"
import AccountPageShell from "@/components/account/AccountPageShell"
import PageHeader from "@/components/account/PageHeader"
import { InfoCard, InfoRow } from "@/components/account/InfoCard"
import Badge from "@/components/account/Badge"
import { pickClass } from "@/components/account/PickButton"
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

function initialsOf(name: string) {
    const parts = name.trim().split(/\s+/).filter(Boolean)
    return ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "")).toUpperCase().slice(0, 2)
}

/** Short role key from raw role names, e.g. ["Business owner"] -> "owner". */
function shortRoleKey(roles: string[]): string {
    const r = roles[0]?.toLowerCase() ?? ""
    if (r.includes("owner")) return "owner"
    if (r.includes("admin")) return "admin"
    if (r.includes("manager")) return "manager"
    if (r.includes("account")) return "accountant"
    return "member"
}

export default function BusinessesPage() {
    const toast = useToast()
    const { t } = useAccountLocale()
    const [businesses, setBusinesses] = useState<Business[]>([])
    const [shops, setShops] = useState<Shop[]>([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        async function load() {
            try {
                const [bizRes, shopsRes] = await Promise.all([
                    fetch("/api/me/businesses", { cache: "no-store" }),
                    fetch("/api/me/shops", { cache: "no-store" }),
                ])
                const bizData = await bizRes.json()
                const shopsData = await shopsRes.json()
                if (Array.isArray(bizData.businesses)) setBusinesses(bizData.businesses)
                if (Array.isArray(shopsData.shops)) setShops(shopsData.shops)
            } catch {
                toast.error(t("biz.loadError"))
            } finally {
                setLoading(false)
            }
        }
        load()
    }, [toast, t])

    // Roles per business, aggregated from the person's shops in it
    const rolesByBusiness = new Map<string, string[]>()
    for (const s of shops) {
        const list = rolesByBusiness.get(s.businessId) ?? []
        for (const r of s.roles) if (!list.includes(r)) list.push(r)
        rolesByBusiness.set(s.businessId, list)
    }
    const businessIds = new Set(businesses.map((b) => b.id))
    const orphanShops = shops.filter((s) => !businessIds.has(s.businessId))

    function handleLeave() {
        // TODO: leaving needs the assignment's public id, which /api/me/* does not
        // expose yet. Wire to DELETE /api/team/members/[publicAssignmentId] once the
        // account API returns assignment ids.
        toast.info(t("biz.leaveSoon"))
    }

    if (loading) {
        return (
            <div className="flex-1 px-4 py-8 min-[901px]:px-8">
                <div className="h-9 w-64 animate-pulse rounded-lg bg-[#E4DFD2]" />
                <div className="mt-4 h-40 animate-pulse rounded-3xl bg-[#F1EEE5]" />
            </div>
        )
    }

    const empty = businesses.length === 0 && shops.length === 0

    return (
        <AccountPageShell>
            <main className="w-full max-w-[900px] flex-1 pt-9 max-[900px]:px-1">
                <PageHeader
                    title={t("biz.title")}
                    subtitle={t("biz.subtitle")}
                />

                {empty ? (
                    <div className="rounded-3xl border-[1.5px] border-[#DAD4C6] bg-[#FBFAF6] p-10 text-center">
                        <p className="text-[15px] text-[#5B6D6B]">{t("biz.empty")}</p>
                    </div>
                ) : (
                    <div className="mb-8 flex flex-col gap-3.5">
                        {businesses.map((b, i) => {
                            const roles = rolesByBusiness.get(b.id) ?? []
                            return (
                                <div
                                    key={b.id}
                                    className="flex flex-wrap items-center gap-4 rounded-3xl border-[1.5px] border-[#DAD4C6] bg-[#FBFAF6] px-5 py-[18px]"
                                >
                                    <span
                                        className={`flex h-[52px] w-[52px] flex-none items-center justify-center rounded-2xl text-[19px] font-account-title font-bold text-white ${
                                            i === 0 ? "bg-[#0E4F57]" : "bg-[#8A9794]"
                                        }`}
                                        aria-hidden="true"
                                    >
                                        {initialsOf(b.name)}
                                    </span>
                                    <div className="min-w-[200px] flex-1">
                                        <div className="font-account-title text-[19px] font-bold tracking-[-0.01em] text-[#0A2A30]">{b.name}</div>
                                        <div className="mt-0.5 text-[13.5px] text-[#5B6D6B]">
                                            {t(`biz.role.${shortRoleKey(roles)}`)} · {t(b.shopCount === 1 ? "biz.shopOne" : "biz.shopMany", { count: String(b.shopCount) })}
                                        </div>
                                    </div>
                                    <Link href={`/businesses/${b.publicBusinessId}`} className={pickClass("sm")}>
                                        {t("biz.open")}
                                    </Link>
                                    <button type="button" onClick={handleLeave} className="text-sm font-bold text-[#A3231B] hover:underline">
                                        {t("biz.leave")}
                                    </button>
                                </div>
                            )
                        })}

                        {orphanShops.map((s) => (
                            <div
                                key={s.id}
                                className="flex flex-wrap items-center gap-4 rounded-3xl border-[1.5px] border-[#DAD4C6] bg-[#FBFAF6] px-5 py-[18px]"
                            >
                                <span className="flex h-[52px] w-[52px] flex-none items-center justify-center rounded-2xl bg-[#8A9794] font-account-title text-[19px] font-bold text-white" aria-hidden="true">
                                    {initialsOf(s.name)}
                                </span>
                                <div className="min-w-[200px] flex-1">
                                    <div className="font-account-title text-[19px] font-bold tracking-[-0.01em] text-[#0A2A30]">{s.name}</div>
                                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[13.5px] text-[#5B6D6B]">
                                        <span>{s.city}</span>
                                        {s.roles.map((r) => (
                                            <Badge key={r} tone="mute">{t(`biz.role.${shortRoleKey([r])}`)}</Badge>
                                        ))}
                                        {s.status === "PENDING" && <Badge tone="warn">{t("biz.pending")}</Badge>}
                                    </div>
                                </div>
                                {s.status === "ACTIVE" ? (
                                    <Link href={`/shop/${s.publicShopId}`} className={pickClass("sm")}>
                                        {t("biz.open")}
                                    </Link>
                                ) : (
                                    <Badge tone="warn">{t("biz.waiting")}</Badge>
                                )}
                                <button type="button" onClick={handleLeave} className="text-sm font-bold text-[#A3231B] hover:underline">
                                    {t("biz.leave")}
                                </button>
                            </div>
                        ))}
                    </div>
                )}

                <div className="flex flex-wrap items-center gap-3.5 border-t border-[#DAD4C6] pt-6">
                    <Link href="/become-shop" className={pickClass("default")}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 21h18M5 21V7l7-4 7 4v14M9 9h.01M9 13h.01M15 9h.01M15 13h.01" /></svg>
                        {t("biz.create")}
                    </Link>
                    <span className="max-w-[44ch] text-sm leading-[1.5] text-[#5B6D6B]">
                        {t("biz.createHint")}
                    </span>
                </div>
            </main>

            {/* Right rail */}
            <aside className="flex w-full min-w-0 flex-1 basis-[320px] max-w-[440px] flex-col gap-5 pt-9 max-[900px]:max-w-none">
                <InfoCard title={t("biz.rolesTitle")}>
                    <InfoRow label={t("biz.role.owner")}>{t("biz.roleDesc.owner")}</InfoRow>
                    <InfoRow label={t("biz.role.admin")}>{t("biz.roleDesc.admin")}</InfoRow>
                    <InfoRow label={t("biz.role.manager")}>{t("biz.roleDesc.manager")}</InfoRow>
                    <InfoRow label={t("biz.role.accountant")}>{t("biz.roleDesc.accountant")}</InfoRow>
                </InfoCard>

                <InfoCard title={t("biz.leaveTitle")}>
                    <p className="text-sm leading-[1.6] text-[#2E4A4D]">
                        {t("biz.leaveBody")}
                    </p>
                </InfoCard>
            </aside>
        </AccountPageShell>
    )
}

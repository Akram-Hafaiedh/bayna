"use client"

import { useEffect, useState } from "react"
import { useConfirm } from "@/components/ui/ConfirmDialog"
import { useToast } from "@/components/ui/Toast"
import { useSession } from "next-auth/react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import ShopProfileForm, { EMPTY_PROFILE, type ProfileValues } from "@/components/shop/ShopProfileForm"
import { useAccountLocale } from "@/lib/i18n/use-account-locale"

function toValues(p: Record<string, unknown>): ProfileValues {
    const s = (k: string) => (typeof p[k] === "string" ? (p[k] as string) : "")
    const n = (k: string) => (typeof p[k] === "number" ? (p[k] as number) : null)
    return {
        name: s("name"),
        description: s("description"),
        phone: s("phone"),
        whatsapp: s("whatsapp"),
        address: s("address"),
        city: s("city"),
        governorate: s("governorate"),
        latitude: n("latitude"),
        longitude: n("longitude"),
        locationSource: typeof p.locationSource === "string" ? p.locationSource : null,
        offersDelivery: p.offersDelivery === true,
        deliveryFee: p.deliveryFee == null ? "" : String(p.deliveryFee),
        deliveryGovernorates: Array.isArray(p.deliveryGovernorates) ? p.deliveryGovernorates.filter((x): x is string => typeof x === "string") : [],
    }
}

type AppStatus = "loading" | "none" | "pending"

export default function BecomeShopPage() {
    const { data: session } = useSession()
    const { t } = useAccountLocale()
    const [appStatus, setAppStatus] = useState<AppStatus>("loading")
    const [application, setApplication] = useState<ProfileValues | null>(null)
    const [version, setVersion] = useState(0)
    const [message, setMessage] = useState("")
    const [withdrawing, setWithdrawing] = useState(false)
    // Businesses a new shop could be added to, and which one is chosen ("new" = a separate business)
    const [businesses, setBusinesses] = useState<{ id: string; name: string }[]>([])
    const [businessChoice, setBusinessChoice] = useState("")
    // Prefill handed over by /onboarding/business (shop name, city, business name);
    // read once on mount, client-side only, then cleared so a refresh doesn't re-apply it
    const [onboarding] = useState<{
        businessName?: string
        shopName?: string
        city?: string
    } | null>(() => {
        if (typeof window === "undefined") return null
        try {
            const raw = sessionStorage.getItem("bayna:onboarding-business")
            if (!raw) return null
            sessionStorage.removeItem("bayna:onboarding-business")
            return JSON.parse(raw)
        } catch {
            return null
        }
    })
    const [newBusinessName, setNewBusinessName] = useState(onboarding?.businessName ?? "")
    const handoff = onboarding?.shopName || onboarding?.city
        ? {
              ...EMPTY_PROFILE,
              name: onboarding.shopName ?? "",
              city: onboarding.city ?? "",
              governorate: onboarding.city ?? "",
          }
        : null
    const confirm = useConfirm()
    const toast = useToast()
    const router = useRouter()

    const role = session?.user?.role

    useEffect(() => {
        async function loadStatus() {
            try {
                const res = await fetch("/api/shop/apply")
                const data = await res.json()
                const options: { id: string; name: string }[] = Array.isArray(data.businesses) ? data.businesses : []
                setBusinesses(options)
                setBusinessChoice((c) => c || options[0]?.id || "")
                if (data.status === "pending") {
                    setApplication(toValues(data.shop))
                    setAppStatus("pending")
                } else if (options.length > 0) {
                    // Someone who runs a business adds a shop from the Business area, not from here —
                    // straight to their active business's "new shop" page when it can be named
                    const mine = await fetch("/api/me/businesses")
                        .then((r) => (r.ok ? r.json() : null))
                        .catch(() => null)
                    const list = Array.isArray(mine?.businesses) ? mine.businesses : []
                    const active = list.find((b: { id: string }) => b.id === mine?.activeId) ?? list[0]
                    router.replace(active?.publicBusinessId ? `/businesses/${active.publicBusinessId}/shops/new` : "/business/shops/new")
                } else setAppStatus("none")
            } catch {
                setAppStatus("none")
            }
        }
        if (session?.user) loadStatus()
    }, [session, router])

    if (role === "ADMIN") {
        return (
            <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center">
                <h1 className="text-xl font-semibold text-zinc-900">
                    {t("become.adminTitle")}
                </h1>
                <Link
                    href="/admin/dashboard"
                    className="mt-6 inline-flex h-10 items-center rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800"
                >
                    {t("become.adminCta")}
                </Link>
            </div>
        )
    }

    if (appStatus === "loading") {
        return <p className="text-sm text-zinc-500">{t("become.loading")}</p>
    }

    // Create the application, or save changes to a pending one
    async function save(body: Record<string, unknown>): Promise<string | null> {
        setMessage("")
        const pending = appStatus === "pending"
        // Only a new application picks a business (a waiting one keeps the one it has)
        const startsBusiness = !pending && (businesses.length === 0 || businessChoice === "new")
        const payload = {
            ...body,
            ...(!pending && businesses.length > 0 ? { businessId: businessChoice || businesses[0].id } : {}),
            ...(startsBusiness && newBusinessName.trim() ? { newBusinessName: newBusinessName.trim() } : {}),
        }
        const res = await fetch("/api/shop/apply", {
            method: pending ? "PATCH" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        })
        const data = await res.json()
        if (!res.ok) return data.error || t("become.errApply")

        if (pending) {
            setApplication(toValues(data.shop))
            setVersion((x) => x + 1)
            setMessage(t("become.updated"))
        } else {
            // Load what was saved, so the pending view shows the real values
            const again = await (await fetch("/api/shop/apply")).json()
            if (again.shop) setApplication(toValues(again.shop))
            setAppStatus("pending")
            setMessage(t("become.submitted"))
        }
        return null
    }

    async function withdraw() {
        const yes = await confirm({
            title: t("become.withdrawTitle"),
            message: t("become.withdrawMsg"),
            confirmLabel: t("become.withdrawConfirm"),
            tone: "danger",
        })
        if (!yes) return
        setWithdrawing(true)
        try {
            const res = await fetch("/api/shop/apply", { method: "DELETE" })
            if (res.ok) {
                setApplication(null)
                setMessage("")
                setVersion((x) => x + 1)
                setAppStatus("none")
                toast.success(t("become.withdrawn"), { description: t("become.withdrawnDesc") })
            } else {
                const data = await res.json()
                setMessage(data.error || t("become.errWithdraw"))
            }
        } finally {
            setWithdrawing(false)
        }
    }

    const pending = appStatus === "pending"
    // Already a company account: this page creates one more shop
    const another = role === "COMPANY"

    return (
        <div className="max-w-3xl space-y-6">
            {pending ? (
                <div className="rounded-xl border border-amber-100 bg-amber-50 p-6">
                    <h1 className="text-xl font-semibold text-amber-900">{t("become.pendingTitle")}</h1>
                    <p className="mt-2 text-sm text-amber-800">
                        {t("become.pendingBody1")}
                        {another ? t("become.pendingBody2") : t("become.pendingBody2b")}
                    </p>
                    <div className="mt-4 flex flex-wrap gap-3">
                        <button
                            type="button"
                            onClick={withdraw}
                            disabled={withdrawing}
                            className="h-10 rounded-lg border border-red-200 bg-white px-4 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                        >
                            {withdrawing ? t("become.withdrawing") : t("become.withdraw")}
                        </button>
                        <Link
                            href={another ? "/shop" : "/profile"}
                            className="inline-flex h-10 items-center rounded-lg border border-amber-200 bg-white px-4 text-sm font-medium text-amber-900 hover:bg-amber-50"
                        >
                            {another ? t("become.backShop") : t("become.backProfile")}
                        </Link>
                    </div>
                </div>
            ) : (
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
                        {another ? t("become.newShop") : t("become.openShop")}
                    </h1>
                    <p className="mt-1 text-sm text-zinc-500">
                        {another ? t("become.newShopBody") : t("become.openShopBody")}
                    </p>
                    {another && (
                        <Link href="/shop" className="mt-3 inline-block text-sm text-zinc-500 hover:text-zinc-900">
                            {t("become.backLink")}
                        </Link>
                    )}
                </div>
            )}

            {message && (
                <div className="rounded-lg border border-emerald-100 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">{message}</div>
            )}

            {!pending && businesses.length > 0 && (
                <fieldset className="rounded-xl border border-zinc-200 bg-white p-6">
                    <legend className="px-1 text-base font-semibold text-zinc-900">{t("become.bizQuestion")}</legend>
                    <p className="mt-1 text-sm text-zinc-500">
                        {t("become.bizHint")}
                    </p>
                    <div className="mt-3 space-y-2">
                        {businesses.map((b) => (
                            <label key={b.id} className="flex cursor-pointer items-center gap-2.5 text-sm text-zinc-800">
                                <input
                                    type="radio"
                                    name="business"
                                    value={b.id}
                                    checked={businessChoice === b.id}
                                    onChange={() => setBusinessChoice(b.id)}
                                    className="h-4 w-4 accent-zinc-900"
                                />
                                {t("become.addTo")} <span className="font-medium">{b.name}</span>
                            </label>
                        ))}
                        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-zinc-800">
                            <input
                                type="radio"
                                name="business"
                                value="new"
                                checked={businessChoice === "new"}
                                onChange={() => setBusinessChoice("new")}
                                className="h-4 w-4 accent-zinc-900"
                            />
                            {t("become.separateBiz")}
                        </label>
                    </div>
                </fieldset>
            )}

            {!pending && (businesses.length === 0 || businessChoice === "new") && (
                <fieldset className="rounded-xl border border-zinc-200 bg-white p-6">
                    <legend className="px-1 text-base font-semibold text-zinc-900">{t("become.yourBiz")}</legend>
                    <p className="mt-1 text-sm text-zinc-500">
                        {t("become.yourBizHint")}
                    </p>
                    <input
                        type="text"
                        maxLength={100}
                        value={newBusinessName}
                        onChange={(e) => setNewBusinessName(e.target.value)}
                        placeholder={t("become.bizPlaceholder")}
                        className="mt-3 h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-900"
                    />
                </fieldset>
            )}

            <ShopProfileForm
                key={version}
                initial={application ?? handoff ?? EMPTY_PROFILE}
                submitLabel={pending ? t("become.saveChanges") : another ? t("become.submitShop") : t("become.submitApp")}
                onSubmit={save}
            />
        </div>
    )
}

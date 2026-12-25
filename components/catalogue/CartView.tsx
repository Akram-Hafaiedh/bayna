"use client"
// components/catalogue/CartView.tsx
// The cart page body: lines grouped by shop, quantity editing, remove, and the way to checkout.
import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { UNIT_LABELS } from "@/lib/catalogue/units"
import { formatMoney } from "@/lib/money"
import { useAccountLocale } from "@/lib/i18n/use-account-locale"
import type { Unit } from "@/app/generated/prisma/enums"

type Line = {
    productId: string | null
    name: string
    nameAr: string | null
    unit: string | null
    shopName: string | null
    shopPublicId: string | null
    offersDelivery: boolean
    deliveryGovernorates: string[]
    deliveryFee: number | null
    priceTtc: number | null
    stock: number
    quantity: number
    buyable: boolean
    unavailableReason: string | null
}

type Cart = { lines: Line[]; totalTtc: number; count: number }

const REASONS = ["removed", "unavailable", "price_check", "shop_unavailable", "out_of_stock"] as const

export default function CartView() {
    const router = useRouter()
    const { t } = useAccountLocale()
    const [cart, setCart] = useState<Cart | null>(null)
    const [error, setError] = useState("")
    const [busy, setBusy] = useState<string | null>(null)

    useEffect(() => {
        fetch("/api/cart", { cache: "no-store" })
            .then(async (res) => {
                if (res.status === 401) {
                    router.push("/login?next=/cart")
                    return
                }
                const json = await res.json()
                if (res.ok) setCart(json)
                else setError(json.error || t("cart.loadError"))
            })
            .catch(() => setError(t("cart.loadError")))
    }, [router, t])

    async function update(productId: string, quantity: number | null) {
        if (!productId || busy) return
        setBusy(productId)
        setError("")
        try {
            const res = await fetch("/api/cart", {
                method: quantity === null ? "DELETE" : "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ productId, ...(quantity === null ? {} : { quantity }) }),
            })
            const json = await res.json().catch(() => ({}))
            if (!res.ok) setError(json.error || t("cart.updateError"))
            else setCart(json)
        } catch {
            setError(t("cart.updateError"))
        } finally {
            setBusy(null)
        }
    }

    if (error && !cart) return <div className="rounded-[10px] bg-red-50 border border-red-100 px-3.5 py-2.5 text-sm text-red-600">{error}</div>
    if (!cart) return <p className="text-sm text-[#5B6D6B]">{t("common.loading")}</p>
    if (cart.lines.length === 0)
        return (
            <div className="rounded-[14px] border border-[#DAD4C6] bg-white p-10 text-center">
                <p className="text-sm text-[#5B6D6B]">{t("cart.empty")}</p>
                <Link href="/search" className="mt-4 inline-block rounded-[10px] bg-[#0E4F57] px-4 py-2 text-sm font-medium text-white hover:bg-[#0A3A41]">
                    {t("cart.browse")}
                </Link>
            </div>
        )

    // Group by shop for display
    const shops = new Map<string, { name: string; lines: Line[] }>()
    for (const l of cart.lines) {
        const key = l.shopName ?? t("cart.unknownShop")
        const g = shops.get(key) ?? { name: key, lines: [] }
        g.lines.push(l)
        shops.set(key, g)
    }

    return (
        <div className="space-y-6">
            {[...shops.entries()].map(([key, g]) => {
                const subtotal = g.lines.reduce((s, l) => s + (l.priceTtc ?? 0) * l.quantity, 0)
                return (
                    <section key={key} className="rounded-[14px] border border-[#DAD4C6] bg-white">
                        <header className="border-b border-[#EFEAE0] px-5 py-3">
                            <h2 className="text-sm font-semibold text-[#0A2A30]">{g.name}</h2>
                        </header>
                        <ul className="divide-y divide-[#EFEAE0]">
                            {g.lines.map((l) => {
                                const unit = l.unit ? (UNIT_LABELS[l.unit as Unit] ?? l.unit) : ""
                                return (
                                    <li key={l.productId ?? l.name} className="flex flex-wrap items-center gap-3 px-5 py-3">
                                        <div className="min-w-0 flex-1">
                                            <p className="text-sm font-medium text-[#0A2A30]">{l.nameAr ?? l.name}</p>
                                            <p className="text-xs text-[#5B6D6B]">
                                                {l.priceTtc != null ? formatMoney(l.priceTtc, true) : "—"} / {unit}
                                                {l.unavailableReason && (
                                                    <span className="ml-2 rounded-full bg-red-50 px-2 py-0.5 text-red-600">
                                                        {(REASONS as readonly string[]).includes(l.unavailableReason) ? t(`cart.reason.${l.unavailableReason}`) : l.unavailableReason}
                                                    </span>
                                                )}
                                            </p>
                                        </div>
                                        {l.buyable ? (
                                            <span className="inline-flex items-center gap-2">
                                                <input
                                                    type="number"
                                                    min={1}
                                                    max={l.stock}
                                                    value={l.quantity}
                                                    disabled={busy === l.productId}
                                                    onChange={(e) => {
                                                        const n = Math.floor(Number(e.target.value))
                                                        if (n >= 1) void update(l.productId!, n)
                                                    }}
                                                    className="h-9 w-16 rounded-[10px] border border-[#D3CCBB] px-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0E4F57]/20"
                                                    aria-label={t("cart.quantity")}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => void update(l.productId!, null)}
                                                    className="text-xs text-[#5B6D6B] underline hover:text-red-600"
                                                >
                                                    {t("cart.remove")}
                                                </button>
                                            </span>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => void update(l.productId!, null)}
                                                className="text-xs text-red-600 underline"
                                            >
                                                {t("cart.remove")}
                                            </button>
                                        )}
                                        <span className="w-24 text-right text-sm font-medium text-[#0A2A30]">
                                            {l.priceTtc != null ? formatMoney(l.priceTtc * l.quantity, true) : "—"}
                                        </span>
                                    </li>
                                )
                            })}
                        </ul>
                        <footer className="flex items-center justify-between px-5 py-3 text-sm">
                            <span className="text-[#5B6D6B]">{t("cart.subtotal")}</span>
                            <span className="font-semibold text-[#0A2A30]">{formatMoney(subtotal, true)}</span>
                        </footer>
                    </section>
                )
            })}

            {error && <div className="rounded-[10px] bg-red-50 border border-red-100 px-3.5 py-2.5 text-sm text-red-600">{error}</div>}

            <div className="flex items-center justify-between rounded-[14px] border border-[#DAD4C6] bg-white p-5">
                <div>
                    <p className="text-sm text-[#5B6D6B]">{t("cart.estimated")}</p>
                    <p className="text-xl font-semibold text-[#0A2A30]">{formatMoney(cart.totalTtc, true)}</p>
                    <p className="text-xs text-[#5B6D6B]">{t("cart.deliveryNote")}</p>
                </div>
                <Link
                    href="/checkout"
                    className="inline-flex h-11 items-center rounded-[10px] bg-[#0E4F57] px-6 text-sm font-medium text-white hover:bg-[#0A3A41]"
                >
                    {t("cart.checkout")}
                </Link>
            </div>
        </div>
    )
}

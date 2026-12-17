"use client"
// components/catalogue/CartView.tsx
// The cart page body: lines grouped by shop, quantity editing, remove, and the way to checkout.
import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { UNIT_LABELS } from "@/lib/catalogue/units"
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

const REASON_LABEL: Record<string, string> = {
    removed: "No longer listed",
    unavailable: "Not for sale anymore",
    price_check: "Price being confirmed",
    shop_unavailable: "Shop not open",
    out_of_stock: "Out of stock",
}

export default function CartView() {
    const router = useRouter()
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
                else setError(json.error || "Could not load the cart")
            })
            .catch(() => setError("Could not load the cart"))
    }, [router])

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
            if (!res.ok) setError(json.error || "Could not update the cart")
            else setCart(json)
        } catch {
            setError("Could not update the cart")
        } finally {
            setBusy(null)
        }
    }

    if (error && !cart) return <div className="rounded-lg bg-red-50 border border-red-100 px-3.5 py-2.5 text-sm text-red-600">{error}</div>
    if (!cart) return <p className="text-sm text-zinc-500">Loading...</p>
    if (cart.lines.length === 0)
        return (
            <div className="rounded-xl border border-zinc-200 bg-white p-10 text-center">
                <p className="text-sm text-zinc-500">Your cart is empty.</p>
                <Link href="/search" className="mt-4 inline-block rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800">
                    Browse products
                </Link>
            </div>
        )

    // Group by shop for display
    const shops = new Map<string, { name: string; lines: Line[] }>()
    for (const l of cart.lines) {
        const key = l.shopName ?? "Unknown shop"
        const g = shops.get(key) ?? { name: key, lines: [] }
        g.lines.push(l)
        shops.set(key, g)
    }

    return (
        <div className="space-y-6">
            {[...shops.entries()].map(([key, g]) => {
                const subtotal = g.lines.reduce((s, l) => s + (l.priceTtc ?? 0) * l.quantity, 0)
                return (
                    <section key={key} className="rounded-xl border border-zinc-200 bg-white">
                        <header className="border-b border-zinc-100 px-5 py-3">
                            <h2 className="text-sm font-semibold text-zinc-900">{g.name}</h2>
                        </header>
                        <ul className="divide-y divide-zinc-100">
                            {g.lines.map((l) => {
                                const unit = l.unit ? (UNIT_LABELS[l.unit as Unit] ?? l.unit) : ""
                                return (
                                    <li key={l.productId ?? l.name} className="flex flex-wrap items-center gap-3 px-5 py-3">
                                        <div className="min-w-0 flex-1">
                                            <p className="text-sm font-medium text-zinc-900">{l.nameAr ?? l.name}</p>
                                            <p className="text-xs text-zinc-500">
                                                {l.priceTtc != null ? `${l.priceTtc.toFixed(3)} TND` : "—"} / {unit}
                                                {l.unavailableReason && (
                                                    <span className="ml-2 rounded-full bg-red-50 px-2 py-0.5 text-red-600">
                                                        {REASON_LABEL[l.unavailableReason] ?? l.unavailableReason}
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
                                                    className="h-9 w-16 rounded-lg border border-zinc-300 px-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                                                    aria-label="Quantity"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => void update(l.productId!, null)}
                                                    className="text-xs text-zinc-500 underline hover:text-red-600"
                                                >
                                                    Remove
                                                </button>
                                            </span>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => void update(l.productId!, null)}
                                                className="text-xs text-red-600 underline"
                                            >
                                                Remove
                                            </button>
                                        )}
                                        <span className="w-24 text-right text-sm font-medium text-zinc-900">
                                            {l.priceTtc != null ? `${(l.priceTtc * l.quantity).toFixed(3)} TND` : "—"}
                                        </span>
                                    </li>
                                )
                            })}
                        </ul>
                        <footer className="flex items-center justify-between px-5 py-3 text-sm">
                            <span className="text-zinc-500">Subtotal (before delivery)</span>
                            <span className="font-semibold text-zinc-900">{subtotal.toFixed(3)} TND</span>
                        </footer>
                    </section>
                )
            })}

            {error && <div className="rounded-lg bg-red-50 border border-red-100 px-3.5 py-2.5 text-sm text-red-600">{error}</div>}

            <div className="flex items-center justify-between rounded-xl border border-zinc-200 bg-white p-5">
                <div>
                    <p className="text-sm text-zinc-500">Estimated total</p>
                    <p className="text-xl font-semibold text-zinc-900">{cart.totalTtc.toFixed(3)} TND</p>
                    <p className="text-xs text-zinc-500">plus delivery fees where you choose delivery</p>
                </div>
                <Link
                    href="/checkout"
                    className="inline-flex h-11 items-center rounded-lg bg-zinc-900 px-6 text-sm font-medium text-white hover:bg-zinc-800"
                >
                    Checkout
                </Link>
            </div>
        </div>
    )
}

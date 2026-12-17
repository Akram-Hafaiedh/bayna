"use client"
// components/catalogue/AddToCart.tsx
// The "add to cart" button on public offers. Needs a session: a signed-out visitor is sent to
// log in and comes back. Shows the quantity already in the cart when there is one.
import { useState } from "react"
import { useRouter } from "next/navigation"

type Props = {
    productId: string
    /** Already in the cart, if the page knows */
    inCart?: number
    disabled?: boolean
    className?: string
}

export default function AddToCart({ productId, inCart = 0, disabled, className }: Props) {
    const router = useRouter()
    const [qty, setQty] = useState(inCart)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState("")

    async function add() {
        if (busy || disabled) return
        setBusy(true)
        setError("")
        try {
            const res = await fetch("/api/cart", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ productId, quantity: Math.max(1, qty) }),
            })
            if (res.status === 401) {
                router.push(`/login?next=${encodeURIComponent("/cart")}`)
                return
            }
            const json = await res.json().catch(() => ({}))
            if (!res.ok) {
                setError(json.error || "Could not add to cart")
                return
            }
            const line = (json.lines ?? []).find((l: { productId: string | null }) => l.productId === productId)
            setQty(line?.quantity ?? qty + 1)
        } catch {
            setError("Could not add to cart")
        } finally {
            setBusy(false)
        }
    }

    return (
        <span className="inline-flex flex-col items-start gap-1">
            <span className="inline-flex items-center gap-2">
                {qty > 0 && (
                    <input
                        type="number"
                        min={1}
                        value={qty}
                        disabled={busy || disabled}
                        onChange={(e) => setQty(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
                        className="h-9 w-16 rounded-lg border border-zinc-300 px-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                        aria-label="Quantity"
                    />
                )}
                <button
                    type="button"
                    onClick={add}
                    disabled={busy || disabled}
                    className={
                        className ??
                        "h-9 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50"
                    }
                >
                    {busy ? "..." : qty > 0 ? "Update cart" : "Add to cart"}
                </button>
            </span>
            {error && <span className="text-xs text-red-600">{error}</span>}
        </span>
    )
}

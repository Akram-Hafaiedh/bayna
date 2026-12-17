// app/(account)/cart/page.tsx
import type { Metadata } from "next"
import CartView from "@/components/catalogue/CartView"

export const metadata: Metadata = { title: "Cart" }

export default function CartPage() {
    return (
        <div>
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Cart</h1>
            <p className="mt-1 text-sm text-zinc-500">Your order is split per shop — each shop confirms its own part.</p>
            <div className="mt-6">
                <CartView />
            </div>
        </div>
    )
}

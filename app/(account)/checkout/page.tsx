// app/(account)/checkout/page.tsx
import type { Metadata } from "next"
import CheckoutForm from "@/components/catalogue/CheckoutForm"

export const metadata: Metadata = { title: "Checkout" }

export default function CheckoutPage() {
    return (
        <div className="max-w-3xl">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Checkout</h1>
            <p className="mt-1 text-sm text-zinc-500">
                One order, several shops. Each shop confirms its own part — you can follow each one separately.
            </p>
            <div className="mt-6">
                <CheckoutForm />
            </div>
        </div>
    )
}

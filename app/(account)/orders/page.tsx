// app/(account)/orders/page.tsx
import type { Metadata } from "next"
import OrdersView from "@/components/orders/OrdersView"

export const metadata: Metadata = { title: "My orders" }

export default function OrdersPage() {
    return (
        <div>
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">My orders</h1>
            <p className="mt-1 text-sm text-zinc-500">Every shop confirms its own part of your order.</p>
            <div className="mt-6">
                <OrdersView />
            </div>
        </div>
    )
}

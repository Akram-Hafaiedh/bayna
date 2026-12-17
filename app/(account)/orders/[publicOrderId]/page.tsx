// app/(account)/orders/[publicOrderId]/page.tsx
import type { Metadata } from "next"
import OrderDetailView from "@/components/orders/OrderDetailView"

export const metadata: Metadata = { title: "Order" }

export default async function OrderPage({ params }: { params: Promise<{ publicOrderId: string }> }) {
    const { publicOrderId } = await params
    return <OrderDetailView publicOrderId={publicOrderId} />
}

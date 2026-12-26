// app/(account)/orders/[publicOrderId]/page.tsx
import { publicT } from "@/lib/i18n/public-pages"
import { getAuthLocale } from "@/lib/i18n/server-locale"
import type { Metadata } from "next"
import { Suspense } from "react"
import OrderDetailView from "@/components/orders/OrderDetailView"

export async function generateMetadata(): Promise<Metadata> {
    const lang = await getAuthLocale()
    return { title: publicT(lang, "order.metaTitle") }
}

type Props = { params: Promise<{ publicOrderId: string }> }

export default function OrderPage({ params }: Props) {
    return (
        <Suspense fallback={<div className="h-96 animate-pulse rounded-[14px] bg-badge-mute-bg" />}>
            <Order params={params} />
        </Suspense>
    )
}

async function Order({ params }: Props) {
    const { publicOrderId } = await params
    return <OrderDetailView publicOrderId={publicOrderId} />
}

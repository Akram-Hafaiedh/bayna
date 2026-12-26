// app/(account)/orders/page.tsx
import { publicT } from "@/lib/i18n/public-pages"
import type { Metadata } from "next"
import Link from "next/link"
import PageHeader from "@/components/account/PageHeader"
import OrdersView from "@/components/orders/OrdersView"
import { getAuthLocale } from "@/lib/i18n/server-locale"
import { accountT } from "@/lib/i18n/account"

export async function generateMetadata(): Promise<Metadata> {
    const lang = await getAuthLocale()
    return { title: publicT(lang, "orders.metaTitle") }
}

export default async function OrdersPage() {
    const lang = await getAuthLocale()
    const t = (key: string) => accountT(lang, key)
    return (
        <>
            <div className="flex flex-wrap items-end justify-between gap-x-6">
                <PageHeader title={t("orders.title")} subtitle={t("orders.subtitle")} />
                <Link href="/search" className="mb-[22px] inline-flex h-11 items-center rounded-full bg-ink px-5 text-[14.5px] font-bold text-white hover:bg-teal">{t("orders.new")}</Link>
            </div>
            <OrdersView />
        </>
    )
}

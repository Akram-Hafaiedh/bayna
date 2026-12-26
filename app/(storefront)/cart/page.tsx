// app/(storefront)/cart/page.tsx
// "Send your request": everything the buyer picked, how they get it, and their details, on one page.
import { publicT } from "@/lib/i18n/public-pages"
import type { Metadata } from "next"
import { Suspense } from "react"
import { redirect } from "next/navigation"
import { connection } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { getAuthLocale } from "@/lib/i18n/server-locale"
import { STORE_SURFACE, StoreShell } from "@/components/storefront/StoreFrame"
import SendRequest from "@/components/storefront/SendRequest"

export async function generateMetadata(): Promise<Metadata> {
    const lang = await getAuthLocale()
    return { title: publicT(lang, "cart.metaTitle") }
}

export default function RequestPage() {
    return (
        <div className={STORE_SURFACE}>
            <Suspense fallback={<div className="h-[420px] animate-pulse bg-warm" />}>
                <RequestContent />
            </Suspense>
        </div>
    )
}

async function RequestContent() {
    await connection()
    const [lang, session] = await Promise.all([getAuthLocale(), auth()])
    const userId = session?.user?.id
    if (!userId) redirect("/login?next=/cart")

    // The last order fills the form in, so a returning buyer only checks it
    const [user, last, lastDelivery] = await Promise.all([
        prisma.user.findUnique({ where: { id: userId }, select: { name: true, phone: true } }),
        prisma.order.findFirst({ where: { buyerId: userId, deletedAt: null }, orderBy: { createdAt: "desc" }, select: { buyerName: true, buyerPhone: true } }),
        prisma.order.findFirst({
            where: { buyerId: userId, deletedAt: null, deliveryGovernorate: { not: null } },
            orderBy: { createdAt: "desc" },
            select: { deliveryGovernorate: true, deliveryCity: true, deliveryAddress: true },
        }),
    ])

    return (
        <StoreShell lang={lang} signedIn role={session.user.role}>
            <SendRequest
                initial={{
                    name: last?.buyerName ?? user?.name ?? "",
                    phone: last?.buyerPhone ?? user?.phone ?? "",
                    governorate: lastDelivery?.deliveryGovernorate ?? "",
                    city: lastDelivery?.deliveryCity ?? "",
                    address: lastDelivery?.deliveryAddress ?? "",
                }}
            />
        </StoreShell>
    )
}

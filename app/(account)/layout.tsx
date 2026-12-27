// app/(account)/layout.tsx
// The personal/buyer side of Bayna (profile, orders, become-shop): the storefront's header and footer,
// because a buyer moves between the shops and their own orders all the time.
import { Suspense } from "react"
import { connection } from "next/server"
import AccountNav from "@/components/account/AccountNav"
import { AccountLocaleProvider } from "@/components/account/AccountLocaleProvider"
import LogoLoader from "@/components/LogoLoader"
import { STORE_SURFACE, StoreShell } from "@/components/storefront/StoreFrame"
import { STORE_WIDTH } from "@/components/storefront/width"
import { auth } from "@/auth"
import { loadMyShops } from "@/lib/access/shops"
import { loadMyBusinesses } from "@/lib/access/my-businesses"
import { pickActiveShop } from "@/lib/access/active-shop"
import { readActiveShopHint } from "@/lib/access/active-cookie"
import { getAuthLocale } from "@/lib/i18n/server-locale"

/** Where "Dashboard" goes: the active shop, else the active company, else nowhere. */
async function dashboardHref(userId: string | undefined): Promise<string | null> {
    if (!userId) return null
    try {
        const [shops, mine] = await Promise.all([loadMyShops(userId), loadMyBusinesses(userId)])
        const activeShopId = pickActiveShop(
            shops.filter((s) => s.status === "ACTIVE").map((s) => s.id),
            await readActiveShopHint()
        )
        const activeShop = activeShopId ? shops.find((s) => s.id === activeShopId) : null
        if (activeShop) return `/shop/${activeShop.publicShopId}`
        const activeBusiness = mine?.businesses.find((b) => b.id === mine.activeId)
        if (activeBusiness) return `/businesses/${activeBusiness.publicBusinessId}`
        return null
    } catch {
        return null
    }
}

export default function AccountLayout({ children }: { children: React.ReactNode }) {
    return (
        <div className={STORE_SURFACE}>
            <Suspense fallback={<LogoLoader />}>
                <Shell>{children}</Shell>
            </Suspense>
        </div>
    )
}

async function Shell({ children }: { children: React.ReactNode }) {
    await connection()
    const [session, locale] = await Promise.all([auth(), getAuthLocale()])
    const home = await dashboardHref(session?.user?.id)
    return (
        <AccountLocaleProvider locale={locale}>
            <StoreShell lang={locale} signedIn={Boolean(session?.user?.id)} role={session?.user?.role}>
                <div className={`${STORE_WIDTH} flex flex-1 flex-col gap-x-8 gap-y-6 pb-16 pt-7 lg:flex-row lg:pt-9`}>
                    <AccountNav home={home} />
                    <main className="min-w-0 flex-1">{children}</main>
                </div>
            </StoreShell>
        </AccountLocaleProvider>
    )
}

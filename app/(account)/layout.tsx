// app/(account)/layout.tsx
// The personal/buyer side of Bayna (profile, orders, cart, checkout, become-shop).
// Same shell language as the back office — AppShell with no sidebar and the
// WorkspaceBar on top — so moving between the two never feels like a different site.
import AppShell from "@/components/shell/AppShell"
import WorkspaceBar from "@/components/shell/WorkspaceBar"
import { AccountLocaleProvider } from "@/components/account/AccountLocaleProvider"
import { auth } from "@/auth"
import { manrope, plexMono, bricolage, plexArabic } from "@/lib/account-fonts"
import { loadMyShops } from "@/lib/access/shops"
import { loadMyBusinesses } from "@/lib/access/my-businesses"
import { pickActiveShop } from "@/lib/access/active-shop"
import { readActiveShopHint } from "@/lib/access/active-cookie"
import { getAuthLocale } from "@/lib/i18n/server-locale"
import { accountT } from "@/lib/i18n/account"

/** Where "Back to dashboard" goes: the active shop, else the active company, else nowhere. */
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

export default async function AccountLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const [session, locale] = await Promise.all([auth(), getAuthLocale()])
    const home = await dashboardHref(session?.user?.id)
    const t = (key: string) => accountT(locale, key)

    const NAV_ITEMS = [
        { href: "/profile", label: t("nav.profile") },
        { href: "/orders", label: t("topbar.orders") },
        { href: "/cart", label: t("topbar.cart") },
        { href: "/checkout", label: t("common.checkout") },
        { href: "/become-shop", label: t("nav.becomeShop") },
    ]

    return (
        <AccountLocaleProvider locale={locale}>
        <AppShell
            sidebar={null}
            contentClassName={`${manrope.variable} ${plexMono.variable} ${bricolage.variable} ${plexArabic.variable} font-account mx-auto w-full max-w-[1536px] bg-[#F1EEE5] px-4 py-8 text-[#0A2A30] sm:px-6 lg:px-8`}
            bar={
                <WorkspaceBar
                    companyName={t("topbar.account")}
                    userName={session?.user?.name ?? null}
                    userEmail={session?.user?.email ?? null}
                    navItems={NAV_ITEMS}
                    links={[
                        ...(home ? [{ href: home, label: t("topbar.dashboard") }] : []),
                        { href: "/orders", label: t("topbar.orders") },
                        { href: "/cart", label: t("topbar.cart") },
                    ]}
                    dashboardHref={home}
                    searchPlaceholder={t("topbar.search")}
                    containerClassName="mx-auto flex min-h-16 w-full max-w-4xl items-center gap-4 px-4 py-2.5 sm:max-w-5xl md:max-w-6xl lg:max-w-7xl xl:max-w-screen-xl 2xl:max-w-screen-2xl"
                />
            }
        >
            {children}
        </AppShell>
        </AccountLocaleProvider>
    )
}

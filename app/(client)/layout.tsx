// app/(client)/layout.tsx
// The buyer dashboard. Same shell language as the back office and the account
// area — AppShell with no sidebar and the WorkspaceBar on top.
import AppShell from "@/components/shell/AppShell"
import WorkspaceBar from "@/components/shell/WorkspaceBar"
import { auth } from "@/auth"

const NAV_ITEMS = [
    { href: "/dashboard", label: "Overview" },
    { href: "/orders", label: "Orders" },
    { href: "/cart", label: "Cart" },
]

export default async function ClientLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const session = await auth()

    return (
        <AppShell
            sidebar={null}
            contentClassName="mx-auto w-full max-w-4xl px-4 py-8 sm:max-w-5xl md:max-w-6xl lg:max-w-7xl xl:max-w-screen-xl 2xl:max-w-screen-2xl"
            bar={
                <WorkspaceBar
                    companyName="Dashboard"
                    userName={session?.user?.name ?? null}
                    userEmail={session?.user?.email ?? null}
                    navItems={NAV_ITEMS}
                    links={[
                        { href: "/orders", label: "Orders" },
                        { href: "/cart", label: "Cart" },
                    ]}
                    searchPlaceholder="Search products and shops"
                />
            }
        >
            {children}
        </AppShell>
    )
}

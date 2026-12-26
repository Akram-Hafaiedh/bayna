// app/(public)/layout.tsx
// Home, search, plans, contact and the legal pages: same header and footer as the shop pages.
import { Suspense } from "react"
import { connection } from "next/server"
import { auth } from "@/auth"
import { getAuthLocale } from "@/lib/i18n/server-locale"
import LogoLoader from "@/components/LogoLoader"
import { STORE_SURFACE, StoreShell } from "@/components/storefront/StoreFrame"

export default function PublicLayout({ children }: { children: React.ReactNode }) {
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
    const [lang, session] = await Promise.all([getAuthLocale(), auth()])
    return (
        <StoreShell lang={lang} signedIn={Boolean(session?.user?.id)} role={session?.user?.role}>
            <main className="flex-1">{children}</main>
        </StoreShell>
    )
}

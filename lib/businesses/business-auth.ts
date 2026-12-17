// lib/businesses/business-auth.ts
// Helper for the Business area's Server Component pages (call inside a <Suspense> boundary).
// The business is named by its public id in the URL (/businesses/[publicBusinessId]); this resolves
// it against the businesses the person holds a business-level role in and sends anyone else to
// their own active business. Pages only use this to decide what to show: every API route checks
// permissions itself.
import { connection } from "next/server"
import { redirect } from "next/navigation"
import { Role } from "@/app/generated/prisma/enums"
import { requireRole } from "@/lib/auth/session"
import { loadMyBusinesses, type MyBusiness } from "@/lib/access/my-businesses"
import type { Access } from "@/lib/access/load"

export async function requireBusinessArea(publicBusinessId: string): Promise<{
    userId: string
    access: Access
    business: MyBusiness
    businesses: MyBusiness[]
}> {
    await connection()
    const user = await requireRole([Role.COMPANY])
    const mine = await loadMyBusinesses(user.id)
    if (!mine) redirect("/shop")
    const business = mine.businesses.find((b) => b.publicBusinessId === publicBusinessId)
    if (!business) {
        const fallback = mine.businesses.find((b) => b.id === mine.activeId) ?? mine.businesses[0]
        redirect(fallback ? `/businesses/${fallback.publicBusinessId}` : "/shop")
    }
    return { userId: user.id, access: mine.access, business, businesses: mine.businesses }
}

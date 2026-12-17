import { Suspense } from "react"
import { redirect } from "next/navigation"
import { connection } from "next/server"
import { Role } from "@/app/generated/prisma/enums"
import { requireRole } from "@/lib/auth/session"
import { loadMyBusinesses } from "@/lib/access/my-businesses"

// Legacy /business/* addresses: the business area moved to /businesses/[publicBusinessId]/*.
// Send the person to their active business (the one the picker last chose, or the business of
// the shop they are working in) and keep the rest of the path (/business/shops -> .../shops).
export default function LegacyBusinessRedirect({ params }: { params: Promise<{ slug?: string[] }> }) {
    return (
        <Suspense fallback={null}>
            <Redirect params={params} />
        </Suspense>
    )
}

async function Redirect({ params }: { params: Promise<{ slug?: string[] }> }): Promise<never> {
    const { slug } = await params
    await connection()
    const user = await requireRole([Role.COMPANY])

    const mine = await loadMyBusinesses(user.id)
    if (!mine) redirect("/shop")
    const business = mine.businesses.find((b) => b.id === mine.activeId) ?? mine.businesses[0]
    const rest = slug && slug.length > 0 ? `/${slug.join("/")}` : ""
    redirect(`/businesses/${business.publicBusinessId}${rest}`)
}

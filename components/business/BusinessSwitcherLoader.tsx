// components/business/BusinessSwitcherLoader.tsx
// Server part of the business picker: loads the person's businesses. Render it inside <Suspense>.
// The business named in the URL is the active one — it is only shown when the person really
// belongs to it (requireBusinessArea already checked).
import { connection } from "next/server"
import { auth } from "@/auth"
import { loadMyBusinesses } from "@/lib/access/my-businesses"
import BusinessSwitcher from "./BusinessSwitcher"

export default async function BusinessSwitcherLoader({ publicBusinessId }: { publicBusinessId: string }) {
    await connection()
    const session = await auth()
    if (!session?.user?.id) return null
    const mine = await loadMyBusinesses(session.user.id)
    if (!mine || !mine.businesses.some((b) => b.publicBusinessId === publicBusinessId)) return null
    return <BusinessSwitcher businesses={mine.businesses} activePublicId={publicBusinessId} />
}

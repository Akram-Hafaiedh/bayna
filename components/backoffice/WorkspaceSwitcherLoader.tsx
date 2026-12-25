// components/backoffice/WorkspaceSwitcherLoader.tsx
// Server part of the workspace switcher: gathers companies, shops, plans and order
// counts, then hands them to the client popover. Render inside <Suspense>.
import { connection } from "next/server"
import { auth } from "@/auth"
import { loadWorkspaceSwitcher } from "@/lib/backoffice/switcher-data"
import WorkspaceSwitcher from "./WorkspaceSwitcher"

export default async function WorkspaceSwitcherLoader() {
    await connection()
    const session = await auth()
    if (!session?.user?.id) return null

    const data = await loadWorkspaceSwitcher(session.user.id)
    if (!data || data.companies.length === 0) return null
    return <WorkspaceSwitcher data={data} />
}

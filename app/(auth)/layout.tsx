import { Suspense } from "react"
import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { Role } from "@/app/generated/prisma/enums"
import AuthShell from "@/components/auth/AuthShell"
import { connection } from "next/server"

export default function AuthLayout({
    children,
}: {
    children: React.ReactNode
}) {
    return (
        <Suspense fallback={<AuthShell>{children}</AuthShell>}>
            <AuthGate>{children}</AuthGate>
        </Suspense>
    )
}

async function AuthGate({ children }: { children: React.ReactNode }) {
    await connection()
    const session = await auth()

    if (session?.user?.id) {
        const role = session.user.role as Role
        if (role === Role.ADMIN) redirect("/admin/dashboard")
        if (role === Role.COMPANY) redirect("/shop")
        redirect("/dashboard")
    }

    return <AuthShell>{children}</AuthShell>
}

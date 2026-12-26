// app/api/profile/password/route.ts
import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import bcrypt from "bcryptjs"
import { withAudit } from "@/lib/audit/run"
import { actorFromSession, requestMeta } from "@/lib/audit/actor"
import { notifications, notify } from "@/lib/notifications"

export async function POST(req: Request) {
    try {
        const session = await auth()
        if (!session?.user?.id) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
        }

        const { currentPassword, newPassword } = await req.json()

        if (!currentPassword || !newPassword) {
            return NextResponse.json(
                { error: "Current and new password are required" },
                { status: 400 }
            )
        }

        if (newPassword.length < 6) {
            return NextResponse.json(
                { error: "New password must be at least 6 characters" },
                { status: 400 }
            )
        }

        const user = await prisma.user.findUnique({
            where: { id: session.user.id },
        })

        if (!user?.password) {
            return NextResponse.json(
                { error: "Password login is not available for this account" },
                { status: 400 }
            )
        }

        const isValid = await bcrypt.compare(currentPassword, user.password)
        if (!isValid) {
            return NextResponse.json(
                { error: "Current password is incorrect" },
                { status: 400 }
            )
        }

        const hashedPassword = await bcrypt.hash(newPassword, 12)

        await withAudit(actorFromSession(session, requestMeta(req)), async (tx) => {
            await tx.user.update({
                where: { id: user.id },
                data: {
                    password: hashedPassword,
                    passwordChangedAt: new Date(),
                },
            })
            await notify(tx, user.id, notifications.passwordChanged())
        })

        return NextResponse.json({
            message: "Password updated successfully",
            loginSessionId: (session as { loginSessionId?: string }).loginSessionId,
        })
    } catch (error) {
        console.error("Change password error:", error)
        return NextResponse.json(
            { error: "Something went wrong" },
            { status: 500 }
        )
    }
}

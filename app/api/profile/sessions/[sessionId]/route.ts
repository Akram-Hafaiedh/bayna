// app/api/profile/sessions/[sessionId]/route.ts
// DELETE: sign one of the person's own devices out. It is out at its next request (auth.ts checks revokedAt).
import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { withAudit } from "@/lib/audit/run"
import { actorFromSession, requestMeta } from "@/lib/audit/actor"

export async function DELETE(req: Request, { params }: { params: Promise<{ sessionId: string }> }) {
    try {
        const session = await auth()
        if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
        const userId = session.user.id
        const { sessionId } = await params
        const { count } = await withAudit(actorFromSession(session, requestMeta(req)), (tx) =>
            tx.loginSession.updateMany({ where: { id: sessionId, userId, revokedAt: null }, data: { revokedAt: new Date() } })
        )
        if (count === 0) return NextResponse.json({ error: "Device not found" }, { status: 404 })
        return NextResponse.json({ ok: true })
    } catch (error) {
        console.error("Revoke session error:", error)
        return NextResponse.json({ error: "Something went wrong" }, { status: 500 })
    }
}

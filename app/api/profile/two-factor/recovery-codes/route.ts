// app/api/profile/two-factor/recovery-codes/route.ts
// POST { password, code }: a new set of recovery codes. The old ones stop working.
import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { logActivity, withAudit } from "@/lib/audit/run"
import { actorFromSession, requestMeta } from "@/lib/audit/actor"
import { newRecoveryCodes, recoveryHash } from "@/lib/auth/two-factor"
import { refuseUnlessProven, twoFactorState } from "@/lib/auth/two-factor-actions"

export async function POST(req: Request) {
    try {
        const session = await auth()
        if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
        const userId = session.user.id
        if (!(await twoFactorState(userId)).enabled) return NextResponse.json({ error: "Two-step verification is not on" }, { status: 409 })

        const refused = await refuseUnlessProven(userId, (await req.json().catch(() => null)) ?? {}, true)
        if (refused) return refused

        const recoveryCodes = newRecoveryCodes()
        const actor = actorFromSession(session, requestMeta(req))
        await withAudit(actor, async (tx) => {
            await tx.userTwoFactor.update({ where: { userId }, data: { recoveryHashes: recoveryCodes.map((c) => recoveryHash(c)!) } })
            await logActivity(tx, actor, { entityType: "User", entityId: userId, action: "RECOVERY_CODES_RENEWED", note: "New recovery codes" })
        })
        return NextResponse.json({ recoveryCodes }, { headers: { "Cache-Control": "no-store" } })
    } catch (error) {
        console.error("Recovery codes error:", error)
        return NextResponse.json({ error: "Something went wrong" }, { status: 500 })
    }
}

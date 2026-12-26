// app/api/profile/two-factor/confirm/route.ts
// POST { code }: the person typed the first code from their app, so it works: two-step verification is now on.
// Answers with the recovery codes. This is the only time they can be read.
import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { logActivity, withAudit } from "@/lib/audit/run"
import { actorFromSession, requestMeta } from "@/lib/audit/actor"
import { matchCode, newRecoveryCodes, openSecret, recoveryHash } from "@/lib/auth/two-factor"
import { notifications, notify } from "@/lib/notifications"
import { RATE, checkRateLimits, recordRateLimits, tooManyRequests } from "@/lib/rate-limit"

export async function POST(req: Request) {
    try {
        const session = await auth()
        if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
        const userId = session.user.id

        const attempt = [{ policy: RATE.twoFactorUser, subject: userId }]
        const limited = await checkRateLimits(attempt)
        if (!limited.ok) return tooManyRequests(limited.retryAfterSec)

        const row = await prisma.userTwoFactor.findUnique({ where: { userId } })
        const secret = row && !row.enabledAt ? openSecret(row.secret) : null
        if (!row || !secret) return NextResponse.json({ error: "Start the setup again", code: "start_again" }, { status: 409 })

        const { code } = (await req.json().catch(() => null)) ?? {}
        const step = typeof code === "string" ? matchCode(secret, code) : null
        if (step === null) {
            await recordRateLimits(attempt)
            return NextResponse.json({ error: "Wrong code", code: "wrong_code" }, { status: 400 })
        }

        const recoveryCodes = newRecoveryCodes()
        const actor = actorFromSession(session, requestMeta(req))
        const on = await withAudit(actor, async (tx) => {
            // The secret must still be the one that was checked, and not confirmed twice
            const { count } = await tx.userTwoFactor.updateMany({
                where: { userId, enabledAt: null, secret: row.secret },
                data: { enabledAt: new Date(), lastUsedStep: step, recoveryHashes: recoveryCodes.map((c) => recoveryHash(c)!) },
            })
            if (count === 0) return false
            await logActivity(tx, actor, { entityType: "User", entityId: userId, action: "TWO_FACTOR_ON", note: "Two-step verification turned on" })
            await notify(tx, userId, notifications.twoFactorOn())
            return true
        })
        if (!on) return NextResponse.json({ error: "Start the setup again", code: "start_again" }, { status: 409 })
        return NextResponse.json({ enabled: true, recoveryCodes }, { headers: { "Cache-Control": "no-store" } })
    } catch (error) {
        console.error("Two-step confirm error:", error)
        return NextResponse.json({ error: "Something went wrong" }, { status: 500 })
    }
}

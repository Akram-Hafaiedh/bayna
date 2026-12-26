// lib/auth/two-factor-actions.ts
// The state of two-step verification: is it on, use a code, start, confirm, turn off. Server only.
import bcrypt from "bcryptjs"
import type { Tx } from "@/lib/audit/run"
import { prisma } from "@/lib/prisma"
import { RATE, checkRateLimits, clearRateLimit, recordRateLimits, tooManyRequests } from "@/lib/rate-limit"
import { matchCode, openSecret, recoveryHash } from "./two-factor"

export type SecondFactor = { ok: true; recovery: boolean; left: number } | { ok: false }

export async function twoFactorState(userId: string) {
    const row = await prisma.userTwoFactor.findUnique({ where: { userId }, select: { enabledAt: true, recoveryHashes: true } })
    return row?.enabledAt
        ? { enabled: true as const, enabledAt: row.enabledAt, recoveryLeft: row.recoveryHashes.length }
        : { enabled: false as const, enabledAt: null, recoveryLeft: 0 }
}

/**
 * Use up one code: six digits from the app, or a recovery code. Both are taken with a conditional update, so the same
 * code sent twice at the same moment works only once.
 */
export async function takeSecondFactor(db: Tx | typeof prisma, userId: string, code: string): Promise<SecondFactor> {
    const row = await db.userTwoFactor.findUnique({ where: { userId } })
    if (!row?.enabledAt) return { ok: false }

    const secret = openSecret(row.secret)
    const step = secret ? matchCode(secret, code, row.lastUsedStep) : null
    if (step !== null) {
        const taken = await db.userTwoFactor.updateMany({ where: { userId, lastUsedStep: { lt: step } }, data: { lastUsedStep: step } })
        return taken.count === 1 ? { ok: true, recovery: false, left: row.recoveryHashes.length } : { ok: false }
    }

    const hash = recoveryHash(code)
    if (!hash || !row.recoveryHashes.includes(hash)) return { ok: false }
    const taken = await db.$executeRaw`
        UPDATE "UserTwoFactor" SET "recoveryHashes" = array_remove("recoveryHashes", ${hash})
        WHERE "userId" = ${userId} AND ${hash} = ANY("recoveryHashes")`
    return taken === 1 ? { ok: true, recovery: true, left: row.recoveryHashes.length - 1 } : { ok: false }
}

/**
 * The checks before two-step verification is started, turned off or given new codes: the password, and a code when it is
 * already on. Wrong tries are counted per person. Returns the answer to send back, or null when all is well.
 */
export async function refuseUnlessProven(userId: string, body: { password?: unknown; code?: unknown }, needsCode: boolean): Promise<Response | null> {
    const attempt = [{ policy: RATE.twoFactorUser, subject: userId }]
    const limited = await checkRateLimits(attempt)
    if (!limited.ok) return tooManyRequests(limited.retryAfterSec)

    const user = await prisma.user.findUnique({ where: { id: userId }, select: { password: true } })
    if (!user?.password) return Response.json({ error: "Set a password first", code: "no_password" }, { status: 400 })
    if (typeof body.password !== "string" || !(await bcrypt.compare(body.password, user.password))) {
        await recordRateLimits(attempt)
        return Response.json({ error: "Wrong password", code: "wrong_password" }, { status: 400 })
    }
    if (needsCode && !(typeof body.code === "string" && (await takeSecondFactor(prisma, userId, body.code)).ok)) {
        await recordRateLimits(attempt)
        return Response.json({ error: "Wrong code", code: "wrong_code" }, { status: 400 })
    }
    await clearRateLimit(RATE.twoFactorUser, userId)
    return null
}

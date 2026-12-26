// app/api/profile/two-factor/route.ts
// The signed-in person's own two-step verification.
//   GET                      is it on, since when, how many recovery codes are left
//   POST   { password }      start: a new secret and its QR code. Nothing changes at sign-in until /confirm
//   DELETE { password, code } turn it off
import { NextResponse } from "next/server"
import qrcode from "qrcode-generator"
import { auth } from "@/auth"
import { logActivity, withAudit } from "@/lib/audit/run"
import { actorFromSession, requestMeta } from "@/lib/audit/actor"
import { newSecret, sealSecret, setupAddress } from "@/lib/auth/two-factor"
import { refuseUnlessProven, twoFactorState } from "@/lib/auth/two-factor-actions"
import { notifications, notify } from "@/lib/notifications"

const failed = (what: string, error: unknown) => {
    console.error(`${what} error:`, error)
    return NextResponse.json({ error: "Something went wrong" }, { status: 500 })
}

export async function GET() {
    try {
        const session = await auth()
        if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
        return NextResponse.json(await twoFactorState(session.user.id))
    } catch (error) {
        return failed("Two-step state", error)
    }
}

/** The dark squares as one SVG path, so the page draws the code itself and the secret is never sent to another site. */
function qrPath(text: string) {
    const qr = qrcode(0, "M")
    qr.addData(text)
    qr.make()
    const size = qr.getModuleCount()
    let path = ""
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (qr.isDark(y, x)) path += `M${x} ${y}h1v1h-1z`
    return { size, path }
}

export async function POST(req: Request) {
    try {
        const session = await auth()
        if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
        const userId = session.user.id
        if ((await twoFactorState(userId)).enabled) return NextResponse.json({ error: "Two-step verification is already on" }, { status: 409 })

        const refused = await refuseUnlessProven(userId, (await req.json().catch(() => null)) ?? {}, false)
        if (refused) return refused

        const secret = newSecret()
        const fresh = { secret: sealSecret(secret), lastUsedStep: 0, recoveryHashes: [] }
        await withAudit(actorFromSession(session, requestMeta(req)), (tx) =>
            tx.userTwoFactor.upsert({ where: { userId }, create: { userId, ...fresh }, update: { ...fresh, enabledAt: null } })
        )
        return NextResponse.json({ secret, qr: qrPath(setupAddress(secret, session.user.email ?? "")) }, { headers: { "Cache-Control": "no-store" } })
    } catch (error) {
        return failed("Two-step start", error)
    }
}

export async function DELETE(req: Request) {
    try {
        const session = await auth()
        if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
        const userId = session.user.id
        if (!(await twoFactorState(userId)).enabled) return NextResponse.json({ error: "Two-step verification is not on" }, { status: 409 })

        const refused = await refuseUnlessProven(userId, (await req.json().catch(() => null)) ?? {}, true)
        if (refused) return refused

        const actor = actorFromSession(session, requestMeta(req))
        await withAudit(actor, async (tx) => {
            await tx.userTwoFactor.deleteMany({ where: { userId } })
            await logActivity(tx, actor, { entityType: "User", entityId: userId, action: "TWO_FACTOR_OFF", note: "Two-step verification turned off" })
            await notify(tx, userId, notifications.twoFactorOff())
        })
        return NextResponse.json({ enabled: false })
    } catch (error) {
        return failed("Two-step off", error)
    }
}

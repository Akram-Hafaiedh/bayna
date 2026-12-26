// app/api/profile/photo/route.ts
// The signed-in person's own photo. POST sends the JPEG itself (made small by the page); DELETE removes it.
import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { withAudit } from "@/lib/audit/run"
import { actorFromSession, requestMeta } from "@/lib/audit/actor"
import { PHOTO_MAX_BYTES, isSmallJpeg, photoPath } from "@/lib/account/photo"

export async function POST(req: Request) {
    try {
        const session = await auth()
        if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
        const userId = session.user.id

        if (Number(req.headers.get("content-length")) > PHOTO_MAX_BYTES) return NextResponse.json({ error: "The photo is too large" }, { status: 413 })
        const data = new Uint8Array(await req.arrayBuffer())
        if (!isSmallJpeg(data)) return NextResponse.json({ error: "Send a small JPEG photo" }, { status: 400 })

        const image = await withAudit(actorFromSession(session, requestMeta(req)), async (tx) => {
            // A new row, so a new address: a browser that kept the old photo asks for the new one
            await tx.userPhoto.deleteMany({ where: { userId } })
            const photo = await tx.userPhoto.create({ data: { userId, data }, select: { publicPhotoId: true } })
            const path = photoPath(photo.publicPhotoId)
            await tx.user.update({ where: { id: userId }, data: { image: path } })
            return path
        })
        return NextResponse.json({ image })
    } catch (error) {
        console.error("Upload photo error:", error)
        return NextResponse.json({ error: "Something went wrong" }, { status: 500 })
    }
}

export async function DELETE(req: Request) {
    try {
        const session = await auth()
        if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
        const userId = session.user.id
        await withAudit(actorFromSession(session, requestMeta(req)), async (tx) => {
            await tx.userPhoto.deleteMany({ where: { userId } })
            await tx.user.update({ where: { id: userId }, data: { image: null } })
        })
        return NextResponse.json({ image: null })
    } catch (error) {
        console.error("Remove photo error:", error)
        return NextResponse.json({ error: "Something went wrong" }, { status: 500 })
    }
}

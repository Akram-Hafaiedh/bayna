// app/api/admin/catalog/photos/route.ts
// POST one standard photo for a catalogue item, sent like a shop's photo (app/api/shop/photos).
import { NextResponse } from "next/server"
import { requirePlatform } from "@/lib/access/guard"
import { CATALOGUE_FOLDER } from "@/lib/photos/photo-rules"
import { receivePhoto } from "@/lib/photos/photos"

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })

export async function POST(req: Request) {
    try {
        let guard = await requirePlatform("catalog.item.update", req)
        if (!guard.ok && guard.status === 403) guard = await requirePlatform("catalog.item.create", req)
        if (!guard.ok) return bad(guard.error, guard.status)
        const got = await receivePhoto(req, CATALOGUE_FOLDER)
        return got.ok ? NextResponse.json({ photo: got.photo }, { status: 201 }) : bad(got.error, got.status)
    } catch (error) {
        console.error("Upload catalogue photo error:", error)
        return bad("Something went wrong", 500)
    }
}

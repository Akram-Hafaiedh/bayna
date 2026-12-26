// app/api/photos/[publicPhotoId]/route.ts
// A profile photo, for signed-in people only. The address changes at every upload, so the browser may keep it.
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"

export async function GET(_req: Request, { params }: { params: Promise<{ publicPhotoId: string }> }) {
    const session = await auth()
    if (!session?.user?.id) return new Response(null, { status: 401 })
    const photo = await prisma.userPhoto.findUnique({ where: { publicPhotoId: (await params).publicPhotoId }, select: { data: true } })
    if (!photo) return new Response(null, { status: 404 })
    return new Response(photo.data, {
        headers: {
            "Content-Type": "image/jpeg",
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, max-age=86400, immutable",
        },
    })
}

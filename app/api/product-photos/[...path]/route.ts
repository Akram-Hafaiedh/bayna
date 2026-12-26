// app/api/product-photos/[...path]/route.ts
// A product photo kept in the folder (see lib/photos/storage.ts). Public, like the shop pages that show it. A changed
// photo gets a new address, so browsers may keep it for good.
import { isPhotoFile } from "@/lib/photos/photo-rules"
import { readFromFolder } from "@/lib/photos/storage"

export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
    const file = (await params).path.join("/")
    const bytes = isPhotoFile(file) ? await readFromFolder(file) : null
    if (!bytes) return new Response(null, { status: 404 })
    return new Response(bytes, {
        headers: { "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff", "Cache-Control": "public, max-age=31536000, immutable" },
    })
}

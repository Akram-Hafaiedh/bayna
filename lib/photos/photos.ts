// lib/photos/photos.ts
// Product photos on the server: their addresses, receiving an upload, and deleting files nothing uses any more.
import { randomBytes } from "node:crypto"
import { prisma } from "@/lib/prisma"
import { isJpeg, isPhotoKey, photoFile, PHOTO_SIZES, type PhotoSize } from "./photo-rules"
import { photosBase, photoStorage } from "./storage"

export type Photo = { small: string; large: string }

/** A value that is not one of our keys is a full address and is used as it is. */
export const photoUrl = (key: string, size: PhotoSize) => (isPhotoKey(key) ? `${photosBase()}/${photoFile(key, size)}` : key)

/** What buyers see: the shop's own photos, else the standard ones of the catalogue item. */
export function photosOf(own: string[], catalogue: string[] = []): Photo[] {
    return (own.length > 0 ? own : catalogue).map((k) => ({ small: photoUrl(k, "small"), large: photoUrl(k, "large") }))
}

/** One photo for a list; null when there is none. */
export const mainPhoto = (own: string[], catalogue: string[] = []): string | null => photosOf(own, catalogue)[0]?.small ?? null

/** For the forms: the key to send back, and the address to show. */
export const editablePhotos = (keys: string[]) => keys.map((key) => ({ key, url: photoUrl(key, "small") }))

/** Reads an upload (a form with a `small` and a `large` JPEG), saves both files and returns the new photo. */
export async function receivePhoto(req: Request, folder: string): Promise<{ ok: true; photo: { key: string; url: string } } | { ok: false; error: string; status: number }> {
    const most = PHOTO_SIZES.small.maxBytes + PHOTO_SIZES.large.maxBytes + 4096
    if (Number(req.headers.get("content-length")) > most) return { ok: false, error: "The photo is too large", status: 413 }
    const form = await req.formData().catch(() => null)
    const files: { size: PhotoSize; bytes: Uint8Array<ArrayBuffer> }[] = []
    for (const size of ["large", "small"] as const) {
        const part = form?.get(size)
        const bytes = part instanceof Blob && part.size <= PHOTO_SIZES[size].maxBytes ? new Uint8Array(await part.arrayBuffer()) : null
        if (!bytes || !isJpeg(bytes, PHOTO_SIZES[size].maxBytes)) return { ok: false, error: "Send a JPEG photo in both sizes", status: 400 }
        files.push({ size, bytes })
    }
    const key = `${folder}/${randomBytes(16).toString("hex")}`
    await Promise.all(files.map((f) => photoStorage().put(photoFile(key, f.size), f.bytes)))
    return { ok: true, photo: { key, url: photoUrl(key, "small") } }
}

/** Deletes the files of photos that were taken off, unless a copied product still shows them. Never fails the save. */
export async function deleteUnused(before: string[], after: string[]) {
    for (const key of before.filter((k) => isPhotoKey(k) && !after.includes(k))) {
        try {
            const where = { images: { has: key } }
            const [products, items] = await Promise.all([prisma.product.count({ where }), prisma.catalogItem.count({ where })])
            if (products + items > 0) continue
            await Promise.all((["small", "large"] as const).map((s) => photoStorage().remove(photoFile(key, s))))
        } catch (error) {
            console.error("Photo file not deleted:", key, error)
        }
    }
}

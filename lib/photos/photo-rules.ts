// lib/photos/photo-rules.ts
// The rules for product photos, shared by the forms (which make them) and the API (which checks them). Pure.
// Product.images and CatalogItem.images hold keys, not addresses: "shops/<publicShopId>/<random>" or
// "catalogue/<random>". Each key has two files, a small one for lists and a large one to look at.

export const MAX_PHOTOS = 5

export type PhotoSize = "small" | "large"
/** The longest side in pixels, and the most a file may weigh */
export const PHOTO_SIZES: Record<PhotoSize, { side: number; maxBytes: number; suffix: string }> = {
    small: { side: 480, maxBytes: 120 * 1024, suffix: "s" },
    large: { side: 1400, maxBytes: 600 * 1024, suffix: "l" },
}

export const shopFolder = (publicShopId: string) => `shops/${publicShopId}`
export const CATALOGUE_FOLDER = "catalogue"

const KEY = /^(?:shops\/[A-Za-z0-9_-]{1,64}|catalogue)\/[a-f0-9]{32}$/
const FILE = /^((?:shops\/[A-Za-z0-9_-]{1,64}|catalogue)\/[a-f0-9]{32})-[sl]\.jpg$/

export const isPhotoKey = (v: unknown): v is string => typeof v === "string" && KEY.test(v)
export const isPhotoFile = (v: string) => FILE.test(v)
export const photoFile = (key: string, size: PhotoSize) => `${key}-${PHOTO_SIZES[size].suffix}.jpg`

/** A JPEG starts with FF D8 FF and ends with FF D9, whatever the sender calls it. */
export function isJpeg(b: Uint8Array, maxBytes: number): boolean {
    const n = b.length
    return n > 100 && n <= maxBytes && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff && b[n - 2] === 0xff && b[n - 1] === 0xd9
}

/**
 * The photos a form sends, in order. New ones must sit in `folder`, so nobody can attach another shop's file or an
 * outside address; the ones the product already has are always accepted.
 */
export function parsePhotos(raw: unknown, folder: string, current: string[] = []): { ok: true; value: string[] } | { ok: false; error: string } {
    if (!Array.isArray(raw)) return { ok: false, error: "Photos must be a list" }
    if (raw.length > MAX_PHOTOS) return { ok: false, error: `At most ${MAX_PHOTOS} photos` }
    if (new Set(raw).size !== raw.length) return { ok: false, error: "The same photo is there twice" }
    for (const k of raw) {
        if (typeof k === "string" && current.includes(k)) continue
        if (!isPhotoKey(k) || !k.startsWith(`${folder}/`)) return { ok: false, error: "Unknown photo" }
    }
    return { ok: true, value: raw as string[] }
}

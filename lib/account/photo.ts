// lib/account/photo.ts
// The rules for a profile photo, shared by the page (which makes it) and the API (which checks it). Pure.

/** The browser cuts a square of this many pixels and saves it as JPEG, which also drops the camera's hidden details. */
export const PHOTO_SIZE = 320
export const PHOTO_MAX_BYTES = 200 * 1024

export const photoPath = (publicPhotoId: string) => `/api/photos/${publicPhotoId}`

/** A JPEG starts with FF D8 FF and ends with FF D9, whatever the sender calls it. */
export function isSmallJpeg(bytes: Uint8Array): boolean {
    const n = bytes.length
    return n > 100 && n <= PHOTO_MAX_BYTES && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff && bytes[n - 2] === 0xff && bytes[n - 1] === 0xd9
}

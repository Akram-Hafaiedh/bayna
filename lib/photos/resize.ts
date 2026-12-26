// lib/photos/resize.ts
// Browser only: makes the two JPEGs of a photo from the file a person chose. Drawing it again also drops the
// camera's hidden details (place, phone model).
import { PHOTO_SIZES, type PhotoSize } from "./photo-rules"

async function draw(picture: ImageBitmap, size: PhotoSize): Promise<Blob> {
    const { side, maxBytes } = PHOTO_SIZES[size]
    const scale = Math.min(1, side / Math.max(picture.width, picture.height))
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, Math.round(picture.width * scale))
    canvas.height = Math.max(1, Math.round(picture.height * scale))
    const pen = canvas.getContext("2d")!
    // A see-through PNG gets a white background: JPEG has no transparency
    pen.fillStyle = "#fff"
    pen.fillRect(0, 0, canvas.width, canvas.height)
    pen.imageSmoothingQuality = "high"
    pen.drawImage(picture, 0, 0, canvas.width, canvas.height)
    for (const quality of [0.82, 0.7, 0.55, 0.4]) {
        const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality))
        if (blob && blob.size <= maxBytes) return blob
    }
    throw new Error("Too large")
}

/** Throws when the file is not a picture the browser can read. */
export async function makePhoto(file: File): Promise<Record<PhotoSize, Blob>> {
    const picture = await createImageBitmap(file, { imageOrientation: "from-image" })
    try {
        return { small: await draw(picture, "small"), large: await draw(picture, "large") }
    } finally {
        picture.close()
    }
}

// lib/photos/storage.ts
// Where the photo files are kept. PHOTOS_STORAGE chooses: "folder" (default, .data/photos on this computer, served by
// /api/product-photos) or "r2" (Cloudflare R2, served from PHOTOS_URL). Nothing else in the app knows which one it is.
// The database holds keys only, so moving means copying the files and changing the setting.
import { mkdir, readFile, rm, writeFile } from "node:fs/promises"
import path from "node:path"
import { AwsClient } from "aws4fetch"

export interface PhotoStorage {
    put(file: string, bytes: Uint8Array<ArrayBuffer>): Promise<void>
    remove(file: string): Promise<void>
}

function need(name: string): string {
    const v = process.env[name]?.trim()
    if (!v) throw new Error(`PHOTOS_STORAGE is "r2" but ${name} is not set`)
    return v
}

const usesR2 = () => process.env.PHOTOS_STORAGE?.trim() === "r2"

/** `file` is always checked by isPhotoFile first or made by photoFile, so it cannot climb out of the folder. */
const onDisk = (file: string) => path.join(/* turbopackIgnore: true */ process.env.PHOTOS_FOLDER?.trim() || path.join(/* turbopackIgnore: true */ process.cwd(), ".data", "photos"), file)

const folder: PhotoStorage = {
    async put(file, bytes) {
        const target = onDisk(file)
        await mkdir(path.dirname(target), { recursive: true })
        await writeFile(target, bytes)
    },
    async remove(file) {
        await rm(onDisk(file), { force: true })
    },
}

async function r2(method: "PUT" | "DELETE", file: string, bytes?: Uint8Array<ArrayBuffer>) {
    const client = new AwsClient({ accessKeyId: need("R2_ACCESS_KEY_ID"), secretAccessKey: need("R2_SECRET_ACCESS_KEY"), service: "s3", region: "auto" })
    const res = await client.fetch(`https://${need("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com/${need("R2_BUCKET")}/${file}`, {
        method,
        body: bytes,
        headers: bytes ? { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable" } : {},
    })
    if (!res.ok) throw new Error(`R2 answered ${res.status} to ${method} ${file}`)
}

const bucket: PhotoStorage = {
    put: (file, bytes) => r2("PUT", file, bytes),
    remove: (file) => r2("DELETE", file),
}

export const photoStorage = (): PhotoStorage => (usesR2() ? bucket : folder)

/** The file from the folder; null when it is not there or the photos are in R2 (then nothing asks this app for them). */
export async function readFromFolder(file: string): Promise<Uint8Array<ArrayBuffer> | null> {
    if (usesR2()) return null
    return readFile(onDisk(file)).then((b) => new Uint8Array(b), () => null)
}

/** The start of every photo's address */
export const photosBase = () => (usesR2() ? need("PHOTOS_URL").replace(/\/+$/, "") : "/api/product-photos")

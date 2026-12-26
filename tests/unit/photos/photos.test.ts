// tests/unit/photos/photos.test.ts
// The rules for product photos, and what is sent to Cloudflare R2 (with a made-up account; nothing leaves the computer).
// Run: npm run test:unit
import { afterEach, expect, test, vi } from "vitest"
import { isJpeg, isPhotoFile, isPhotoKey, parsePhotos, photoFile, shopFolder } from "@/lib/photos/photo-rules"
import { photosBase, photoStorage, readFromFolder } from "@/lib/photos/storage"

const id = (n: number) => String(n).repeat(32)
const mine = (n: number) => `${shopFolder("shopA")}/${id(n)}`

afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
})

test("a shop can only attach its own new photos, and at most five", () => {
    const ok = (raw: unknown, current?: string[]) => parsePhotos(raw, shopFolder("shopA"), current).ok
    expect(ok([])).toBe(true)
    expect(ok([1, 2, 3, 4, 5].map(mine))).toBe(true)
    expect(ok([1, 2, 3, 4, 5, 6].map(mine))).toBe(false)
    expect(ok([mine(1), mine(1)])).toBe(false)
    expect(ok([`shops/shopB/${id(1)}`])).toBe(false)
    expect(ok([`catalogue/${id(1)}`])).toBe(false)
    expect(ok(["https://example.com/x.jpg"])).toBe(false)
    expect(ok(["https://example.com/x.jpg"], ["https://example.com/x.jpg"])).toBe(true)
    expect(ok("nope")).toBe(false)
})

test("file names cannot leave the photos folder", () => {
    expect(isPhotoFile(photoFile(mine(1), "small"))).toBe(true)
    for (const bad of ["../../.env", `shops/../${id(1)}-s.jpg`, `shops/a/b/${id(1)}-s.jpg`, `${mine(1)}.jpg`, `${mine(1)}-s.jpg/..`, `C:/x/${id(1)}-s.jpg`]) expect(isPhotoFile(bad), bad).toBe(false)
    expect(isPhotoKey(mine(1))).toBe(true)
    expect(isPhotoKey(null)).toBe(false)
})

test("only a JPEG of a reasonable size is accepted", () => {
    const jpeg = new Uint8Array(200)
    jpeg.set([0xff, 0xd8, 0xff])
    jpeg.set([0xff, 0xd9], 198)
    expect(isJpeg(jpeg, 1000)).toBe(true)
    expect(isJpeg(jpeg, 150)).toBe(false)
    expect(isJpeg(new TextEncoder().encode("<script>".repeat(40)), 1000)).toBe(false)
})

test("R2: signed requests to the bucket, and addresses on the public site", async () => {
    for (const [k, v] of Object.entries({ PHOTOS_STORAGE: "r2", R2_ACCOUNT_ID: "acc", R2_BUCKET: "photos", R2_ACCESS_KEY_ID: "key", R2_SECRET_ACCESS_KEY: "secret", PHOTOS_URL: "https://photos.example.com/" })) vi.stubEnv(k, v)
    const seen: Request[] = []
    vi.stubGlobal("fetch", async (r: Request) => {
        seen.push(r)
        return new Response(null, { status: r.method === "DELETE" ? 204 : 200 })
    })
    const file = photoFile(mine(1), "large")
    await photoStorage().put(file, new Uint8Array([1, 2, 3]))
    await photoStorage().remove(file)
    expect(seen.map((r) => `${r.method} ${r.url}`)).toEqual([`PUT https://acc.r2.cloudflarestorage.com/photos/${file}`, `DELETE https://acc.r2.cloudflarestorage.com/photos/${file}`])
    expect(seen[0].headers.get("authorization")).toContain("AWS4-HMAC-SHA256 Credential=key/")
    expect(seen[0].headers.get("content-type")).toBe("image/jpeg")
    expect(new Uint8Array(await seen[0].arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]))
    expect(photosBase()).toBe("https://photos.example.com")
    expect(await readFromFolder(file)).toBeNull()

    vi.stubGlobal("fetch", async () => new Response(null, { status: 403 }))
    await expect(photoStorage().put(file, new Uint8Array([1]))).rejects.toThrow("403")
})

test("R2 without its settings says which one is missing", () => {
    vi.stubEnv("PHOTOS_STORAGE", "r2")
    vi.stubEnv("PHOTOS_URL", "")
    expect(() => photosBase()).toThrow("PHOTOS_URL")
})

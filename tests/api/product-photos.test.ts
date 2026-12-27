// tests/api/product-photos.test.ts
// Product photos: who may send one, attaching it, what buyers see, copies, and files deleted when nothing uses them.
// The files go to a folder made for the test. Run: npm run test:api
import { afterAll, afterEach, beforeAll, expect, test } from "vitest"
import { randomUUID } from "node:crypto"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { POST as sendShopPhoto } from "@/app/api/shop/photos/route"
import { POST as sendCataloguePhoto } from "@/app/api/admin/catalog/photos/route"
import { GET as getFile } from "@/app/api/product-photos/[...path]/route"
import { POST as createProduct } from "@/app/api/shop/products/route"
import { GET as readProduct, PATCH as updateProduct } from "@/app/api/shop/products/[publicProductId]/route"
import { POST as cloneProduct } from "@/app/api/shop/products/[publicProductId]/clone/route"
import { PATCH as updateItem } from "@/app/api/admin/catalog/[publicCatalogItemId]/route"
import { listOffersOf } from "@/lib/catalogue/public-catalogue"
import { SHOP_NAMES } from "@/prisma/seed/seeders/users"
import { SHOP_HEADER } from "@/lib/shops/shop-paths"
import { call, cleanUp, demo, prisma, purgeTestProducts, signInAs, signOut } from "./helpers"

let folder = ""
let tunis = { id: "", publicShopId: "" }
const asTunis = () => ({ [SHOP_HEADER]: tunis.publicShopId })

beforeAll(async () => {
    folder = await mkdtemp(path.join(tmpdir(), "bayna-photos-"))
    process.env.PHOTOS_FOLDER = folder
    tunis = await prisma.shop.findFirstOrThrow({ where: { name: SHOP_NAMES.tunis }, select: { id: true, publicShopId: true } })
})
afterEach(() => signOut())
afterAll(async () => {
    delete process.env.PHOTOS_FOLDER
    await purgeTestProducts()
    await prisma.catalogItem.deleteMany({ where: { slug: { startsWith: "api-test-" } } })
    await prisma.category.deleteMany({ where: { slug: { startsWith: "api-test-" } } })
    await cleanUp()
    await rm(folder, { recursive: true, force: true })
})

function jpeg(size = 300) {
    const b = new Uint8Array(size)
    b.set([0xff, 0xd8, 0xff])
    b.set([0xff, 0xd9], size - 2)
    return new Blob([b], { type: "image/jpeg" })
}

async function send(route: (req: Request) => Promise<Response>, parts: Record<string, Blob> = { small: jpeg(), large: jpeg(900) }) {
    const body = new FormData()
    for (const [k, v] of Object.entries(parts)) body.set(k, v)
    const res = await route(new Request("http://localhost/api/test", { method: "POST", body, headers: asTunis() }))
    const json = (await res.json()) as { photo?: { key: string; url: string }; error?: string }
    return { status: res.status, key: json.photo?.key ?? "", url: json.photo?.url ?? "" }
}
const file = async (key: string, size = "s") => (await getFile(new Request("http://localhost/x"), { params: Promise.resolve({ path: `${key}-${size}.jpg`.split("/") }) })).status

test("who may send photos, and what is refused", async () => {
    expect((await send(sendShopPhoto)).status).toBe(401)
    await signInAs(demo("client"))
    expect((await send(sendShopPhoto)).status).toBe(403)
    expect((await send(sendCataloguePhoto)).status).toBe(403)
    await signInAs("carthage@demo.bayna.test")
    expect((await send(sendCataloguePhoto)).status).toBe(403)
    expect((await send(sendShopPhoto, { small: jpeg() })).status).toBe(400)
    expect((await send(sendShopPhoto, { small: jpeg(), large: new Blob(["<svg onload=alert(1)>".repeat(20)]) })).status).toBe(400)
    expect((await send(sendShopPhoto, { small: jpeg(200 * 1024), large: jpeg() })).status).toBe(400)
})

test("a product's photos: add, order, copy, remove", async () => {
    await signInAs("carthage@demo.bayna.test")
    const a = await send(sendShopPhoto)
    const b = await send(sendShopPhoto)
    expect(a.status).toBe(201)
    expect(await file(a.key)).toBe(200)
    expect(await file(a.key, "l")).toBe(200)

    const made = await call(createProduct, { headers: asTunis(), body: { name: `api-test-${randomUUID().slice(0, 8)}`, price: 5, images: [a.key, b.key] } })
    expect(made.status).toBe(201)
    const id = (made.json!.product as { id: string }).id
    const patch = (images: unknown) => call(updateProduct, { method: "PATCH", headers: asTunis(), params: { publicProductId: id }, body: { images } })
    const saved = async () => (await prisma.product.findUniqueOrThrow({ where: { publicProductId: id }, select: { images: true } })).images
    expect(await saved()).toEqual([a.key, b.key])

    const read = await call(readProduct, { method: "GET", headers: asTunis(), params: { publicProductId: id } })
    expect(read.json!.product).not.toHaveProperty("shop")

    // Another shop's file or an outside address is refused and nothing changes
    expect((await patch([`shops/other/${"a".repeat(32)}`])).status).toBe(400)
    expect((await patch(["https://example.com/a.jpg"])).status).toBe(400)
    expect((await patch([b.key, a.key])).status).toBe(200)
    expect(await saved()).toEqual([b.key, a.key])

    // A copy shows the same files, so taking one off the first product keeps the file
    const copy = await call(cloneProduct, { headers: asTunis(), params: { publicProductId: id } })
    const copyId = (copy.json!.product as { id: string }).id
    expect((await patch([b.key])).status).toBe(200)
    expect(await file(a.key)).toBe(200)
    expect((await call(updateProduct, { method: "PATCH", headers: asTunis(), params: { publicProductId: copyId }, body: { images: [] } })).status).toBe(200)
    expect(await file(a.key)).toBe(404)
    expect(await file(b.key)).toBe(200)

    // An edit that says nothing about photos leaves them alone
    expect((await call(updateProduct, { method: "PATCH", headers: asTunis(), params: { publicProductId: id }, body: { brand: "X" } })).status).toBe(200)
    expect(await saved()).toEqual([b.key])
})

test("the catalogue's photo stands in until a shop adds its own", async () => {
    // Its own category and item: the test seed has no catalogue
    const tag = `api-test-${randomUUID().slice(0, 8)}`
    const category = await prisma.category.create({ data: { name: tag, slug: tag } })
    const item = await prisma.catalogItem.create({ data: { name: tag, slug: tag, categoryId: category.id } })
    await signInAs("carthage@demo.bayna.test")
    const made = await call(createProduct, { headers: asTunis(), body: { name: tag, price: 5, stock: 10 } })
    expect(made.status).toBe(201)
    const product = await prisma.product.update({
        where: { publicProductId: (made.json!.product as { id: string }).id },
        data: { catalogItemId: item.id, categoryId: category.id },
        select: { publicProductId: true, listings: { select: { publicListingId: true } }, catalogItemId: true, catalogItem: { select: { publicCatalogItemId: true } } },
    })
    const offer = async () => (await listOffersOf([product.catalogItemId!], null)).find((o) => o.listingId === product.listings[0].publicListingId)!
    expect((await offer()).photos).toEqual([])
    const setItem = (images: string[]) => call(updateItem, { method: "PATCH", params: { publicCatalogItemId: product.catalogItem!.publicCatalogItemId }, body: { images } })
    const setOwn = (images: string[]) => call(updateProduct, { method: "PATCH", headers: asTunis(), params: { publicProductId: product.publicProductId }, body: { images } })

    await signInAs(demo("admin"))
    const standard = await send(sendCataloguePhoto)
    expect(standard.status).toBe(201)
    expect((await setItem([standard.key])).status).toBe(200)
    expect(await offer()).toMatchObject({ ownPhotos: false, photos: [{ small: standard.url }] })

    await signInAs("carthage@demo.bayna.test")
    const own = await send(sendShopPhoto)
    expect((await setOwn([own.key])).status).toBe(200)
    expect(await offer()).toMatchObject({ ownPhotos: true, photos: [{ small: own.url }] })

    expect((await setOwn([])).status).toBe(200)
    await signInAs(demo("admin"))
    expect((await setItem([])).status).toBe(200)
    expect(await file(standard.key)).toBe(404)
})

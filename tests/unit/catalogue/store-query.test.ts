// tests/unit/catalogue/store-query.test.ts
// Run: npm run test:unit
import { test } from "vitest"
import assert from "node:assert/strict"
import { filterCategories, parseStoreQuery, pathOfEach, stockLevel, storeHref, whatsappNumber } from "@/lib/catalogue/store-query"
import { STOREFRONT_STRINGS, storefrontT } from "@/lib/i18n/storefront"
import { decideRoute } from "@/lib/auth/route-access"

test("a shop's public page opens without signing in; its back office does not", () => {
    assert.deepEqual(decideRoute({ pathname: "/stores/abc", user: null }), { type: "next" })
    assert.deepEqual(decideRoute({ pathname: "/shop/abc", user: null }), { type: "redirect", to: "/login" })
})

test("unknown values fall back to the defaults", () => {
    assert.deepEqual(parseStoreQuery({ sort: "popular", page: "-4" }), { q: "", category: null, sort: "name", page: 1 })
    assert.equal(parseStoreQuery({ page: "9e99" }).page, 9)
    assert.equal(parseStoreQuery({ page: "99999999999999999999" }).page, 100_000)
})

test("changing a filter goes back to page 1 and keeps the others", () => {
    const q = parseStoreQuery({ q: "ciment", sort: "newest", page: "3" })
    assert.equal(storeHref("abc", q, { category: "steel" }), "/stores/abc?q=ciment&category=steel&sort=newest")
    assert.equal(storeHref("abc", q, { page: 4 }), "/stores/abc?q=ciment&sort=newest&page=4")
    assert.equal(storeHref("abc", parseStoreQuery({})), "/stores/abc")
})

test("every category finds its path from the top, even with a missing parent or a loop", () => {
    const paths = pathOfEach([
        { id: "a", parentId: null }, { id: "b", parentId: "a" }, { id: "c", parentId: "b" },
        { id: "orphan", parentId: "gone" }, { id: "x", parentId: "y" }, { id: "y", parentId: "x" },
    ])
    assert.deepEqual(paths.get("c"), ["a", "b", "c"])
    assert.deepEqual(paths.get("orphan"), ["orphan"])
    assert.equal(paths.size, 6)
})

test("the filters start where the shop's products differ", () => {
    const got = (...paths: string[][]) => [...filterCategories(paths)]
    assert.deepEqual(got(["a", "b", "x"], ["a", "c"]), ["b", "c"])
    assert.deepEqual(got(["a", "b"], ["z"]), ["a", "z"])
    assert.deepEqual(got(["a", "b", "x"], ["a", "b", "y"]), ["x", "y"])
    assert.deepEqual(got(["a"], ["a", "b"]), []) // some products sit on the shared category itself
    assert.deepEqual(got(["a", "b"]), [])
    assert.deepEqual(got(), [])
})

test("stockLevel and whatsappNumber", () => {
    assert.deepEqual([-1, 0, 1, 10, 11].map(stockLevel), ["out", "out", "low", "low", "ok"])
    assert.equal(whatsappNumber("22 401 877"), "21622401877")
    assert.equal(whatsappNumber("+216 22 401 877"), "21622401877")
    assert.equal(whatsappNumber("0021622401877"), "21622401877")
    assert.equal(whatsappNumber("123"), null)
})

test("French and Arabic have exactly the English strings, with the same placeholders", () => {
    const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort()
    for (const lang of ["fr", "ar"] as const) {
        assert.deepEqual(Object.keys(STOREFRONT_STRINGS[lang]).sort(), Object.keys(STOREFRONT_STRINGS.en).sort())
        for (const [k, v] of Object.entries(STOREFRONT_STRINGS.en)) assert.deepEqual(holes(STOREFRONT_STRINGS[lang][k]), holes(v), `${lang} ${k}`)
    }
    assert.equal(storefrontT("fr", "list.products", { n: 12 }), "12 produits")
})

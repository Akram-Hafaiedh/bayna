// tests/unit/catalogue/compare.test.ts
// Run: npm run test:unit
import { test } from "vitest"
import assert from "node:assert/strict"
import { compareHref, parseCompareQuery, rankOffers, startQuantity, type OfferInput } from "@/lib/catalogue/compare"

const offer = (id: string, over: Partial<OfferInput> = {}) => ({
    id, priceTtc: 10, priceHt: 8, stock: 100, min: 1, decimals: 0, holds: 1, needsPriceReview: false, distanceKm: 10, travel: 8, deliveryFee: null, ...over,
})
const ids = (rows: { offer: { id: string } }[]) => rows.map((r) => r.offer.id).join(",")

test("the address keeps only a known governorate and a sensible quantity", () => {
    assert.deepEqual(parseCompareQuery({ near: "Atlantis", qty: "-3" }), { near: null, quantity: null })
    assert.deepEqual(parseCompareQuery({ near: "Sfax", qty: "4" }), { near: "Sfax", quantity: 4 })
    assert.equal(parseCompareQuery({ qty: "999999999" }).quantity, 1_000_000)
    assert.equal(compareHref("gravel", { near: "Sfax", quantity: 4 }), "/compare/gravel?near=Sfax&qty=4")
    assert.equal(compareHref("gravel", { near: null, quantity: null }), "/compare/gravel")
    assert.equal(compareHref("gravel", { near: null, quantity: 1 }), "/compare/gravel?qty=1")
})

test("the page starts at the smallest quantity a shop really accepts", () => {
    assert.equal(startQuantity([offer("a", { min: 10 }), offer("b", { min: 5 })]), 5)
    assert.equal(startQuantity([offer("out", { stock: 0 }), offer("b", { min: 10 })]), 10)
    assert.equal(startQuantity([offer("few", { min: 10, stock: 4 })]), 1)
    assert.equal(startQuantity([]), 1)
})

test("a dearer shop nearby can beat a cheaper one far away, until the quantity grows", () => {
    const offers = [offer("far", { priceTtc: 9, distanceKm: 100, travel: 80 }), offer("close", { distanceKm: 2, travel: 2 })]
    assert.equal(ids(rankOffers(offers, { near: "Sfax", quantity: 1 })), "close,far")
    assert.equal(ids(rankOffers(offers, { near: "Sfax", quantity: 90 })), "far,close")
    assert.equal(ids(rankOffers(offers, { near: null, quantity: 1 })), "far,close")
})

test("the cheaper of delivery and the trip is used, once for the whole quantity", () => {
    const [r] = rankOffers([offer("a", { deliveryFee: 5 })], { near: "Sfax", quantity: 3 })
    assert.deepEqual(r.move, { by: "delivery", cost: 5 })
    assert.equal(r.total, 35)
    assert.equal(r.goodsHt, 24)
    assert.equal(r.extra, 0)
})

test("a shop with an unknown trip cost never wins", () => {
    const rows = rankOffers([offer("nopin", { priceTtc: 1, distanceKm: null, travel: 0 }), offer("known")], { near: "Sfax", quantity: 1 })
    assert.equal(ids(rows), "known,nopin")
    assert.equal(rows[1].move, null)
    assert.equal(rows[1].extra, null)
})

test("shops that cannot serve the quantity come last, with the reason", () => {
    const rows = rankOffers(
        [offer("out", { stock: 0, priceTtc: 1 }), offer("few", { stock: 3, priceTtc: 2 }), offer("min", { min: 10, priceTtc: 3 }), offer("review", { needsPriceReview: true, priceTtc: 4 }), offer("ok")],
        { near: null, quantity: 5 }
    )
    assert.deepEqual(rows.map((r) => [r.offer.id, r.status]), [["ok", "ok"], ["out", "out"], ["few", "stock"], ["min", "min"], ["review", "review"]])
    assert.equal(rankOffers([offer("out", { stock: 0 })], { near: null, quantity: 1 })[0].extra, null)
})

test("a quantity in kg is turned into whole bags of each shop's own size", () => {
    const rows = rankOffers([offer("b25", { holds: 25, priceTtc: 6 }), offer("b50", { holds: 50, priceTtc: 11 }), offer("b35", { holds: 35, priceTtc: 9 })], { near: null, quantity: 1000 })
    assert.deepEqual(rows.map((r) => [r.offer.id, r.units, r.goodsTtc]), [["b50", 20, 220], ["b25", 40, 240], ["b35", 29, 261]])
})

test("a shop that does not say what its bag holds is listed last, without a trip", () => {
    const [, unknown] = rankOffers([offer("unknown", { holds: null, priceTtc: 1 }), offer("known", { holds: 50 })], { near: "Sfax", quantity: 100 })
    assert.equal(unknown.offer.id, "unknown")
    assert.equal(unknown.status, "content")
    assert.equal(unknown.move, null)
})

test("tons can be compared with decimals", () => {
    assert.equal(parseCompareQuery({ qty: "2,5" }).quantity, 2.5)
    const [r] = rankOffers([offer("t", { decimals: 3, min: 0.001, priceTtc: 480 })], { near: null, quantity: 2.5 })
    assert.equal(r.units, 2.5)
    assert.equal(r.goodsTtc, 1200)
    assert.equal(startQuantity([offer("t", { decimals: 3, min: 0.001 })]), 1)
})

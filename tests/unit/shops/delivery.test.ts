// tests/unit/shops/delivery.test.ts
// Run: npm run test:unit
import { test } from "vitest"
import assert from "node:assert/strict"
import { deliveryFeesOf, deliveryFeeTo, deliveryFormFees } from "@/lib/shops/delivery"

const shop = { offersDelivery: true, deliveryGovernorates: ["Tunis", "Ariana", "Sfax"], deliveryFee: null, deliveryFees: { Tunis: 0, Ariana: 0, Sfax: 90 } }

test("free nearby, paid far away, nothing elsewhere", () => {
    assert.equal(deliveryFeeTo(shop, "Tunis"), 0)
    assert.equal(deliveryFeeTo(shop, "Sfax"), 90)
    assert.equal(deliveryFeeTo(shop, "Gabès"), null)
    assert.equal(deliveryFeeTo(shop, null), null)
    assert.equal(deliveryFeeTo({ ...shop, offersDelivery: false }, "Tunis"), null)
})

test("a shop saved before fees per governorate keeps its single fee", () => {
    const old = { offersDelivery: true, deliveryGovernorates: ["Tunis", "Sfax"], deliveryFee: "15.5", deliveryFees: {} }
    assert.deepEqual(deliveryFeesOf(old), { Tunis: 15.5, Sfax: 15.5 })
    assert.deepEqual(deliveryFeesOf({ ...old, deliveryFee: null }), { Tunis: 0, Sfax: 0 })
    assert.deepEqual(deliveryFeesOf({ ...old, deliveryFees: { Tunis: 0 } }), { Tunis: 0, Sfax: 15.5 })
})

test("a governorate removed from the list is not delivered to, even if a fee is left", () => {
    assert.equal(deliveryFeeTo({ ...shop, deliveryGovernorates: ["Tunis"] }, "Sfax"), null)
})

test("the form shows free as empty and survives missing data", () => {
    assert.deepEqual(deliveryFormFees(shop), { Tunis: "", Ariana: "", Sfax: "90" })
    assert.deepEqual(deliveryFormFees({ ...shop, offersDelivery: false }), { Tunis: "", Ariana: "", Sfax: "90" })
    assert.deepEqual(deliveryFormFees({}), {})
})

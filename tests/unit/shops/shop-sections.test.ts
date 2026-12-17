// tests/unit/shops/shop-sections.test.ts
// Run: npm run test:unit
import { test } from "vitest"
import assert from "node:assert/strict"
import { SHOP_SECTIONS, visibleSections } from "@/lib/shops/shop-sections"
import type { ShopPermission } from "@/lib/access/catalogue"

const holds = (...keys: string[]) => (k: ShopPermission) => keys.includes(k)

test("the overview is always visible, even with no permissions", () => {
    const keys = visibleSections(() => false).map((s) => s.key)
    assert.deepEqual(keys, ["dashboard"])
})

test("each section needs one of its keys", () => {
    const keys = visibleSections(holds("order.request.accept")).map((s) => s.key)
    assert.ok(keys.includes("orders"))
    assert.ok(!keys.includes("products"))
    assert.ok(!keys.includes("taxes"))
})

test("a business owner (everything) sees every section", () => {
    const keys = visibleSections(() => true).map((s) => s.key)
    assert.deepEqual(keys, SHOP_SECTIONS.map((s) => s.key))
})

test("stock-only staff see inventory but not orders or team", () => {
    const keys = visibleSections(holds("product.stock.edit")).map((s) => s.key)
    assert.ok(keys.includes("inventory"))
    assert.ok(!keys.includes("orders"))
    assert.ok(!keys.includes("team"))
})

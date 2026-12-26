// tests/unit/orders/order-filters.test.ts
// Run: npm run test:unit
import { test } from "vitest"
import assert from "node:assert/strict"
import {
    buildOrdersHref, expiryLabel, hasOrderFilters, orderNumberOf, parseOrderFilters, periodStart, statusesOfTab,
} from "@/lib/orders/order-filters"

const none = parseOrderFilters({})

test("unknown values fall back to the defaults", () => {
    assert.deepEqual(parseOrderFilters({ status: "NOPE", fulfilment: "drone", period: "1y", page: "-2", pageSize: "7" }), none)
    assert.equal(buildOrdersHref(none), "?")
})

test("filters survive a round trip through the address", () => {
    const f = parseOrderFilters({ q: " ben ", status: "READY", fulfilment: "DELIVERY", period: "7d", page: "3", pageSize: "25" })
    const again = parseOrderFilters(Object.fromEntries(new URLSearchParams(buildOrdersHref(f))))
    assert.deepEqual(again, f)
    assert.equal(f.q, "ben")
})

test("changing a filter goes back to page 1; opening an order keeps the page", () => {
    const f = { ...none, page: 3 }
    assert.equal(buildOrdersHref(f, { status: "READY" }), "?status=READY")
    assert.equal(buildOrdersHref(f, {}, "abc"), "?page=3&order=abc")
    assert.equal(buildOrdersHref(f, { page: 2 }), "?page=2")
})

test("the cancelled tab also covers declined and unanswered orders", () => {
    assert.equal(statusesOfTab(""), null)
    assert.deepEqual(statusesOfTab("READY"), ["READY"])
    assert.deepEqual(statusesOfTab("CANCELLED"), ["CANCELLED", "DECLINED", "EXPIRED"])
})

test("the status tab alone is not a filter to clear", () => {
    assert.equal(hasOrderFilters({ ...none, status: "READY" }), false)
    assert.equal(hasOrderFilters({ ...none, period: "today" }), true)
})

test("orderNumberOf reads 1042 and #1042, and refuses what the column cannot hold", () => {
    assert.equal(orderNumberOf("1042"), 1042)
    assert.equal(orderNumberOf("#1042"), 1042)
    assert.equal(orderNumberOf("22 401 877"), null)
    assert.equal(orderNumberOf("9999999999"), null)
    assert.equal(orderNumberOf("brique"), null)
})

test("today starts at midnight in Tunis, not in UTC", () => {
    assert.equal(periodStart("all", new Date()), null)
    assert.equal(periodStart("today", new Date("2026-12-26T12:00:00Z"))?.toISOString(), "2026-12-25T23:00:00.000Z")
    assert.equal(periodStart("today", new Date("2026-12-26T23:30:00Z"))?.toISOString(), "2026-12-26T23:00:00.000Z")
    assert.equal(periodStart("7d", new Date("2026-12-26T12:00:00Z"))?.toISOString(), "2026-12-19T12:00:00.000Z")
})

test("expiryLabel", () => {
    const now = new Date("2026-12-26T12:00:00Z")
    const at = (min: number) => new Date(now.getTime() + min * 60000)
    assert.equal(expiryLabel(at(-1), now), "Expired")
    assert.equal(expiryLabel(at(20), now), "Expires in 20 min")
    assert.equal(expiryLabel(at(5 * 60 + 10), now), "Expires in 5 h")
    assert.equal(expiryLabel(at(72 * 60), now), "Expires in 3 days")
})

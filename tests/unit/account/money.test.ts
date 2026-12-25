// tests/unit/account/money.test.ts
// Run: npm run test:unit
import { test } from "vitest"
import assert from "node:assert/strict"
import { formatMoney, formatMoneyExample } from "@/lib/money"

test("formats DT amounts fr-TN style: space grouping, comma decimals, 3 digits, DT + label", () => {
    assert.equal(formatMoney(1284.5, true), "1 284,500 DT TTC")
    assert.equal(formatMoney(1284.5, false), "1 284,500 DT HT")
    assert.equal(formatMoney(0), "0,000 DT TTC")
    assert.equal(formatMoney(12.345), "12,345 DT TTC")
    assert.equal(formatMoney(999999.999), "999 999,999 DT TTC")
})

test("formatMoneyExample returns the HT/TTC pair used by the Prices row hint", () => {
    const ex = formatMoneyExample()
    assert.ok(ex.ht.includes("HT"))
    assert.ok(ex.ttc.includes("TTC"))
    assert.ok(ex.ht.includes("DT"))
})

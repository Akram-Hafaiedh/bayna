// tests/unit/companies/company-choice.test.ts
// Run: npm run test:unit
import { test } from "vitest"
import assert from "node:assert/strict"
import { resolveCompanyChoice } from "@/lib/companies/company-choice"

test("a first application starts a company", () => {
    assert.deepEqual(resolveCompanyChoice([], undefined), { ok: true, kind: "new" })
    assert.deepEqual(resolveCompanyChoice([], ""), { ok: true, kind: "new" })
})

test("with one company and no choice, the shop goes into it", () => {
    assert.deepEqual(resolveCompanyChoice(["b1"], undefined), { ok: true, kind: "existing", companyId: "b1" })
})

test("with several companies a choice is required", () => {
    assert.equal(resolveCompanyChoice(["b1", "b2"], undefined).ok, false)
})

test("a chosen company must be one the person may add shops to", () => {
    assert.deepEqual(resolveCompanyChoice(["b1", "b2"], "b2"), { ok: true, kind: "existing", companyId: "b2" })
    assert.equal(resolveCompanyChoice(["b1"], "b9").ok, false)
    assert.equal(resolveCompanyChoice([], "b9").ok, false)
})

test("'new' always means a separate company", () => {
    assert.deepEqual(resolveCompanyChoice(["b1"], "new"), { ok: true, kind: "new" })
})

test("a non-string choice is treated as no choice", () => {
    assert.deepEqual(resolveCompanyChoice(["b1"], 42), { ok: true, kind: "existing", companyId: "b1" })
})

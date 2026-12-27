// tests/unit/access/active-company.test.ts
// Run: npm run test:unit
import { test } from "vitest"
import assert from "node:assert/strict"
import { pickActiveCompany } from "@/lib/access/active-company"

test("nobody with no company gets none", () => {
    assert.equal(pickActiveCompany([], "b1", "b2"), null)
})

test("a valid hint wins, then the company of the active shop, then the first by id", () => {
    assert.equal(pickActiveCompany(["b1", "b2", "b3"], "b3", "b2"), "b3")
    assert.equal(pickActiveCompany(["b1", "b2", "b3"], null, "b2"), "b2")
    assert.equal(pickActiveCompany(["b3", "b1", "b2"], null, null), "b1")
})

test("a hint or shop company the person does not belong to is ignored", () => {
    assert.equal(pickActiveCompany(["b1", "b2"], "evil", "alsoevil"), "b1")
    assert.equal(pickActiveCompany(["b2"], "b1", "b1"), "b2")
})

test("duplicates do not matter", () => {
    assert.equal(pickActiveCompany(["b2", "b2", "b1"], undefined, undefined), "b1")
})

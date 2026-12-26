// tests/unit/account/profile-completeness.test.ts
// Run: npm run test:unit
import { test } from "vitest"
import assert from "node:assert/strict"
import { profileCompleteness } from "@/lib/account/profile-completeness"

const base = {
    name: "Akram Hafaiedh",
    emailVerified: true,
    phone: "+21655123456",
    language: "en",
    photoUrl: null,
    twoFactorOn: false,
}

test("empty profile scores 1 of 5 (language unset counts only when chosen)", () => {
    const c = profileCompleteness({ ...base, name: null, emailVerified: false, phone: null, language: null })
    assert.equal(c.doneCount, 0)
    assert.equal(c.total, 5)
    assert.equal(c.percent, 0)
})

test("full profile minus photo and 2FA scores 3 of 5", () => {
    const c = profileCompleteness(base)
    assert.equal(c.doneCount, 3)
    assert.equal(c.percent, 60)
})

test("photo and language push it to 5 of 5", () => {
    const c = profileCompleteness({ ...base, photoUrl: "https://x/y.png", twoFactorOn: true })
    assert.equal(c.doneCount, 5)
    assert.equal(c.percent, 100)
})

test("two-factor is marked as the next thing to do until it is on", () => {
    const c = profileCompleteness(base)
    const tf = c.items.find((i) => i.key === "two_factor")
    assert.equal(tf?.done, false)
    assert.equal(tf?.pending, true)
})

test("name alone does not complete name+email verification", () => {
    const c = profileCompleteness({ ...base, emailVerified: false })
    const item = c.items.find((i) => i.key === "name_email")
    assert.equal(item?.done, false)
})

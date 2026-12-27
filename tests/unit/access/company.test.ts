// tests/unit/access/company.test.ts
// Run: npm run test:unit
// The company level: a company-level role reaches every shop of its company and nothing else.
import { test } from "vitest"
import assert from "node:assert/strict"
import { ALL_COMPANY_KEYS, ALL_SHOP_KEYS, isKnownKey } from "@/lib/access/catalogue"
import { ROLE_TEMPLATES, validateTemplates } from "@/lib/access/role-templates"
import { can, roleNames, type AssignmentInput } from "@/lib/access/evaluate"
import { reachableCompanyIds, reachableShopIds } from "@/lib/access/reach"

const role = (scope: "COMPANY" | "SHOP", id: string) => {
    const r = ROLE_TEMPLATES.find((x) => x.scope === scope && x.id === id)
    if (!r) throw new Error(`role ${scope}:${id} is not defined`)
    return r
}

const company = (roleId: string, companyId: string, extra: Partial<AssignmentInput> = {}): AssignmentInput => ({
    scope: "COMPANY",
    shopId: null,
    companyId,
    status: "ACTIVE",
    expiresAt: null,
    role: { name: role("COMPANY", roleId).name, permissions: role("COMPANY", roleId).permissions },
    ...extra,
})

const shop = (roleId: string, shopId: string, extra: Partial<AssignmentInput> = {}): AssignmentInput => ({
    scope: "SHOP",
    shopId,
    companyId: null,
    status: "ACTIVE",
    expiresAt: null,
    role: { name: role("SHOP", roleId).name, permissions: role("SHOP", roleId).permissions },
    ...extra,
})

const NOW = new Date("2026-10-18T12:00:00Z")

test("company roles are valid; the owner holds everything, HR holds company and shop team keys", () => {
    assert.deepEqual(validateTemplates(), [])
    assert.deepEqual(role("COMPANY", "OWNER").permissions, ["*"])
    const hr = role("COMPANY", "HR").permissions
    assert.ok(hr.includes("company.team.invite"))
    assert.ok(hr.includes("team.member.invite")) // reaches the teams of every shop
    assert.ok(hr.every((k) => ALL_COMPANY_KEYS.includes(k)))
    assert.equal(isKnownKey("COMPANY", "company.team.invite"), true)
    assert.equal(isKnownKey("SHOP", "company.team.invite"), false)
    assert.equal(isKnownKey("COMPANY", "*"), true)
})

test("company keys never leak into shop roles", () => {
    for (const r of ROLE_TEMPLATES.filter((x) => x.scope === "SHOP")) {
        assert.ok(!r.permissions.some((k) => k.startsWith("company.")), r.id)
    }
    assert.ok(!ALL_SHOP_KEYS.some((k) => k.startsWith("company.")))
})

test("a company owner holds shop permissions in every shop of the company", () => {
    const list = [company("OWNER", "b1")]
    assert.equal(can(list, "product.price.edit", { shopId: "s1", companyId: "b1" }, NOW), true)
    assert.equal(can(list, "product.price.edit", { shopId: "s2", companyId: "b1" }, NOW), true)
})

test("it does not reach a shop of another company", () => {
    const list = [company("OWNER", "b1")]
    assert.equal(can(list, "product.price.edit", { shopId: "s9", companyId: "b2" }, NOW), false)
})

test("inheritance needs the shop's company in the context (default deny otherwise)", () => {
    const list = [company("OWNER", "b1")]
    assert.equal(can(list, "product.price.edit", { shopId: "s1" }, NOW), false)
})

test("company-only checks use only that company's assignments", () => {
    const list = [company("OWNER", "b1"), shop("OWNER", "s1")]
    assert.equal(can(list, "company.profile.edit_legal", { companyId: "b1" }, NOW), true)
    assert.equal(can(list, "company.profile.edit_legal", { companyId: "b2" }, NOW), false)
    // a shop owner is not a company owner
    assert.equal(can([shop("OWNER", "s1")], "company.profile.edit", { companyId: "b1" }, NOW), false)
})

test("a company accountant can read the company but not edit it or change prices", () => {
    const list = [company("ACCOUNTANT", "b1")]
    assert.equal(can(list, "company.profile.view", { companyId: "b1" }, NOW), true)
    assert.equal(can(list, "company.profile.edit", { companyId: "b1" }, NOW), false)
    assert.equal(can(list, "insight.dashboard.view", { shopId: "s1", companyId: "b1" }, NOW), true)
    assert.equal(can(list, "product.price.edit", { shopId: "s1", companyId: "b1" }, NOW), false)
})

test("shop-level and company-level assignments add up inside the shop", () => {
    const list = [company("ACCOUNTANT", "b1"), shop("INVENTORY_CLERK", "s1")]
    const ctx = { shopId: "s1", companyId: "b1" }
    assert.equal(can(list, "insight.dashboard.view", ctx, NOW), true) // from the company
    assert.equal(can(list, "product.stock.edit", ctx, NOW), true) // from the shop
    assert.equal(can(list, "product.stock.edit", { shopId: "s2", companyId: "b1" }, NOW), false)
})

test("an HR role at company level reaches the teams of every shop but not their products", () => {
    const list = [company("HR", "b1")]
    for (const shopId of ["s1", "s2"]) {
        const ctx = { shopId: shopId, companyId: "b1" }
        assert.equal(can(list, "team.member.invite", ctx, NOW), true)
        assert.equal(can(list, "product.price.edit", ctx, NOW), false)
        assert.equal(can(list, "team.member.transfer_ownership", ctx, NOW), false)
    }
    assert.equal(can(list, "company.team.invite", { companyId: "b1" }, NOW), true)
})

test("an HR role in one shop (a shop role) reaches that shop only, not the company", () => {
    const list = [shop("HR", "s1")]
    assert.equal(can(list, "team.member.invite", { shopId: "s1", companyId: "b1" }, NOW), true)
    assert.equal(can(list, "team.member.invite", { shopId: "s2", companyId: "b1" }, NOW), false)
    assert.equal(can(list, "company.team.view", { companyId: "b1" }, NOW), false)
})

test("a company role given for one shop of the company works there only", () => {
    // the assignment targets shop s1, the role is a company-owned one (here: Operations)
    const ops = role("COMPANY", "OPERATIONS")
    const a: AssignmentInput = { scope: "SHOP", shopId: "s1", companyId: null, status: "ACTIVE", expiresAt: null, role: { name: ops.name, permissions: ops.permissions } }
    assert.equal(can([a], "product.price.edit", { shopId: "s1", companyId: "b1" }, NOW), true)
    assert.equal(can([a], "product.price.edit", { shopId: "s2", companyId: "b1" }, NOW), false)
    assert.equal(can([a], "company.profile.view", { companyId: "b1" }, NOW), false)
})

test("suspended or expired company assignments grant nothing", () => {
    const ctx = { shopId: "s1", companyId: "b1" }
    assert.equal(can([company("OWNER", "b1", { status: "SUSPENDED" })], "product.price.edit", ctx, NOW), false)
    assert.equal(can([company("OWNER", "b1", { expiresAt: new Date("2026-10-01T00:00:00Z") })], "product.price.edit", ctx, NOW), false)
})

test("roleNames labels the actor with the roles that apply in the shop", () => {
    const list = [company("OWNER", "b1"), shop("MANAGER", "s1"), company("OWNER", "b2")]
    assert.deepEqual(roleNames(list, { shopId: "s1", companyId: "b1" }, NOW), ["Company owner", "Manager"])
})

test("reachableShopIds: own shops plus every shop of each company owned", () => {
    const list = [company("OWNER", "b1"), shop("MANAGER", "s7")]
    const byCompany = { b1: ["s2", "s1"], b2: ["s5"] }
    assert.deepEqual(reachableShopIds(list, byCompany, NOW), ["s1", "s2", "s7"])
})

test("reachableShopIds ignores inactive assignments and unknown companies", () => {
    const list = [company("OWNER", "b1", { status: "SUSPENDED" }), company("OWNER", "bX"), shop("MANAGER", "s7", { status: "INVITED" })]
    assert.deepEqual(reachableShopIds(list, { b1: ["s1"] }, NOW), [])
})

test("reachableCompanyIds lists live company-level assignments", () => {
    const list = [company("OWNER", "b2"), company("ACCOUNTANT", "b1"), company("OWNER", "b3", { status: "SUSPENDED" }), shop("OWNER", "s1")]
    assert.deepEqual(reachableCompanyIds(list, NOW), ["b1", "b2"])
})

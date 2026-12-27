// tests/unit/access/team-rules.test.ts
// Run: npm run test:unit
// Who may invite, change, suspend or remove whom, and which roles a person may hand out.
import { test } from "vitest"
import assert from "node:assert/strict"
import { ROLE_TEMPLATES } from "@/lib/access/role-templates"
import { effective, has, type AssignmentInput } from "@/lib/access/evaluate"
import { assignableRoles, checkInvitee, checkMemberAction, missingKeys, nextStatus, parseInviteInput, parseMemberAction, roleUsableAt, teamPermission } from "@/lib/access/team-rules"

const role = (scope: "COMPANY" | "SHOP", id: string) => {
    const r = ROLE_TEMPLATES.find((x) => x.scope === scope && x.id === id)
    if (!r) throw new Error(`role ${scope}:${id} is not defined`)
    return r
}
const SHOP_ROLES = ROLE_TEMPLATES.filter((r) => r.scope === "SHOP")

/** A `can` for someone holding one shop role in shop "s1". */
function canAs(scope: "COMPANY" | "SHOP", key: string) {
    const r = role(scope, key)
    const a: AssignmentInput =
        scope === "SHOP"
            ? { scope, shopId: "s1", companyId: null, status: "ACTIVE", expiresAt: null, role: { name: r.name, permissions: r.permissions } }
            : { scope, shopId: null, companyId: "b1", status: "ACTIVE", expiresAt: null, role: { name: r.name, permissions: r.permissions } }
    const eff = effective([a], scope === "SHOP" ? { shopId: "s1" } : { shopId: "s1", companyId: "b1" })
    return (k: string) => has(eff, k)
}

const permsOf = (scope: "COMPANY" | "SHOP", key: string) => role(scope, key).permissions

test("each action maps to its permission key, per level", () => {
    assert.equal(teamPermission("SHOP", "invite"), "team.member.invite")
    assert.equal(teamPermission("SHOP", "set_role"), "team.member.update_role")
    assert.equal(teamPermission("SHOP", "suspend"), "team.member.suspend")
    assert.equal(teamPermission("SHOP", "reinstate"), "team.member.suspend")
    assert.equal(teamPermission("SHOP", "remove"), "team.member.remove")
    assert.equal(teamPermission("COMPANY", "invite"), "company.team.invite")
    assert.equal(teamPermission("COMPANY", "set_role"), "company.team.update_role")
    assert.equal(teamPermission("COMPANY", "view"), "company.team.view")
})

test("every key the team routes ask for exists in the catalogue", () => {
    const hr = role("SHOP", "HR").permissions
    const companyHr = role("COMPANY", "HR").permissions
    for (const n of ["view", "invite", "set_role", "suspend", "reinstate", "remove"] as const) {
        assert.ok(hr.includes(teamPermission("SHOP", n)), teamPermission("SHOP", n))
        assert.ok(companyHr.includes(teamPermission("COMPANY", n)), teamPermission("COMPANY", n))
    }
})

test("a shop manager may hand out working roles but not the owner role", () => {
    const can = canAs("SHOP", "MANAGER")
    const keys = assignableRoles(SHOP_ROLES, can).map((r) => r.id)
    assert.ok(keys.includes("ORDER_HANDLER"))
    assert.ok(keys.includes("INVENTORY_CLERK"))
    assert.ok(keys.includes("VIEWER"))
    assert.ok(keys.includes("MANAGER"))
    assert.ok(!keys.includes("OWNER"), "a manager cannot make an owner")
})

test("a shop owner may hand out every shop role", () => {
    const can = canAs("SHOP", "OWNER")
    assert.equal(assignableRoles(SHOP_ROLES, can).length, SHOP_ROLES.length)
})

test("a company owner may hand out every company role and every shop role", () => {
    const can = canAs("COMPANY", "OWNER")
    const roles = ROLE_TEMPLATES.filter((r) => r.scope !== "PLATFORM")
    assert.equal(assignableRoles(roles, can).length, roles.length)
})

test("an order handler could only ever hand out their own role (and has no invite permission anyway)", () => {
    const can = canAs("SHOP", "ORDER_HANDLER")
    const keys = assignableRoles(SHOP_ROLES, can).map((r) => r.id)
    assert.deepEqual(keys, ["ORDER_HANDLER"])
    assert.equal(can("team.member.invite"), false)
    assert.deepEqual(missingKeys(["order.request.accept"], can), [])
    assert.deepEqual(missingKeys(["product.price.edit"], can), ["product.price.edit"])
})

test("a manager cannot change, suspend or remove an owner", () => {
    const can = canAs("SHOP", "MANAGER")
    for (const action of [{ type: "set_role", roleId: "r-viewer" }, { type: "suspend" }, { type: "remove" }] as const) {
        const r = checkMemberAction({
            actorUserId: "m", targetUserId: "o", targetRolePermissions: permsOf("SHOP", "OWNER"),
            newRolePermissions: permsOf("SHOP", "VIEWER"), action, can,
        })
        assert.equal(r.ok, false, action.type)
        if (!r.ok) assert.equal(r.status, 403)
    }
})

test("a manager can change a clerk to a viewer, but not to an owner", () => {
    const can = canAs("SHOP", "MANAGER")
    const base = { actorUserId: "m", targetUserId: "c", targetRolePermissions: permsOf("SHOP", "INVENTORY_CLERK"), can }
    assert.equal(checkMemberAction({ ...base, newRolePermissions: permsOf("SHOP", "VIEWER"), action: { type: "set_role", roleId: "r-viewer" } }).ok, true)
    const r = checkMemberAction({ ...base, newRolePermissions: permsOf("SHOP", "OWNER"), action: { type: "set_role", roleId: "r-owner" } })
    assert.equal(r.ok, false)
    assert.equal(checkMemberAction({ ...base, action: { type: "suspend" } }).ok, true)
    assert.equal(checkMemberAction({ ...base, action: { type: "remove" } }).ok, true)
})

test("an owner can make another owner", () => {
    const can = canAs("SHOP", "OWNER")
    const r = checkMemberAction({
        actorUserId: "o1", targetUserId: "m", targetRolePermissions: permsOf("SHOP", "MANAGER"),
        newRolePermissions: permsOf("SHOP", "OWNER"), action: { type: "set_role", roleId: "r-owner" }, can,
    })
    assert.equal(r.ok, true)
})

test("nobody changes their own role or suspends themselves, but anyone may leave", () => {
    const can = canAs("SHOP", "OWNER")
    const base = { actorUserId: "o", targetUserId: "o", targetRolePermissions: permsOf("SHOP", "OWNER"), can }
    assert.equal(checkMemberAction({ ...base, newRolePermissions: permsOf("SHOP", "VIEWER"), action: { type: "set_role", roleId: "r-viewer" } }).ok, false)
    assert.equal(checkMemberAction({ ...base, action: { type: "suspend" } }).ok, false)
    assert.equal(checkMemberAction({ ...base, action: { type: "reinstate" } }).ok, false)
    assert.equal(checkMemberAction({ ...base, action: { type: "remove" } }).ok, true) // the owner rule decides if they may leave
})

test("a set_role with an unknown role is a 400", () => {
    const can = canAs("SHOP", "OWNER")
    const r = checkMemberAction({
        actorUserId: "o", targetUserId: "m", targetRolePermissions: permsOf("SHOP", "MANAGER"),
        action: { type: "set_role", roleId: "nope" }, can,
    })
    assert.equal(r.ok, false)
    if (!r.ok) assert.equal(r.status, 400)
})

test("a company accountant cannot manage a company owner", () => {
    const can = canAs("COMPANY", "ACCOUNTANT")
    const r = checkMemberAction({
        actorUserId: "a", targetUserId: "o", targetRolePermissions: permsOf("COMPANY", "OWNER"),
        action: { type: "remove" }, can,
    })
    assert.equal(r.ok, false)
})

test("invite input: trims and lowercases the email, needs a scope and a role", () => {
    const r = parseInviteInput({ scope: "SHOP", email: "  Sami@Mail.COM ", roleId: "role_1" })
    assert.deepEqual(r, { ok: true, value: { scope: "SHOP", email: "sami@mail.com", roleId: "role_1", targetId: null } })
    assert.equal(parseInviteInput({ scope: "PLATFORM", email: "a@b.co", roleId: "role_1" }).ok, false)
    assert.equal(parseInviteInput({ scope: "SHOP", email: "nope", roleId: "role_1" }).ok, false)
    assert.equal(parseInviteInput({ scope: "SHOP", email: "a@b.co", roleId: "bad id!" }).ok, false)
    assert.equal(parseInviteInput(null).ok, false)
    assert.equal(parseInviteInput({ scope: "COMPANY", email: "a@b.co" }).ok, false)
})

test("invite input: an optional target names the shop or company", () => {
    const r = parseInviteInput({ scope: "SHOP", email: "a@b.co", roleId: "role_1", targetId: "cmv6ljwp30001fcu6o257d3tu" })
    assert.deepEqual(r, { ok: true, value: { scope: "SHOP", email: "a@b.co", roleId: "role_1", targetId: "cmv6ljwp30001fcu6o257d3tu" } })
    assert.equal(parseInviteInput({ scope: "SHOP", email: "a@b.co", roleId: "role_1", targetId: null }).ok, true)
    assert.equal(parseInviteInput({ scope: "SHOP", email: "a@b.co", roleId: "role_1", targetId: "../x" }).ok, false)
    assert.equal(parseInviteInput({ scope: "SHOP", email: "a@b.co", roleId: "role_1", targetId: 5 }).ok, false)
})

test("status after an action", () => {
    assert.equal(nextStatus("suspend"), "SUSPENDED")
    assert.equal(nextStatus("reinstate"), "ACTIVE")
    assert.equal(nextStatus("remove"), null)
    assert.equal(nextStatus("set_role"), null)
})

test("member action input", () => {
    assert.deepEqual(parseMemberAction({ action: "suspend" }), { ok: true, value: { type: "suspend" } })
    assert.deepEqual(parseMemberAction({ action: "reinstate" }), { ok: true, value: { type: "reinstate" } })
    assert.deepEqual(parseMemberAction({ action: "set_role", roleId: "role_1" }), { ok: true, value: { type: "set_role", roleId: "role_1" } })
    assert.equal(parseMemberAction({ action: "set_role" }).ok, false)
    assert.equal(parseMemberAction({ action: "delete" }).ok, false)
    assert.equal(parseMemberAction(undefined).ok, false)
})

test("invitation: not your own address, not someone already on the team", () => {
    const base = { inviteeEmail: "sami@mail.com", actorEmail: "owner@mail.com", scope: "SHOP" as const, member: null, viaCompany: false }
    assert.equal(checkInvitee(base).ok, true)
    // own address, whatever the case or spacing
    assert.equal(checkInvitee({ ...base, inviteeEmail: " Owner@Mail.com " }).ok, false)
    assert.equal(checkInvitee({ ...base, member: "ACTIVE" }).ok, false)
    const suspended = checkInvitee({ ...base, member: "SUSPENDED" })
    assert.equal(suspended.ok, false)
    if (!suspended.ok) assert.match(suspended.error, /Reinstate/)
})

test("invitation: someone who reaches the shop through the company is not invited to the shop", () => {
    const base = { inviteeEmail: "sami@mail.com", actorEmail: "owner@mail.com", member: null, viaCompany: true }
    assert.equal(checkInvitee({ ...base, scope: "SHOP" }).ok, false)
    // ...but a company invitation is a different question
    assert.equal(checkInvitee({ ...base, scope: "COMPANY" }).ok, true)
})

test("where a role may be used: a company role in its company and its shops, a shop role in its shop only", () => {
    const companyRole = { companyId: "b1", shopId: null }
    const shopRole = { companyId: null, shopId: "s1" }
    // a company team can use company roles only
    assert.equal(roleUsableAt(companyRole, { scope: "COMPANY", companyId: "b1" }), true)
    assert.equal(roleUsableAt(shopRole, { scope: "COMPANY", companyId: "b1" }), false)
    assert.equal(roleUsableAt(companyRole, { scope: "COMPANY", companyId: "b2" }), false)
    // a shop team can use its own roles and the roles of its company
    assert.equal(roleUsableAt(shopRole, { scope: "SHOP", shopId: "s1", companyId: "b1" }), true)
    assert.equal(roleUsableAt(companyRole, { scope: "SHOP", shopId: "s1", companyId: "b1" }), true)
    // never another shop's role, never another company's role
    assert.equal(roleUsableAt(shopRole, { scope: "SHOP", shopId: "s2", companyId: "b1" }), false)
    assert.equal(roleUsableAt(companyRole, { scope: "SHOP", shopId: "s1", companyId: "b2" }), false)
    assert.equal(roleUsableAt(companyRole, { scope: "SHOP", shopId: "s1", companyId: null }), false)
    // a platform role (no owner) is never given from a team page
    assert.equal(roleUsableAt({ companyId: null, shopId: null }, { scope: "SHOP", shopId: "s1", companyId: "b1" }), false)
})

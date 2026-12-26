// tests/unit/orders/order-status.test.ts
// Run: npm run test:unit
import { test } from "vitest"
import assert from "node:assert/strict"
import {
    ORDER_ACTORS, ORDER_MOVES, ORDER_SHOP_STATUSES, ORDER_SHOP_STATUS_LABEL, ORDER_SHOP_STATUS_TONE, ORDER_STATUSES,
    ORDER_STATUS_LABEL, ORDER_STATUS_TONE, STOCK_HELD_STATUSES, TERMINAL_SHOP_STATUSES, actionsFor, countSlices, countedParts,
    deriveOrderStatus, isOrderShopStatus, moveFor, type OrderShopStatusValue,
} from "@/lib/orders/order-status"

test("every status has a label and a tone", () => {
    for (const s of ORDER_SHOP_STATUSES) {
        assert.ok(ORDER_SHOP_STATUS_LABEL[s])
        assert.ok(ORDER_SHOP_STATUS_TONE[s])
    }
    for (const s of ORDER_STATUSES) {
        assert.ok(ORDER_STATUS_LABEL[s])
        assert.ok(ORDER_STATUS_TONE[s])
    }
})

test("isOrderShopStatus accepts only known statuses", () => {
    assert.ok(isOrderShopStatus("READY"))
    assert.equal(isOrderShopStatus("QUOTED"), false)
    assert.equal(isOrderShopStatus(null), false)
})

test("every move uses known statuses and actors, and the status really changes", () => {
    for (const m of ORDER_MOVES) {
        assert.ok(ORDER_SHOP_STATUSES.includes(m.from), `${m.action} from ${m.from}`)
        assert.ok(ORDER_SHOP_STATUSES.includes(m.to), `${m.action} to ${m.to}`)
        assert.ok(ORDER_ACTORS.includes(m.actor))
        assert.notEqual(m.from, m.to)
    }
})

test("(action, from, actor) is unique", () => {
    const keys = ORDER_MOVES.map((m) => `${m.action}|${m.from}|${m.actor}`)
    assert.equal(new Set(keys).size, keys.length)
})

test("nothing leaves a terminal status", () => {
    for (const t of TERMINAL_SHOP_STATUSES) {
        assert.deepEqual(ORDER_MOVES.filter((m) => m.from === t), [], t)
    }
})

test("a completed slice can only be disputed", () => {
    const out = ORDER_MOVES.filter((m) => m.from === "COMPLETED")
    assert.deepEqual(out.map((m) => m.to), ["DISPUTED"])
})

test("only the shop can accept, and only the shop can move work forward", () => {
    for (const actor of ORDER_ACTORS) {
        assert.equal(moveFor("accept", "REQUESTED", actor) !== null, actor === "SHOP", actor)
    }
    for (const action of ["start", "ready", "complete"] as const) {
        assert.ok(ORDER_MOVES.filter((m) => m.action === action).every((m) => m.actor === "SHOP"), action)
    }
})

test("the buyer can cancel only a REQUESTED or ACCEPTED slice", () => {
    const from = ORDER_SHOP_STATUSES.filter((s) => moveFor("cancel", s, "BUYER"))
    assert.deepEqual(from, ["REQUESTED", "ACCEPTED"])
})

test("the buyer cannot resolve a dispute, the platform can", () => {
    assert.equal(moveFor("resolve", "DISPUTED", "BUYER"), null)
    assert.equal(moveFor("resolve", "DISPUTED", "PLATFORM")?.to, "COMPLETED")
})

test("only the system expires a request, and only from REQUESTED", () => {
    assert.equal(moveFor("expire", "REQUESTED", "SYSTEM")?.to, "EXPIRED")
    assert.equal(moveFor("expire", "ACCEPTED", "SYSTEM"), null)
    assert.equal(moveFor("expire", "REQUESTED", "SHOP"), null)
})

test("stock: accepting takes it, cancelling from an accepted state gives it back, nothing else moves it", () => {
    for (const m of ORDER_MOVES) {
        if (m.action === "accept") assert.equal(m.stock, "take")
        else if (m.action === "cancel" && (STOCK_HELD_STATUSES as readonly string[]).includes(m.from)) assert.equal(m.stock, "restore", `${m.actor} cancel from ${m.from}`)
        else assert.equal(m.stock, "none", `${m.action} from ${m.from} by ${m.actor}`)
    }
})

test("actionsFor lists what each actor can do", () => {
    assert.deepEqual(actionsFor("REQUESTED", "SHOP").map((m) => m.action), ["accept", "decline"])
    assert.deepEqual(actionsFor("PREPARING", "SHOP").map((m) => m.action), ["ready", "cancel"])
    assert.deepEqual(actionsFor("DECLINED", "SHOP"), [])
})

test("deriveOrderStatus follows the slices", () => {
    const d = (...s: OrderShopStatusValue[]) => deriveOrderStatus(s)
    assert.equal(d("REQUESTED"), "OPEN")
    assert.equal(d("ACCEPTED", "REQUESTED"), "OPEN")
    assert.equal(d("ACCEPTED", "PREPARING"), "CONFIRMED")
    assert.equal(d("COMPLETED", "READY"), "CONFIRMED")
    assert.equal(d("COMPLETED", "COMPLETED"), "COMPLETED")
    assert.equal(d("DISPUTED", "REQUESTED"), "DISPUTED")
    assert.equal(d("EXPIRED", "EXPIRED"), "EXPIRED")
    assert.equal(d("EXPIRED", "DECLINED"), "CANCELLED")
    assert.equal(d("CANCELLED"), "CANCELLED")
})

test("dead slices do not count against the others", () => {
    assert.equal(deriveOrderStatus(["ACCEPTED", "CANCELLED"]), "CONFIRMED")
    assert.equal(deriveOrderStatus(["COMPLETED", "DECLINED"]), "COMPLETED")
    assert.equal(deriveOrderStatus(["REQUESTED", "EXPIRED"]), "OPEN")
})

test("deriveOrderStatus needs at least one slice", () => {
    assert.throws(() => deriveOrderStatus([]))
})

test("countSlices: 2 of 3 shops accepted", () => {
    assert.deepEqual(countSlices(["ACCEPTED", "READY", "REQUESTED"]), { total: 3, answered: 2, accepted: 2, refused: 0 })
    assert.deepEqual(countSlices(["ACCEPTED", "DECLINED", "EXPIRED"]), { total: 3, answered: 3, accepted: 1, refused: 2 })
})

test("an order's total leaves out the parts that will not be delivered", () => {
    const part = (status: OrderShopStatusValue, total: number) => ({ status, total })
    const total = (parts: { status: OrderShopStatusValue; total: number }[]) => countedParts(parts, (p) => p.status).reduce((sum, p) => sum + p.total, 0)
    assert.equal(total([part("ACCEPTED", 182), part("CANCELLED", 215)]), 182)
    assert.equal(total([part("REQUESTED", 182), part("COMPLETED", 215)]), 397)
    // Nothing left: the order keeps the total it was sent with
    assert.equal(total([part("DECLINED", 182), part("EXPIRED", 215)]), 397)
})

import { describe, expect, it } from "vitest"
import { feeTo, groupByShop, lineAmount, lineKey, lineProblem, requestTotals, type RequestLine } from "@/lib/orders/request"
import { shownStatus, stepsAhead } from "@/lib/orders/order-status"

const line = (o: Partial<RequestLine> = {}): RequestLine => ({
    productId: "p1", name: "Cement", nameAr: null, pack: null, sold: { unit: "BAG", contentQty: 50, contentUnit: "KILOGRAM" }, decimals: 0, image: null, shopName: "A", shopPublicId: "a", pickupAddress: "Tunis",
    deliveryFees: { Tunis: 0, Sfax: 90 }, priceHt: 10, priceTtc: 12.519, stock: 100, min: 10, quantity: 20, buyable: true, unavailableReason: null, ...o,
})

describe("send request", () => {
    it("groups the lines by shop, in the order they were added", () => {
        const shops = groupByShop([line(), line({ productId: "p2", shopPublicId: "b", shopName: "B" }), line({ productId: "p3" })])
        expect(shops.map((s) => [s.name, s.lines.length])).toEqual([["A", 2], ["B", 1]])
    })

    it("says what stops a line from being ordered", () => {
        expect(lineProblem(line())).toBeNull()
        expect(lineProblem(line({ buyable: false }))).toBe("gone")
        expect(lineProblem(line({ stock: 19 }))).toBe("stock")
        expect(lineProblem(line({ quantity: 9 }))).toBe("min")
    })

    it("knows a free delivery from no delivery", () => {
        const [shop] = groupByShop([line()])
        expect(feeTo(shop, "Tunis")).toBe(0)
        expect(feeTo(shop, "Gabès")).toBeNull()
        expect(feeTo(shop, null)).toBeNull()
    })

    it("adds the fee only where delivery is chosen, and leaves out what cannot be bought", () => {
        const shops = groupByShop([line(), line({ productId: "p2", buyable: false })])
        expect(requestTotals(shops, {}, "Sfax")).toEqual({ ht: 200, tax: 50.38, delivery: 0, total: 250.38 })
        expect(requestTotals(shops, { a: "DELIVERY" }, "Sfax")).toEqual({ ht: 200, tax: 50.38, delivery: 90, total: 340.38 })
    })

    it("rounds a decimal quantity to the millime, like the order", () => {
        expect(lineAmount(12.519, 2.5)).toBe(31.298)
        expect(lineAmount(null, 3)).toBe(0)
    })

    it("keeps single units and packs of one product apart", () => {
        expect(lineKey("p1", null)).not.toBe(lineKey("p1", "k1"))
    })
})

describe("what the buyer sees of an order", () => {
    const now = new Date("2026-12-26T12:00:00Z")
    it("shows a request nobody answered in time as expired", () => {
        expect(shownStatus("REQUESTED", new Date("2026-12-26T11:59:00Z"), now)).toBe("EXPIRED")
        expect(shownStatus("REQUESTED", new Date("2026-12-26T12:01:00Z"), now)).toBe("REQUESTED")
        expect(shownStatus("ACCEPTED", new Date("2026-12-26T11:59:00Z"), now)).toBe("ACCEPTED")
    })
    it("lists the steps still to come, and none once an order has stopped", () => {
        expect(stepsAhead("REQUESTED")).toEqual(["ACCEPTED", "READY", "COMPLETED"])
        expect(stepsAhead("PREPARING")).toEqual(["READY", "COMPLETED"])
        expect(stepsAhead("COMPLETED")).toEqual([])
        expect(stepsAhead("DECLINED")).toEqual([])
    })
})

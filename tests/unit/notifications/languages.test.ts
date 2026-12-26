// tests/unit/notifications/languages.test.ts
// Run: npm run test:unit
import { describe, expect, test } from "vitest"
import { NOTIFICATION_TYPES } from "@/lib/notifications"
import { NOTIFICATION_GROUPS, groupOf, isMuted, mutedGroups } from "@/lib/notifications/preferences"
import { NOTIFICATION_WORDS, notificationText } from "@/lib/i18n/notifications"
import { accountT } from "@/lib/i18n/account"
import { localeFromCookieHeader } from "@/lib/i18n/cookie-locale"
import { STAFF_PLACE } from "@/lib/access/staff-actions"
import { timeAgo } from "@/lib/shared/time-ago"

const row = { type: "order.accepted", title: "Sfax BTP accepted order 1042", body: null }
const SAMPLE = { number: 1042, shop: "Sfax BTP", total: "120.500", itemName: "Ciment", reason: "Unit changed", count: 2, product: "Ciment", warehouse: "Dépôt", quantity: 3, reorderPoint: 5, who: "Sami", where: "Sfax BTP", role: "Manager", left: 9 }

describe("words", () => {
    test("every type is written in the three languages, with nothing left blank", () => {
        for (const lang of ["en", "fr", "ar"] as const) {
            expect(Object.keys(NOTIFICATION_WORDS[lang]).sort()).toEqual(Object.values(NOTIFICATION_TYPES).sort())
            for (const type of Object.values(NOTIFICATION_TYPES)) {
                const text = NOTIFICATION_WORDS[lang][type](SAMPLE)
                expect(text.title).toBeTruthy()
                expect(`${text.title}${text.body ?? ""}`).not.toMatch(/undefined|null|NaN/)
            }
        }
    })

    test("follow the reader; older rows and unknown types keep their stored text", () => {
        const data = { number: 1042, shop: "Sfax BTP" }
        expect(notificationText("fr", { ...row, data }).title).toBe("Sfax BTP a accepté la commande 1042")
        expect(notificationText("ar", { ...row, data }).title).toContain("1042")
        expect(notificationText("fr", { ...row, data: null }).title).toBe(row.title)
        expect(notificationText("fr", { ...row, type: "test", data }).title).toBe(row.title)
    })

    test("units and the platform team are translated too", () => {
        const price = { type: "catalog.unit.changed", title: "", body: null, data: { ...SAMPLE, from: "PIECE", to: "BAG" } }
        expect(notificationText("fr", price).body).toContain("« pièce » à « sac »")
        const team = { type: "team.member.removed", title: "", body: null, data: { where: STAFF_PLACE } }
        expect(notificationText("fr", team).title).toContain("l'équipe Bayna")
    })
})

describe("switching kinds off", () => {
    test("only known keys count, and security can never be switched off", () => {
        expect(mutedGroups({ mutedNotifications: ["stock-low", "security", 4] })).toEqual(["stock-low"])
        for (const odd of [null, undefined, "x", [], {}, { mutedNotifications: "stock-low" }]) expect(mutedGroups(odd)).toEqual([])
        const all = { mutedNotifications: NOTIFICATION_GROUPS.map((g) => g.key) }
        expect(isMuted(all, "order.received")).toBe(true)
        for (const type of ["account.password.changed", "account.two_factor.off", "account.recovery.used", "account.support.viewed", "shop.application.approved", "team.member.suspended"]) {
            expect(groupOf(type)).toBeNull()
            expect(isMuted(all, type)).toBe(false)
        }
    })

    test("every kind on the page exists and has its words", () => {
        for (const g of NOTIFICATION_GROUPS) {
            for (const type of g.types) expect(Object.values(NOTIFICATION_TYPES) as string[]).toContain(type)
            for (const lang of ["en", "fr", "ar"] as const) for (const k of [`notif.ev.${g.key}`, `notif.ev.${g.key}.hint`]) expect(accountT(lang, k)).not.toBe(k)
        }
    })
})

test("the language comes from the cookie, else English", () => {
    expect(localeFromCookieHeader("a=1; bayna_locale=fr; b=2")).toBe("fr")
    expect(localeFromCookieHeader("bayna_locale=ar")).toBe("ar")
    for (const other of [null, "", "bayna_locale=de", "xbayna_locale=fr"]) expect(localeFromCookieHeader(other)).toBe("en")
})

test("timeAgo in French and Arabic", () => {
    const now = new Date("2026-12-26T12:00:00Z")
    expect(timeAgo(new Date("2026-12-26T11:55:00Z"), now, "fr")).toBe("il y a 5 min")
    expect(timeAgo(new Date("2026-12-24T12:00:00Z"), now, "fr")).toBe("il y a 2 j")
    expect(timeAgo(now, now, "ar")).toBe("الآن")
})

// lib/notifications/index.ts
// Create notifications. Call notify() with the transaction client from withAudit, so the
// notification is saved with the event it reports and never exists for a change that was rolled back.
//
//   await withAudit(guard.actor, async (tx) => {
//       await tx.shop.update({ where: { id }, data: { needsReview: false } })
//       await notify(tx, shop.applicantId, notifications.profileReviewed({ shop: shop.publicShopId }))
//   })
import type { Tx } from "@/lib/audit/run"
import type { Prisma } from "@/app/generated/prisma/client"
import { shopPath } from "@/lib/shops/shop-paths"
import { englishText, type NotificationData } from "@/lib/i18n/notifications"
import { groupOf, isMuted } from "./preferences"

export const NOTIFICATION_TYPES = {
    applicationApproved: "shop.application.approved",
    applicationRejected: "shop.application.rejected",
    profileReviewed: "shop.profile.reviewed",
    priceReviewNeeded: "catalog.unit.changed",
    stockLow: "stock.low",
    stockOut: "stock.out",
    teamJoined: "team.member.joined",
    teamRoleChanged: "team.member.role_changed",
    teamSuspended: "team.member.suspended",
    teamReinstated: "team.member.reinstated",
    teamRemoved: "team.member.removed",
    accountDeletionCancelled: "account.deletion.cancelled",
    supportViewedAccount: "account.support.viewed",
    passwordChanged: "account.password.changed",
    twoFactorOn: "account.two_factor.on",
    twoFactorOff: "account.two_factor.off",
    recoveryCodeUsed: "account.recovery.used",
    orderReceived: "order.received",
    orderCancelled: "order.cancelled",
    orderPlaced: "order.placed",
    orderAccepted: "order.accepted",
    orderDeclined: "order.declined",
    orderReady: "order.ready",
    orderCompleted: "order.completed",
} as const

export type NotificationInput = {
    type: string
    title: string
    body?: string | null
    /** A path inside the app, for example "/shop/<publicShopId>/profile" */
    href?: string | null
    /** What it is about, so it can be shown in the reader's language (lib/i18n/notifications.ts) */
    data?: NotificationData
}

export const TITLE_MAX = 120
export const BODY_MAX = 400

/** Public ids (the ones in shop URLs) of some shops, by shop id: the messages below link to a shop's pages with them. */
export async function shopPublicIds(tx: Tx, shopIds: string[]): Promise<Map<string, string>> {
    if (shopIds.length === 0) return new Map()
    const rows = await tx.shop.findMany({ where: { id: { in: shopIds } }, select: { id: true, publicShopId: true } })
    return new Map(rows.map((r) => [r.id, r.publicShopId]))
}

/** Public ids (the ones in /businesses/<id> URLs) of some businesses, by business id. */
export async function businessPublicIds(tx: Tx, businessIds: string[]): Promise<Map<string, string>> {
    if (businessIds.length === 0) return new Map()
    const rows = await tx.business.findMany({ where: { id: { in: businessIds } }, select: { id: true, publicBusinessId: true } })
    return new Map(rows.map((r) => [r.id, r.publicBusinessId]))
}

// `shop` and `business` below are public ids. Where a message can be about either a shop or a
// business (a team change) exactly one of them is set and the link goes to that area's pages.

/** One message: its type, what it is about and where it leads. The words are in lib/i18n/notifications.ts. */
const message = (type: string, data: NotificationData, href: string): NotificationInput => ({ type, ...englishText(type, data), data, href })

const inventoryOf = (shop: string, product: string) => `${shopPath(shop, "inventory")}?q=${encodeURIComponent(product)}`

/** Ready-made messages, so what is sent and where it leads lives in one place. */
export const notifications = {
    supportViewedAccount: (): NotificationInput => message(NOTIFICATION_TYPES.supportViewedAccount, {}, "/profile"),
    accountDeletionCancelled: (): NotificationInput => message(NOTIFICATION_TYPES.accountDeletionCancelled, {}, "/profile"),
    passwordChanged: (): NotificationInput => message(NOTIFICATION_TYPES.passwordChanged, {}, "/profile/security"),
    twoFactorOn: (): NotificationInput => message(NOTIFICATION_TYPES.twoFactorOn, {}, "/profile/security"),
    twoFactorOff: (): NotificationInput => message(NOTIFICATION_TYPES.twoFactorOff, {}, "/profile/security"),
    recoveryCodeUsed: (a: { left: number }): NotificationInput => message(NOTIFICATION_TYPES.recoveryCodeUsed, { left: a.left }, "/profile/security"),
    applicationApproved: (a: { shop: string }): NotificationInput => message(NOTIFICATION_TYPES.applicationApproved, {}, shopPath(a.shop, "dashboard")),
    applicationRejected: (): NotificationInput => message(NOTIFICATION_TYPES.applicationRejected, {}, "/become-shop"),
    /** One per shop: `itemName` changed unit (`from` and `to` are unit codes), `count` of the shop's products need a price check. */
    priceReviewNeeded: (a: { shop: string; itemName: string; reason: string; count: number; from?: string; to?: string }): NotificationInput =>
        message(
            NOTIFICATION_TYPES.priceReviewNeeded,
            { itemName: a.itemName, reason: a.reason, count: a.count, ...(a.from && a.to ? { from: a.from, to: a.to } : {}) },
            `${shopPath(a.shop, "products")}?review=yes`
        ),
    /** A warehouse of the shop dropped to or below the reorder point of a product. */
    stockLow: (a: { shop: string; product: string; warehouse: string; quantity: number; reorderPoint: number }): NotificationInput =>
        message(NOTIFICATION_TYPES.stockLow, { product: a.product, warehouse: a.warehouse, quantity: a.quantity, reorderPoint: a.reorderPoint }, inventoryOf(a.shop, a.product)),
    /** The last unit of a product, in every warehouse, is gone. */
    stockOut: (a: { shop: string; product: string }): NotificationInput => message(NOTIFICATION_TYPES.stockOut, { product: a.product }, inventoryOf(a.shop, a.product)),
    /** To the person who sent the invite: `who` accepted it and now works in `where` (a shop or business name). */
    teamJoined: (a: { who: string; where: string; role: string; shop?: string | null; business?: string | null }): NotificationInput =>
        message(
            NOTIFICATION_TYPES.teamJoined,
            { who: a.who, where: a.where, role: a.role },
            a.shop ? shopPath(a.shop, "team") : a.business ? `/businesses/${a.business}/team` : "/business/team"
        ),
    /** To the member: their role in `where` changed to `role`. */
    teamRoleChanged: (a: { where: string; role: string; shop?: string | null }): NotificationInput => message(NOTIFICATION_TYPES.teamRoleChanged, { where: a.where, role: a.role }, a.shop ? shopPath(a.shop, "dashboard") : "/shop"),
    teamSuspended: (a: { where: string }): NotificationInput => message(NOTIFICATION_TYPES.teamSuspended, { where: a.where }, "/profile"),
    teamReinstated: (a: { where: string; shop?: string | null }): NotificationInput => message(NOTIFICATION_TYPES.teamReinstated, { where: a.where }, a.shop ? shopPath(a.shop, "dashboard") : "/shop"),
    teamRemoved: (a: { where: string }): NotificationInput => message(NOTIFICATION_TYPES.teamRemoved, { where: a.where }, "/profile"),
    profileReviewed: (a: { shop: string }): NotificationInput => message(NOTIFICATION_TYPES.profileReviewed, {}, shopPath(a.shop, "profile")),
    /** To the shop's people who can answer orders: a buyer placed an order that includes them. */
    orderReceived: (a: { shop: string; order: string; number: number }): NotificationInput => message(NOTIFICATION_TYPES.orderReceived, { number: a.number }, shopPath(a.shop, "orders")),
    /** To the same people: the buyer cancelled the shop's part. */
    orderCancelled: (a: { shop: string; number: number }): NotificationInput => message(NOTIFICATION_TYPES.orderCancelled, { number: a.number }, shopPath(a.shop, "orders")),
    /** To the buyer: their order was placed and is waiting for the shops. */
    orderPlaced: (a: { order: string; number: number; total: string }): NotificationInput => message(NOTIFICATION_TYPES.orderPlaced, { number: a.number, total: a.total }, `/orders/${a.order}`),
    orderAccepted: (a: { order: string; number: number; shop: string }): NotificationInput => message(NOTIFICATION_TYPES.orderAccepted, { number: a.number, shop: a.shop }, `/orders/${a.order}`),
    orderDeclined: (a: { order: string; number: number; shop: string }): NotificationInput => message(NOTIFICATION_TYPES.orderDeclined, { number: a.number, shop: a.shop }, `/orders/${a.order}`),
    orderReady: (a: { order: string; number: number; shop: string }): NotificationInput => message(NOTIFICATION_TYPES.orderReady, { number: a.number, shop: a.shop }, `/orders/${a.order}`),
    orderCompleted: (a: { order: string; number: number; shop: string }): NotificationInput => message(NOTIFICATION_TYPES.orderCompleted, { number: a.number, shop: a.shop }, `/orders/${a.order}`),
}

export type NotificationRow = {
    userId: string
    type: string
    title: string
    body: string | null
    href: string | null
    data?: Prisma.InputJsonObject
}

/**
 * One row per distinct recipient. Blank recipients are dropped, text is trimmed and cut to length,
 * and a link must be a path inside the app (it starts with a single "/") so a notification can
 * never send someone to another site.
 */
export function buildNotifications(recipients: string | (string | null | undefined)[], input: NotificationInput): NotificationRow[] {
    const ids = [...new Set((Array.isArray(recipients) ? recipients : [recipients]).filter((x): x is string => !!x && x.trim() !== ""))]
    const title = input.title.trim().slice(0, TITLE_MAX)
    if (!input.type.trim() || !title) throw new Error("A notification needs a type and a title")
    const href = input.href?.trim()
    const body = input.body?.trim().slice(0, BODY_MAX)
    return ids.map((userId) => ({
        userId,
        type: input.type.trim(),
        title,
        body: body || null,
        href: href && href.startsWith("/") && !href.startsWith("//") ? href : null,
        ...(input.data ? { data: input.data } : {}),
    }))
}

export async function notify(tx: Tx, recipients: string | (string | null | undefined)[], input: NotificationInput) {
    let rows = buildNotifications(recipients, input)
    // Leave out the people who switched this kind off (Account, Notifications)
    if (rows.length > 0 && groupOf(input.type)) {
        const people = await tx.user.findMany({ where: { id: { in: rows.map((r) => r.userId) } }, select: { id: true, preferences: true } })
        const muted = new Set(people.filter((p) => isMuted(p.preferences, input.type)).map((p) => p.id))
        rows = rows.filter((r) => !muted.has(r.userId))
    }
    if (rows.length === 0) return 0
    const { count } = await tx.notification.createMany({ data: rows })
    return count
}

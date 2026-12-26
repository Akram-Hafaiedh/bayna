// lib/notifications/preferences.ts
// Which notifications a person may switch off, and how the choice is kept: User.preferences.mutedNotifications, a list
// of the keys below. Anything not listed here (security, applications, changes to someone's own access) is always sent.
// Pure (unit tested).

export const NOTIFICATION_GROUPS = [
    { key: "my-orders", area: "buyer", types: ["order.placed", "order.accepted", "order.declined", "order.ready", "order.completed"] },
    { key: "order-request", area: "shop", types: ["order.received"] },
    { key: "order-cancelled", area: "shop", types: ["order.cancelled"] },
    { key: "stock-low", area: "shop", types: ["stock.low", "stock.out"] },
    { key: "price-check", area: "shop", types: ["catalog.unit.changed"] },
    { key: "invite-answered", area: "shop", types: ["team.member.joined"] },
] as const

export type NotificationGroupKey = (typeof NOTIFICATION_GROUPS)[number]["key"]

/** The group a type belongs to, or null when it can never be switched off. */
export function groupOf(type: string): NotificationGroupKey | null {
    return NOTIFICATION_GROUPS.find((g) => (g.types as readonly string[]).includes(type))?.key ?? null
}

/** The groups this person switched off. Whatever else is in the stored value is ignored. */
export function mutedGroups(preferences: unknown): NotificationGroupKey[] {
    const list = preferences && typeof preferences === "object" ? (preferences as Record<string, unknown>).mutedNotifications : null
    if (!Array.isArray(list)) return []
    return NOTIFICATION_GROUPS.map((g) => g.key).filter((k) => list.includes(k))
}

export function isMuted(preferences: unknown, type: string): boolean {
    const group = groupOf(type)
    return group !== null && mutedGroups(preferences).includes(group)
}

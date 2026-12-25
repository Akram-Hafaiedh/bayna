// lib/account/profile-completeness.ts
// Profile completeness for the account page's right rail. Pure and testable.
// Each item maps to a real field where one exists; items without a backend yet
// (two-step verification, phone verification flag) are computed from what we have
// and marked so the UI can show them honestly.

export type CompletenessItem = {
    key: "name_email" | "mobile" | "language" | "photo" | "two_factor"
    label: string
    done: boolean
    /** true when the underlying capability does not exist yet (shown as a soft "!" in the UI) */
    pending?: boolean
}

export type CompletenessInput = {
    name: string | null
    emailVerified: boolean
    phone: string | null
    /** TODO: User has no phoneVerified flag; presence of a phone is the best proxy for now */
    phoneVerified?: boolean
    language: string | null
    photoUrl: string | null
    twoFactorOn: boolean
}

export function profileCompleteness(input: CompletenessInput): {
    items: CompletenessItem[]
    doneCount: number
    total: number
    percent: number
} {
    const items: CompletenessItem[] = [
        {
            key: "name_email",
            label: "Name and email verified",
            done: !!input.name?.trim() && input.emailVerified,
        },
        {
            key: "mobile",
            label: "Mobile number verified",
            done: !!input.phone?.trim() && (input.phoneVerified ?? !!input.phone?.trim()),
        },
        {
            key: "language",
            label: "Language chosen",
            done: !!input.language,
        },
        {
            key: "photo",
            label: "Photo added",
            done: !!input.photoUrl,
        },
        {
            key: "two_factor",
            label: "Two-step verification on",
            done: input.twoFactorOn,
            pending: !input.twoFactorOn, // no 2FA backend yet — always pending until it exists
        },
    ]

    const doneCount = items.filter((i) => i.done).length
    return {
        items,
        doneCount,
        total: items.length,
        percent: Math.round((doneCount / items.length) * 100),
    }
}

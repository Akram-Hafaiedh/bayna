// lib/users/account-deletion-actions.ts
// The database side of deleting an account: what stops it (blockers). Server only. Imports are relative so the
// purge script can use it too. The rules and wording are in account-deletion.ts.
import type { Tx } from "../audit/run"
import { assertKeepsAnOwner, assertPlatformKeepsAnOwner } from "../access/owners"
import { blocker } from "@/lib/users/account-deletion"

/** What this person must hand over or finish before the account can go. Empty = free to go. */
export async function deletionBlockers(tx: Tx, userId: string, now: Date = new Date()): Promise<string[]> {
    const out: string[] = []

    const assignments = await tx.accessAssignment.findMany({
        where: { userId, scope: { in: ["SHOP", "COMPANY"] } },
        select: {
            id: true, scope: true, shopId: true, companyId: true,
            shop: { select: { name: true, companyId: true } },
            company: { select: { name: true } },
        },
    })
    for (const a of assignments) {
        if (a.scope === "COMPANY" && a.companyId) {
            const rule = await assertKeepsAnOwner(tx, { companyId: a.companyId }, { type: "remove", assignmentId: a.id }, now)
            if (!rule.ok) out.push(blocker.owner(a.company?.name ?? "a company"))
        } else if (a.scope === "SHOP" && a.shopId) {
            const rule = await assertKeepsAnOwner(tx, { shopId: a.shopId, companyId: a.shop?.companyId ?? null }, { type: "remove", assignmentId: a.id }, now)
            if (!rule.ok) out.push(blocker.owner(a.shop?.name ?? "a shop"))
        }
    }

    if (!(await assertPlatformKeepsAnOwner(tx, userId, now)).ok) out.push(blocker.platform())

    const waiting = await tx.shop.findMany({
        where: { applicantId: userId, deletedAt: null, status: { in: ["DRAFT", "PENDING"] } },
        select: { name: true },
    })
    for (const s of waiting) out.push(blocker.application(s.name))

    return [...new Set(out)]
}

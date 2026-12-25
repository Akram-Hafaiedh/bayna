// prisma/seed/seeders/addons.ts
// The add-on catalog (extra seats, shops, products) from DEFAULT_ADDONS in lib/billing/addons.ts.
// Creates only the add-ons that are missing: prices set later (db:set-addon-price) are never
// touched, and an add-on an admin edited keeps its row.
import type { Seeder } from "../core"
import { DEFAULT_ADDONS } from "@/lib/billing/addons"
import { serializeActor, systemActor } from "@/lib/audit/actor"

export const addons: Seeder = {
    name: "addons",
    kind: "reference",
    description: "Add-ons (extra seats, shops, products) with their prices",
    needs: [],
    async run({ prisma, log }) {
        const created = await prisma.$transaction(async (tx) => {
            await tx.$executeRaw`SELECT set_config('app.audit', ${serializeActor(systemActor("SEED", "Seed"))}, true)`
            let n = 0
            for (const a of DEFAULT_ADDONS) {
                const existing = await tx.addOn.findUnique({ where: { key: a.key }, select: { id: true } })
                if (existing) continue
                await tx.addOn.create({
                    data: {
                        key: a.key,
                        name: a.name,
                        description: a.description,
                        limitKey: a.limitKey,
                        unitQty: a.unitQty,
                        sortOrder: a.sortOrder,
                    },
                })
                n++
            }
            return n
        })
        if (created === 0) log("add-ons already exist")
        return created === 0 ? "already there" : `${created} add-ons created`
    },
}

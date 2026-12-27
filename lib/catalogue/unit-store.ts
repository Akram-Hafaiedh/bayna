// lib/catalogue/unit-store.ts
// Reads the units. Server-only (imports prisma); the logic around them is in units.ts.
import { cache } from "react"
import { prisma } from "@/lib/prisma"
import type { UnitInfo } from "./units"

/** Every unit, switched off ones included (old products and orders still name them). Read once per request. */
export const getUnits = cache(async (): Promise<UnitInfo[]> => {
    const rows = await prisma.unit.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] })
    return rows.map((u) => ({
        code: u.code,
        name: u.name,
        label: { en: u.labelEn, fr: u.labelFr, ar: u.labelAr },
        kind: u.kind,
        factor: Number(u.factor),
        decimals: u.decimals,
        isActive: u.isActive,
    }))
})

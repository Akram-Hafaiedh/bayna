// app/api/admin/units/[code]/route.ts
// PATCH /api/admin/units/:code   edit a unit, or switch it off. Never deleted: products and orders point to it.
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePlatform } from "@/lib/access/guard"
import { withAudit } from "@/lib/audit/run"
import { parseUnitFields } from "@/lib/catalogue/unit-input"
import { UNIT_USE, usesOf } from "@/lib/catalogue/unit-use"

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })

export async function PATCH(req: Request, { params }: { params: Promise<{ code: string }> }) {
    try {
        const guard = await requirePlatform("catalog.category.update", req)
        if (!guard.ok) return bad(guard.error, guard.status)

        const { code } = await params
        const row = await prisma.unit.findUnique({
            where: { code },
            select: { name: true, labelEn: true, labelFr: true, labelAr: true, kind: true, factor: true, decimals: true, isActive: true, _count: { select: UNIT_USE } },
        })
        if (!row) return bad("Unit not found", 404)

        const { _count, ...unit } = row
        const current = { ...unit, factor: Number(unit.factor) }
        const fields = parseUnitFields({ ...current, ...((await req.json().catch(() => null)) ?? {}) }, usesOf(_count) > 0 ? current : null)
        if (!fields.ok) return bad(fields.error)

        await withAudit(guard.actor, (tx) => tx.unit.update({ where: { code }, data: fields.value }))
        return NextResponse.json({ code })
    } catch (error) {
        console.error("Update unit error:", error)
        return bad("Something went wrong", 500)
    }
}

// app/api/admin/units/route.ts
// GET  /api/admin/units   every unit, with how much it is used
// POST /api/admin/units   add a unit
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePlatform } from "@/lib/access/guard"
import { withAudit } from "@/lib/audit/run"
import { parseUnitFields, unitCode } from "@/lib/catalogue/unit-input"
import { UNIT_USE, usesOf } from "@/lib/catalogue/unit-use"

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })

export async function GET(req: Request) {
    try {
        const guard = await requirePlatform("catalog.category.view", req)
        if (!guard.ok) return bad(guard.error, guard.status)

        const rows = await prisma.unit.findMany({
            orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
            select: { code: true, name: true, labelEn: true, labelFr: true, labelAr: true, kind: true, factor: true, decimals: true, isActive: true, _count: { select: UNIT_USE } },
        })
        return NextResponse.json({
            units: rows.map(({ _count, factor, ...u }) => ({
                ...u,
                factor: Number(factor),
                itemCount: _count.catalogItems,
                productCount: _count.products,
                inUse: usesOf(_count) > 0,
            })),
        })
    } catch (error) {
        console.error("List units error:", error)
        return bad("Something went wrong", 500)
    }
}

export async function POST(req: Request) {
    try {
        const guard = await requirePlatform("catalog.category.create", req)
        if (!guard.ok) return bad(guard.error, guard.status)

        const fields = parseUnitFields((await req.json().catch(() => null)) ?? {})
        if (!fields.ok) return bad(fields.error)
        const code = unitCode(fields.value.name)
        if (!code) return bad("The name needs Latin letters or numbers")

        const last = await prisma.unit.aggregate({ _max: { sortOrder: true } })
        await withAudit(guard.actor, (tx) => tx.unit.create({ data: { ...fields.value, code, sortOrder: (last._max.sortOrder ?? 0) + 1 } }))
        return NextResponse.json({ code }, { status: 201 })
    } catch (error) {
        if ((error as { code?: string })?.code === "P2002") return bad("A unit with this name already exists", 409)
        console.error("Create unit error:", error)
        return bad("Something went wrong", 500)
    }
}

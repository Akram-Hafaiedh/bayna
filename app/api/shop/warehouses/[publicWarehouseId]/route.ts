// app/api/shop/warehouses/[publicWarehouseId]/route.ts
// PATCH   edit fields, and/or { makeDefault: true }, { archived: true | false }, { linked: true | false }
// DELETE  only a warehouse that never had a movement (otherwise archive it)
// All need inventory.location.manage. A warehouse belongs to the company: once several shops sell from it, changing it
// (or choosing which shops do) needs that key from a company role. Which one is the default is each shop's choice.
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireShop, type ShopGuard } from "@/lib/access/guard"
import { withAudit } from "@/lib/audit/run"
import { limitBlock } from "@/lib/plans/plan-limits"
import {
    archiveWarehouse, deleteWarehouse, makeDefaultWarehouse, restoreWarehouse, linkWarehouse, unlinkWarehouse, StockError,
} from "@/lib/inventory/stock-actions"
import { warehouseDto } from "@/lib/inventory/warehouse-dto"
import { companyWarehouseIdOf, warehouseIdOf } from "@/lib/shared/resolve-public"
import { parseWarehouseFields } from "@/lib/inventory/warehouse-input"

const bad = (error: string, status = 400, extra?: Record<string, unknown>) => NextResponse.json({ error, ...extra }, { status })

const SHARED_WAREHOUSE = "Other shops sell from this warehouse too, so only people with a company role can change it"

/** The shop's own people may change a warehouse only their shop uses. */
async function mayManage(guard: ShopGuard, warehouseId: string): Promise<boolean> {
    if (guard.canCompany("inventory.location.manage")) return true
    return (await prisma.shopWarehouse.count({ where: { warehouseId, shopId: { not: guard.shop.id } } })) === 0
}

export async function PATCH(req: Request, { params }: { params: Promise<{ publicWarehouseId: string }> }) {
    try {
        const { publicWarehouseId } = await params
        const guard = await requireShop("inventory.location.manage", req)
        if (!guard.ok) return bad(guard.error, guard.status)

        const body = await req.json().catch(() => null)
        if (typeof body !== "object" || body === null || Array.isArray(body)) return bad("Invalid request")
        const b = body as Record<string, unknown>

        if (b.linked !== undefined) {
            if (typeof b.linked !== "boolean") return bad("linked must be true or false")
            if (!guard.canCompany("inventory.location.manage")) return bad("Only people with a company role can choose which shops sell from a warehouse", 403)
            const target = await companyWarehouseIdOf(guard.shop.companyId, publicWarehouseId)
            if (!target) return bad("Warehouse not found", 404)
            await withAudit(guard.actor, (tx) => (b.linked ? linkWarehouse : unlinkWarehouse)(tx, guard.shop.id, target))
            return NextResponse.json({ message: b.linked ? "This shop now sells from this warehouse" : "This shop no longer sells from this warehouse" })
        }

        const internalId = await warehouseIdOf(guard.shop.id, publicWarehouseId)
        const current = internalId ? await prisma.warehouse.findUnique({ where: { id: internalId } }) : null
        if (!current) return bad("Warehouse not found", 404)

        const fields = parseWarehouseFields(b, current)
        if (!fields.ok) return bad(fields.error)
        if (b.archived !== undefined && typeof b.archived !== "boolean") return bad("archived must be true or false")
        if (b.makeDefault !== undefined && b.makeDefault !== true) return bad("makeDefault can only be true")

        if ((Object.keys(fields.value).length > 0 || b.archived !== undefined) && !(await mayManage(guard, current.id))) return bad(SHARED_WAREHOUSE, 403)

        // Bringing an archived warehouse back uses a place of the plan again
        if (b.archived === false && current.archivedAt) {
            const blocked = await limitBlock(guard.shop.companyId, "warehouses")
            if (blocked) return bad(blocked, 403, { code: "plan_limit" })
        }

        const warehouse = await withAudit(guard.actor, async (tx) => {
            if (Object.keys(fields.value).length > 0) await tx.warehouse.update({ where: { id: current.id }, data: fields.value })
            if (b.archived === true) await archiveWarehouse(tx, guard.shop.id, current.id)
            if (b.archived === false) await restoreWarehouse(tx, guard.shop.id, current.id)
            if (b.makeDefault === true) await makeDefaultWarehouse(tx, guard.shop.id, current.id)
            return tx.warehouse.findUniqueOrThrow({ where: { id: current.id } })
        })
        return NextResponse.json({ warehouse: warehouseDto(warehouse) })
    } catch (error) {
        if (error instanceof StockError) return bad(error.message, error.status)
        console.error("Update warehouse error:", error)
        return bad("Something went wrong", 500)
    }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ publicWarehouseId: string }> }) {
    try {
        const { publicWarehouseId } = await params
        const guard = await requireShop("inventory.location.manage", req)
        if (!guard.ok) return bad(guard.error, guard.status)
        const internalId = await warehouseIdOf(guard.shop.id, publicWarehouseId)
        if (!internalId) return bad("Warehouse not found", 404)
        if (!(await mayManage(guard, internalId))) return bad(SHARED_WAREHOUSE, 403)
        await withAudit(guard.actor, (tx) => deleteWarehouse(tx, guard.shop.id, internalId))
        return NextResponse.json({ message: "Warehouse deleted" })
    } catch (error) {
        if (error instanceof StockError) return bad(error.message, error.status)
        console.error("Delete warehouse error:", error)
        return bad("Something went wrong", 500)
    }
}

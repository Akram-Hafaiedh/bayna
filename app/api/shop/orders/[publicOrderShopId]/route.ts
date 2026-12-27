// app/api/shop/orders/[publicOrderShopId]/route.ts
// One slice of an order as the shop sees it. GET shows it; PATCH moves it (accept, decline, start,
// ready, complete, cancel) — the permission needed depends on the action, checked here.
import { NextResponse } from "next/server";
import { requireShop } from "@/lib/access/guard";
import { prisma } from "@/lib/prisma";
import { toQty } from "@/lib/shared/quantity";
import { withAudit } from "@/lib/audit/run";
import { applyOrderMove, actionsFor, type OrderAction } from "@/lib/orders/order-actions";
import { OrderError } from "@/lib/orders/create-order";
import { expireLateRequests } from "@/lib/orders/expire-orders";
import type { ShopPermission } from "@/lib/access/catalogue";
import { SHOP_ACTION_PERMISSION } from "@/lib/orders/order-permissions";

const failed = () => NextResponse.json({ error: "Something went wrong" }, { status: 500 });

type Ctx = { params: Promise<{ publicOrderShopId: string }> };

async function loadSlice(publicOrderShopId: string, shopId: string) {
    return prisma.orderShop.findFirst({
        where: { publicOrderShopId, shopId },
        include: {
            order: { select: { publicOrderId: true, orderNumber: true, buyerName: true, buyerPhone: true, buyerNote: true, deliveryAddress: true, deliveryCity: true, deliveryGovernorate: true, status: true } },
            items: { orderBy: { createdAt: "asc" }, include: { taxes: { orderBy: { sortOrder: "asc" } } } },
            history: { orderBy: { createdAt: "asc" }, select: { fromStatus: true, toStatus: true, actor: true, note: true, createdAt: true } },
        },
    });
}

function present(s: NonNullable<Awaited<ReturnType<typeof loadSlice>>>, can: (k: ShopPermission) => boolean) {
    return {
        id: s.publicOrderShopId,
        orderId: s.order.publicOrderId,
        orderNumber: s.order.orderNumber,
        orderStatus: s.order.status,
        buyerName: s.order.buyerName,
        buyerPhone: s.order.buyerPhone,
        buyerNote: s.order.buyerNote,
        deliveryAddress: s.order.deliveryAddress,
        deliveryCity: s.order.deliveryCity,
        deliveryGovernorate: s.order.deliveryGovernorate,
        status: s.status,
        fulfilment: s.fulfilment,
        shopName: s.shopName,
        shopPhone: s.shopPhone,
        pickupAddress: s.pickupAddress,
        subtotalHt: Number(s.subtotalHt),
        taxTotal: Number(s.taxTotal),
        deliveryFee: Number(s.deliveryFee),
        totalTtc: Number(s.totalTtc),
        expiresAt: s.expiresAt,
        items: s.items.map((i) => ({
            name: i.productName,
            sku: i.sku,
            unit: i.unit,
            quantity: toQty(i.quantity),
            pack: i.packName ? { name: i.packName, size: toQty(i.packSize) } : null,
            unitPriceTtc: Number(i.unitPriceTtc),
            lineTotalTtc: Number(i.lineTotalTtc),
        })),
        history: s.history,
        actions: (Object.keys(SHOP_ACTION_PERMISSION) as OrderAction[])
            .filter((act) => can(SHOP_ACTION_PERMISSION[act]!) && actionsFor(s.status, "SHOP").some((m) => m.action === act))
            .map((act) => ({ action: act, label: actionsFor(s.status, "SHOP").find((m) => m.action === act)!.label })),
    };
}

export async function GET(req: Request, ctx: Ctx) {
    try {
        const guard = await requireShop("order.request.view_all", req);
        if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });
        const { publicOrderShopId } = await ctx.params;
        const slice = await loadSlice(publicOrderShopId, guard.shop.id);
        if (!slice) return NextResponse.json({ error: "Order not found" }, { status: 404 });
        return NextResponse.json({ order: present(slice, guard.can) });
    } catch (error) {
        console.error("Get shop order error:", error);
        return failed();
    }
}

export async function PATCH(req: Request, ctx: Ctx) {
    try {
        const { publicOrderShopId } = await ctx.params;
        const body = (await req.json().catch(() => null)) as { action?: unknown; warehouseId?: unknown; note?: unknown } | null;
        const action = typeof body?.action === "string" ? body.action : "";
        const needed = SHOP_ACTION_PERMISSION[action];
        if (!needed) return NextResponse.json({ error: "Unknown action" }, { status: 400 });

        const guard = await requireShop(needed, req);
        if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

        const slice = await prisma.orderShop.findFirst({
            where: { publicOrderShopId, shopId: guard.shop.id },
            select: { id: true, orderId: true },
        });
        if (!slice) return NextResponse.json({ error: "Order not found" }, { status: 404 });

        // The client names the warehouse by its public id; resolve it inside this shop
        let warehouseId: string | null = null;
        if (typeof body?.warehouseId === "string" && body.warehouseId) {
            const wh = await prisma.warehouse.findFirst({
                where: { publicWarehouseId: body.warehouseId, shops: { some: { shopId: guard.shop.id } }, archivedAt: null },
                select: { id: true },
            });
            if (!wh) return NextResponse.json({ error: "Warehouse not found" }, { status: 404 });
            warehouseId = wh.id;
        }
        const note = typeof body?.note === "string" ? body.note.slice(0, 300) : null;

        await expireLateRequests({ orderId: slice.orderId });
        await withAudit(guard.actor, async (tx) =>
            applyOrderMove(tx, {
                orderShopId: slice.id,
                action: action as OrderAction,
                actor: "SHOP",
                userId: guard.userId,
                note,
                warehouseId,
            })
        );

        const fresh = await loadSlice(publicOrderShopId, guard.shop.id);
        return NextResponse.json({ order: fresh ? present(fresh, guard.can) : null });
    } catch (error) {
        if (error instanceof OrderError) return NextResponse.json({ error: error.message }, { status: error.status });
        console.error("Update shop order error:", error);
        return failed();
    }
}

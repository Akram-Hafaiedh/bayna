// app/api/orders/[publicOrderId]/route.ts
// One of the buyer's own orders. GET shows it (slices, items, the visible timeline); PATCH cancels
// the slices the buyer may still cancel (lib/orders/order-actions.ts decides what is allowed).
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { toQty } from "@/lib/shared/quantity";
import { withAudit } from "@/lib/audit/run";
import { actorFromSession, requestMeta } from "@/lib/audit/actor";
import { applyOrderMove, actionsFor } from "@/lib/orders/order-actions";
import { deriveOrderStatus, shownStatus } from "@/lib/orders/order-status";
import { OrderError } from "@/lib/orders/create-order";
import { expireLateRequests } from "@/lib/orders/expire-orders";

const unauthorized = () => NextResponse.json({ error: "Sign in to see your orders" }, { status: 401 });
const failed = () => NextResponse.json({ error: "Something went wrong" }, { status: 500 });

type Ctx = { params: Promise<{ publicOrderId: string }> };

async function ownOrder(publicOrderId: string, userId: string) {
    return prisma.order.findFirst({
        where: { publicOrderId, buyerId: userId, deletedAt: null },
        include: {
            shops: {
                orderBy: { createdAt: "asc" },
                include: {
                    shop: { select: { publicShopId: true, status: true, deletedAt: true } },
                    items: { orderBy: { createdAt: "asc" }, include: { taxes: { orderBy: { sortOrder: "asc" } } } },
                    history: {
                        where: { customerVisible: true },
                        orderBy: { createdAt: "asc" },
                        select: { fromStatus: true, toStatus: true, actor: true, note: true, createdAt: true },
                    },
                },
            },
        },
    });
}

function present(order: NonNullable<Awaited<ReturnType<typeof ownOrder>>>) {
    const now = new Date();
    const shown = order.shops.map((s) => shownStatus(s.status, s.expiresAt, now));
    return {
        id: order.publicOrderId,
        number: order.orderNumber,
        status: deriveOrderStatus(shown),
        buyerName: order.buyerName,
        buyerPhone: order.buyerPhone,
        buyerNote: order.buyerNote,
        deliveryAddress: order.deliveryAddress,
        deliveryCity: order.deliveryCity,
        deliveryGovernorate: order.deliveryGovernorate,
        subtotalHt: Number(order.subtotalHt),
        taxTotal: Number(order.taxTotal),
        deliveryFee: Number(order.deliveryFee),
        totalTtc: Number(order.totalTtc),
        createdAt: order.createdAt,
        shops: order.shops.map((s, n) => ({
            id: s.publicOrderShopId,
            shopName: s.shopName,
            /** Null once the shop has no public page */
            shopPublicId: s.shop.status === "ACTIVE" && s.shop.deletedAt === null ? s.shop.publicShopId : null,
            shopPhone: s.shopPhone,
            pickupAddress: s.pickupAddress,
            status: shown[n],
            fulfilment: s.fulfilment,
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
                unitPriceHt: Number(i.unitPriceHt),
                lineSubtotalHt: Number(i.lineSubtotalHt),
                unitPriceTtc: Number(i.unitPriceTtc),
                lineTotalTtc: Number(i.lineTotalTtc),
                taxes: i.taxes.map((t) => ({ name: t.name, amount: Number(t.amount) })),
            })),
            history: [
                ...s.history.map((h) => ({ from: h.fromStatus, to: h.toStatus, actor: h.actor, note: h.note, at: h.createdAt })),
                // Not written down yet, but the time to answer has passed
                ...(shown[n] !== s.status ? [{ from: s.status, to: shown[n], actor: "SYSTEM", note: null, at: s.expiresAt }] : []),
            ],
            // What the buyer may still do with this slice
            actions: actionsFor(shown[n], "BUYER").map((m) => m.action),
        })),
    };
}

export async function GET(req: Request, ctx: Ctx) {
    try {
        const session = await auth();
        if (!session?.user?.id) return unauthorized();
        const { publicOrderId } = await ctx.params;
        const order = await ownOrder(publicOrderId, session.user.id);
        if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
        return NextResponse.json({ order: present(order) });
    } catch (error) {
        console.error("Get order error:", error);
        return failed();
    }
}

export async function PATCH(req: Request, ctx: Ctx) {
    try {
        const session = await auth();
        if (!session?.user?.id) return unauthorized();
        const { publicOrderId } = await ctx.params;

        const body = (await req.json().catch(() => null)) as { action?: unknown; slice?: unknown; note?: unknown } | null;
        if (body?.action !== "cancel" && body?.action !== "dispute") {
            return NextResponse.json({ error: "Only cancel and dispute are supported here" }, { status: 400 });
        }
        // `slice` = one shop's publicOrderShopId; without it the whole order is cancelled
        const slicePublicId = typeof body.slice === "string" ? body.slice : null;
        if (body.action === "dispute" && !slicePublicId) {
            return NextResponse.json({ error: "Say which shop's part has the problem" }, { status: 400 });
        }
        const note = typeof body.note === "string" ? body.note.slice(0, 300) : null;

        const order = await prisma.order.findFirst({
            where: { publicOrderId, buyerId: session.user.id, deletedAt: null },
            select: { id: true, shops: { select: { id: true, publicOrderShopId: true, status: true } } },
        });
        if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });

        const targets = slicePublicId
            ? order.shops.filter((s) => s.publicOrderShopId === slicePublicId)
            : order.shops;
        if (targets.length === 0) return NextResponse.json({ error: "Nothing to cancel" }, { status: 409 });

        await expireLateRequests({ orderId: order.id });
        await withAudit(actorFromSession(session, requestMeta(req)), async (tx) => {
            for (const s of targets) {
                try {
                    await applyOrderMove(tx, {
                        orderShopId: s.id,
                        action: body.action as "cancel" | "dispute",
                        actor: "BUYER",
                        userId: session.user!.id,
                        note,
                    });
                } catch (e) {
                    if (e instanceof OrderError && e.status === 409) continue; // already past the point of no return
                    throw e;
                }
            }
        });

        const fresh = await ownOrder(publicOrderId, session.user.id);
        return NextResponse.json({ order: fresh ? present(fresh) : null });
    } catch (error) {
        if (error instanceof OrderError) return NextResponse.json({ error: error.message }, { status: error.status });
        console.error("Update order error:", error);
        return failed();
    }
}

// app/api/shop/orders/route.ts
// The shop's order inbox: one row per slice (OrderShop) of orders that involve this shop. The shop
// never sees the other shops' slices — each slice is its own order to them.
import { NextResponse } from "next/server";
import { requireShop } from "@/lib/access/guard";
import { prisma } from "@/lib/prisma";
import { isOrderShopStatus } from "@/lib/orders/order-status";

export async function GET(req: Request) {
    try {
        const guard = await requireShop("order.request.view_all", req);
        if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

        const url = new URL(req.url);
        const status = url.searchParams.get("status");
        const q = url.searchParams.get("q")?.trim().slice(0, 100) ?? "";

        const slices = await prisma.orderShop.findMany({
            where: {
                shopId: guard.shop.id,
                ...(isOrderShopStatus(status) ? { status } : {}),
                ...(q
                    ? {
                          OR: [
                              { order: { publicOrderId: { contains: q, mode: "insensitive" } } },
                              { order: { buyerName: { contains: q, mode: "insensitive" } } },
                              { items: { some: { productName: { contains: q, mode: "insensitive" } } } },
                          ],
                      }
                    : {}),
            },
            orderBy: [{ status: "asc" }, { createdAt: "desc" }],
            take: 100,
            select: {
                id: true,
                publicOrderShopId: true,
                status: true,
                fulfilment: true,
                totalTtc: true,
                createdAt: true,
                expiresAt: true,
                order: {
                    select: {
                        publicOrderId: true,
                        orderNumber: true,
                        buyerName: true,
                        buyerPhone: true,
                        deliveryGovernorate: true,
                        deliveryCity: true,
                    },
                },
                items: {
                    select: { productName: true, quantity: true, unit: true },
                    take: 4,
                },
                _count: { select: { items: true } },
            },
        });

        return NextResponse.json({
            orders: slices.map((s) => ({
                id: s.publicOrderShopId,
                orderId: s.order.publicOrderId,
                orderNumber: s.order.orderNumber,
                buyerName: s.order.buyerName,
                buyerPhone: s.order.buyerPhone,
                delivery: s.fulfilment === "DELIVERY" ? { city: s.order.deliveryCity, governorate: s.order.deliveryGovernorate } : null,
                status: s.status,
                fulfilment: s.fulfilment,
                totalTtc: Number(s.totalTtc),
                createdAt: s.createdAt,
                expiresAt: s.expiresAt,
                items: s.items,
                itemCount: s._count.items,
            })),
        });
    } catch (error) {
        console.error("List shop orders error:", error);
        return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
    }
}

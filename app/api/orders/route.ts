// app/api/orders/route.ts
// The buyer's orders. POST checks out the cart (lib/orders/create-order.ts); GET lists their orders.
import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { withAudit } from "@/lib/audit/run"
import { actorFromSession, requestMeta } from "@/lib/audit/actor"
import { countedParts, deriveOrderStatus, shownStatus } from "@/lib/orders/order-status"
import { createOrder, OrderError, type CheckoutInput } from "@/lib/orders/create-order"

const unauthorized = () => NextResponse.json({ error: "Sign in to order" }, { status: 401 })
const failed = () => NextResponse.json({ error: "Something went wrong" }, { status: 500 })

export async function GET() {
    try {
        const session = await auth()
        if (!session?.user?.id) return unauthorized()

        const orders = await prisma.order.findMany({
            where: { buyerId: session.user.id, deletedAt: null },
            orderBy: { createdAt: "desc" },
            take: 50,
            select: {
                publicOrderId: true, orderNumber: true, createdAt: true,
                shops: { orderBy: { createdAt: "asc" }, select: { status: true, expiresAt: true, shopName: true, subtotalHt: true, totalTtc: true, _count: { select: { items: true } } } },
            },
        })
        const now = new Date()
        return NextResponse.json({
            orders: orders.map((o) => {
                const counted = countedParts(o.shops, (s) => shownStatus(s.status, s.expiresAt, now))
                return {
                    id: o.publicOrderId,
                    number: o.orderNumber,
                    status: deriveOrderStatus(o.shops.map((s) => shownStatus(s.status, s.expiresAt, now))),
                    items: o.shops.reduce((n, s) => n + s._count.items, 0),
                    subtotalHt: counted.reduce((sum, s) => sum + Number(s.subtotalHt), 0),
                    totalTtc: counted.reduce((sum, s) => sum + Number(s.totalTtc), 0),
                    createdAt: o.createdAt,
                    shops: o.shops.map((s) => ({ name: s.shopName })),
                }
            }),
        })
    } catch (error) {
        console.error("List orders error:", error)
        return failed()
    }
}

export async function POST(req: Request) {
    try {
        const session = await auth()
        if (!session?.user?.id) return unauthorized()

        const body = (await req.json().catch(() => null)) as Partial<CheckoutInput> | null
        const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "")
        const input: CheckoutInput = {
            buyerName: text(body?.buyerName, 120),
            buyerPhone: text(body?.buyerPhone, 30),
            buyerNote: text(body?.buyerNote, 500) || null,
            deliveryAddress: text(body?.deliveryAddress, 300) || null,
            deliveryCity: text(body?.deliveryCity, 80) || null,
            deliveryGovernorate: text(body?.deliveryGovernorate, 60) || null,
            fulfilment:
                body?.fulfilment && typeof body.fulfilment === "object" && !Array.isArray(body.fulfilment)
                    ? Object.fromEntries(
                          Object.entries(body.fulfilment).filter(([, v]) => v === "PICKUP" || v === "DELIVERY")
                      )
                    : {},
        }
        if (!input.buyerName) return NextResponse.json({ error: "Your name is required" }, { status: 400 })
        if (!input.buyerPhone) return NextResponse.json({ error: "A phone number is required" }, { status: 400 })

        const order = await withAudit(actorFromSession(session, requestMeta(req)), (tx) =>
            createOrder(tx, session.user!.id, input)
        )
        return NextResponse.json({ orderId: order.publicOrderId }, { status: 201 })
    } catch (error) {
        if (error instanceof OrderError) return NextResponse.json({ error: error.message }, { status: error.status })
        console.error("Checkout error:", error)
        return failed()
    }
}

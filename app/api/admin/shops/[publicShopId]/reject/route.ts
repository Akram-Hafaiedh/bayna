// app/api/admin/shops/[id]/reject/route.ts
import { NextResponse } from "next/server"
import { requirePlatform } from "@/lib/access/guard"
import { withAudit } from "@/lib/audit/run"
import { notifications, notify } from "@/lib/notifications"
import { prisma } from "@/lib/prisma"
import { Role } from "@/app/generated/prisma/enums"

export async function POST(
    req: Request,
    { params }: { params: Promise<{ publicShopId: string }> }
) {
    try {
        const guard = await requirePlatform("shop.application.reject", req)
        if (!guard.ok) {
            return NextResponse.json({ error: guard.error }, { status: guard.status })
        }

        const { publicShopId } = await params

        const shop = await prisma.shop.findFirst({
            where: { publicShopId },
        })

        if (!shop) {
            return NextResponse.json(
                { error: "Shop not found" },
                { status: 404 }
            )
        }
        const id = shop.id

        // Only a waiting application can be rejected; an approved shop is closed another way
        if (shop.status !== "PENDING" && shop.status !== "DRAFT") {
            return NextResponse.json({ error: "This shop is already approved" }, { status: 400 })
        }

        // Remove the application. The person goes back to CLIENT only when this was their only way
        // in: someone who already runs another shop keeps the company account type.
        await withAudit(guard.actor, async (tx) => {
            await tx.shop.delete({ where: { id } })
            // A business created only for this application goes with it
            if (shop.businessId) {
                await tx.business.deleteMany({
                    where: { id: shop.businessId, shops: { none: {} }, accessAssignments: { none: {} } },
                })
            }
            // Still a company account if they work in another shop or belong to a business
            const otherShops = await tx.accessAssignment.count({
                where: {
                    userId: shop.applicantId,
                    status: "ACTIVE",
                    OR: [{ scope: "SHOP", shopId: { not: id } }, { scope: "BUSINESS" }],
                },
            })
            if (otherShops === 0) {
                await tx.user.update({
                    where: { id: shop.applicantId },
                    data: { role: Role.CLIENT },
                })
            }
            await notify(tx, shop.applicantId, notifications.applicationRejected())
        })

        return NextResponse.json({ message: "Shop application rejected" })
    } catch (error) {
        console.error("Reject shop error:", error)
        return NextResponse.json(
            { error: "Something went wrong" },
            { status: 500 }
        )
    }
}

// app/api/shop/products/company/route.ts
// GET ?q=  the products the company already has that this shop does not sell yet, to add with the shop's own price
import { NextResponse } from "next/server"
import { requireShop } from "@/lib/access/guard"
import { companyProductsToAdd } from "@/lib/shops/shop-products"

export async function GET(req: Request) {
    try {
        const guard = await requireShop("product.listing.create", req)
        if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status })
        const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 100)
        return NextResponse.json(await companyProductsToAdd(guard.shop.id, guard.shop.companyId, q))
    } catch (error) {
        console.error("Company products error:", error)
        return NextResponse.json({ error: "Something went wrong" }, { status: 500 })
    }
}

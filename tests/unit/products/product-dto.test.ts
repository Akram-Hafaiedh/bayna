// tests/unit/products/product-dto.test.ts
// Run: npm run test:unit
import { test } from "vitest"
import assert from "node:assert/strict"
import { productDto } from "@/lib/products/product-dto"
import { warehouseDto } from "@/lib/inventory/warehouse-dto"

test("a product shows its public id as id, and nothing that names the rows or who touched them", () => {
    const row = {
        id: "listing1", publicListingId: "aaaabbbbccccdddd", shopId: "s1", productId: "p1", createdById: "u1", updatedById: "u2", deletedById: null, price: "5.000", stock: 3,
        product: { id: "internal1", publicProductId: "0123456789abcdef", companyId: "c1", createdById: "u1", updatedById: null, name: "Cement" },
    }
    assert.deepEqual(productDto(row as never), { id: "0123456789abcdef", listingId: "aaaabbbbccccdddd", name: "Cement", price: "5.000", stock: 3 })
})

test("a warehouse shows its public id as id, and nothing that names the row or who touched it", () => {
    const out = warehouseDto({ id: "internal1", publicWarehouseId: "fedcba9876543210", companyId: "c1", createdById: "u1", updatedById: null, name: "Main", city: "Tunis" })
    assert.deepEqual(out, { id: "fedcba9876543210", name: "Main", city: "Tunis" })
})

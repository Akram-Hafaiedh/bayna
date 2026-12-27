// lib/catalogue/catalog-input.ts
// Validation of catalogue item fields coming from admin API request bodies.
import { prisma } from "@/lib/prisma"
import { getUnits } from "@/lib/catalogue/unit-store"
import { convert, findUnit, parseUnit } from "@/lib/catalogue/units"
import { isBlank, parseText, type Parsed } from "@/lib/shared/parse"

export type CatalogFields = {
    name: string
    nameAr: string | null
    brand: string | null
    description: string | null
    unit: string
    /** Compare shops in this unit (kg) instead of the one sold (bag) */
    compareUnit: string | null
    categoryId: string
}

/** Full set of fields for a new catalogue item. Name, unit and category are required. */
export async function parseCatalogFields(body: Record<string, unknown>, current?: { unit: string; compareUnit: string | null }): Promise<Parsed<CatalogFields>> {
    const name = parseText(body.name, "Name", 200)
    const nameAr = parseText(body.nameAr, "Arabic name", 200)
    const brand = parseText(body.brand, "Brand", 100)
    const description = parseText(body.description, "Description", 2000)
    for (const r of [name, nameAr, brand, description]) {
        if (!r.ok) return { ok: false, error: r.error }
    }
    if (!name.ok || !name.value) return { ok: false, error: "Name is required" }

    const units = await getUnits()
    const unit = parseUnit(body.unit, units, current?.unit)
    if (!unit.ok) return { ok: false, error: unit.error }
    let compareUnit: string | null = null
    if (!isBlank(body.compareUnit)) {
        const u = parseUnit(body.compareUnit, units, current?.compareUnit ?? undefined)
        if (!u.ok) return { ok: false, error: u.error }
        // A measure (a ton) can only be compared in a unit of the same kind; a package (a bag) in what it holds
        if (findUnit(units, unit.value)?.kind !== "COUNT" && convert(units, unit.value, u.value) === null) {
            return { ok: false, error: "These two units cannot be compared" }
        }
        if (u.value !== unit.value) compareUnit = u.value
    }

    const categoryId = typeof body.categoryId === "string" ? body.categoryId : ""
    if (!categoryId) return { ok: false, error: "Choose a category" }
    const category = await prisma.category.findUnique({ where: { id: categoryId }, select: { id: true } })
    if (!category) return { ok: false, error: "Category not found" }

    return {
        ok: true,
        value: {
            name: name.value,
            nameAr: nameAr.ok ? nameAr.value : null,
            brand: brand.ok ? brand.value : null,
            description: description.ok ? description.value : null,
            unit: unit.value,
            compareUnit,
            categoryId,
        },
    }
}

/** Returns a slug that is not used by another catalogue item. */
export async function uniqueCatalogSlug(base: string): Promise<string> {
    let slug = base || "item"
    for (let n = 2; await prisma.catalogItem.findUnique({ where: { slug }, select: { id: true } }); n++) {
        slug = `${base || "item"}-${n}`
    }
    return slug
}

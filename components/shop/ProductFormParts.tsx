"use client"

// Building blocks shared by the product form (create and edit, linked and custom).
import type { CategoryTree } from "@/lib/shops/shop-products"
import { useUnits } from "@/components/units/UnitsProvider"
import { findUnit, unitDecimals, unitLabel, unitOptions } from "@/lib/catalogue/units"
import { smallestQty } from "@/lib/shared/quantity"
import { MAX_PACKS } from "@/lib/products/product-input"
import { PRODUCT_STATUS_LABEL, SHOP_CHOICES, type ProductStatusValue } from "@/lib/products/product-status"

/** `id` is set for a pack that is already saved; `key` only tells the rows apart */
export type PackDraft = { key: string; id: string | null; name: string; size: string; price: string }

export type FormValues = {
    name: string
    nameAr: string
    description: string
    brand: string
    sku: string
    unit: string
    /** What one unit holds, when it is a package; both empty = not stated */
    contentQty: string
    contentUnit: string
    packs: PackDraft[]
    categoryId: string
    price: string
    stock: string
    minOrderQty: string
    status: ProductStatusValue
}

export type SetField = <K extends keyof FormValues>(key: K, value: FormValues[K]) => void

export const inputClass =
    "w-full h-11 px-3.5 rounded-lg border border-zinc-200 bg-white text-zinc-900 placeholder:text-zinc-400 text-[15px] focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:border-transparent disabled:bg-zinc-50 disabled:text-zinc-500"

export const textareaClass =
    "w-full px-3.5 py-2.5 rounded-lg border border-zinc-200 bg-white text-zinc-900 placeholder:text-zinc-400 text-[15px] focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:border-transparent resize-none"

export function Field({
    label,
    required,
    hint,
    children,
}: {
    label: string
    required?: boolean
    hint?: string
    children: React.ReactNode
}) {
    return (
        <label className="block space-y-1.5">
            <span className="block text-sm font-medium text-zinc-700">
                {label}
                {required && <span className="text-red-500"> *</span>}
            </span>
            {children}
            {hint && <span className="block text-xs text-zinc-400">{hint}</span>}
        </label>
    )
}

export function Section({
    title,
    description,
    children,
}: {
    title: string
    description?: string
    children: React.ReactNode
}) {
    return (
        <fieldset className="space-y-4">
            <legend className="sr-only">{title}</legend>
            <div aria-hidden="true">
                <h3 className="text-sm font-semibold text-zinc-900">{title}</h3>
                {description && <p className="mt-0.5 text-sm text-zinc-500">{description}</p>}
            </div>
            {children}
        </fieldset>
    )
}

/** What the shop sets on any product: price, stock, ordering and visibility. */
export function OfferFields({
    form,
    set,
    stockManagedAt,
}: {
    form: FormValues
    set: SetField
    /** When set, the stock is kept in several warehouses: the field is read-only and points here (the Inventory page) */
    stockManagedAt?: string
}) {
    const units = useUnits()
    const label = unitLabel(units, form.unit)
    const step = smallestQty(unitDecimals(units, form.unit))
    return (
        <Section title="Your offer" description="What this shop charges and has in stock.">
            <div className="grid gap-4 sm:grid-cols-3">
                <Field label={`Price of one ${label} before tax (TND)`} required>
                    <input
                        required
                        type="number"
                        inputMode="decimal"
                        step="0.001"
                        min="0.001"
                        value={form.price}
                        onChange={(e) => set("price", e.target.value)}
                        className={inputClass}
                    />
                </Field>
                <Field label={`Stock (${label})`} hint={stockManagedAt ? "Kept per warehouse. Change it on the Inventory page." : undefined}>
                    <input
                        type="number"
                        inputMode="decimal"
                        step={step}
                        min="0"
                        value={form.stock}
                        onChange={(e) => set("stock", e.target.value)}
                        readOnly={!!stockManagedAt}
                        className={`${inputClass}${stockManagedAt ? " bg-zinc-50 text-zinc-500" : ""}`}
                    />
                    {stockManagedAt && (
                        <a href={stockManagedAt} className="block text-xs text-zinc-600 underline">Manage stock</a>
                    )}
                </Field>
                <Field label={`Min. order (${label})`}>
                    <input
                        type="number"
                        inputMode="decimal"
                        step={step}
                        min={step}
                        placeholder="None"
                        value={form.minOrderQty}
                        onChange={(e) => set("minOrderQty", e.target.value)}
                        className={inputClass}
                    />
                </Field>
            </div>
            <Field
                label="Status"
                hint={form.status === "BLOCKED" ? "The platform team removed this product from sale. Contact support to ask why." : "Active products are visible to customers. Draft and hidden ones are only visible to your team."}
            >
                {form.status === "BLOCKED" ? (
                    <input value={PRODUCT_STATUS_LABEL.BLOCKED} disabled className={inputClass} />
                ) : (
                    <select value={form.status} onChange={(e) => set("status", e.target.value as ProductStatusValue)} className={inputClass}>
                        {SHOP_CHOICES.map((s) => (
                            <option key={s} value={s}>{PRODUCT_STATUS_LABEL[s]}</option>
                        ))}
                    </select>
                )}
            </Field>
        </Section>
    )
}

/** What the product is, for every shop that sells it: the content of a package and the company's reference. */
export function SharedFields({ form, set }: { form: FormValues; set: SetField }) {
    const units = useUnits()
    const label = unitLabel(units, form.unit)
    const isPackage = findUnit(units, form.unit)?.kind === "COUNT"
    return (
        <>
            {isPackage && (
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label={`One ${label} contains`} hint="Optional, for example 50 kg. Buyers then see the price per kg. List another size as its own product.">
                        <input type="number" inputMode="decimal" step="0.001" min="0.001" placeholder="Not stated" value={form.contentQty} onChange={(e) => set("contentQty", e.target.value)} className={inputClass} />
                    </Field>
                    <Field label="Unit of the content" required={form.contentQty !== ""}>
                        <select required={form.contentQty !== ""} value={form.contentUnit} onChange={(e) => set("contentUnit", e.target.value)} className={inputClass}>
                            <option value="">Choose…</option>
                            {unitOptions(units, form.contentUnit).filter((u) => u.value !== form.unit).map((u) => (
                                <option key={u.value} value={u.value}>
                                    {u.label}
                                </option>
                            ))}
                        </select>
                    </Field>
                </div>
            )}
            <Field label="Your SKU" hint="Optional. Your own reference for this product.">
                <input value={form.sku} onChange={(e) => set("sku", e.target.value)} className={inputClass} />
            </Field>
        </>
    )
}

/** Bigger lots at their own price (a pallet of 40 bags). They draw on the same stock. */
export function PacksField({ form, set, canEdit, canEditShared, others }: {
    form: FormValues
    set: SetField
    /** Set the price of a pack, or stop selling it */
    canEdit: boolean
    /** Make a pack, rename or resize it: every shop of the company sees it */
    canEditShared: boolean
    /** Packs the company has for this product that this shop does not sell */
    others: { id: string; name: string; size: number }[]
}) {
    const units = useUnits()
    const label = unitLabel(units, form.unit)
    const step = smallestQty(unitDecimals(units, form.unit))
    const change = (key: string, patch: Partial<PackDraft>) => set("packs", form.packs.map((p) => (p.key === key ? { ...p, ...patch } : p)))
    const unsold = others.filter((o) => !form.packs.some((p) => p.id === o.id))
    const room = canEdit && form.packs.length < MAX_PACKS
    if (form.packs.length === 0 && (!canEdit || (!canEditShared && unsold.length === 0))) return null
    return (
        <Section title="Packs" description="Optional. A bigger lot at its own price, like a pallet of 40. It uses the same stock.">
            {form.packs.map((p) => {
                const saving = Number(form.price) > 0 && Number(p.size) > 0 && Number(p.price) > 0 ? Math.round((1 - Number(p.price) / (Number(p.size) * Number(form.price))) * 100) : null
                return (
                    <div key={p.key} className="space-y-1.5">
                        <div className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_1fr_auto]">
                            <Field label="Name" required>
                                <input required maxLength={40} placeholder="Pallet" disabled={!canEdit || !canEditShared} value={p.name} onChange={(e) => change(p.key, { name: e.target.value })} className={inputClass} />
                            </Field>
                            <Field label={`Contains (${label})`} required>
                                <input required type="number" inputMode="decimal" step={step} min={step} disabled={!canEdit || !canEditShared} value={p.size} onChange={(e) => change(p.key, { size: e.target.value })} className={inputClass} />
                            </Field>
                            <Field label="Price before tax (TND)" required>
                                <input required type="number" inputMode="decimal" step="0.001" min="0.001" disabled={!canEdit} value={p.price} onChange={(e) => change(p.key, { price: e.target.value })} className={inputClass} />
                            </Field>
                            {canEdit && (
                                <button type="button" aria-label={`Remove ${p.name || "pack"}`} onClick={() => set("packs", form.packs.filter((x) => x.key !== p.key))} className="h-11 px-2 text-sm text-zinc-500 hover:text-red-600">
                                    Remove
                                </button>
                            )}
                        </div>
                        {saving !== null && saving !== 0 && (
                            <p className={`text-xs ${saving > 0 ? "text-zinc-500" : "text-amber-700"}`}>
                                {saving > 0 ? `${saving}% cheaper than buying them one by one` : `${-saving}% dearer than buying them one by one`}
                            </p>
                        )}
                    </div>
                )
            })}
            {room && unsold.map((o) => (
                <button
                    key={o.id}
                    type="button"
                    onClick={() => set("packs", [...form.packs, { key: o.id, id: o.id, name: o.name, size: String(o.size), price: "" }])}
                    className="mr-2 h-10 rounded-lg border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 hover:border-zinc-300"
                >
                    Sell &ldquo;{o.name}&rdquo; ({o.size} {label})
                </button>
            ))}
            {room && canEditShared && (
                <button
                    type="button"
                    onClick={() => set("packs", [...form.packs, { key: crypto.randomUUID(), id: null, name: "", size: "", price: "" }])}
                    className="h-10 rounded-lg border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 hover:border-zinc-300"
                >
                    Add a pack
                </button>
            )}
        </Section>
    )
}

/** Identity and classification of a custom product (catalogue products inherit these). */
export function CustomFields({
    form,
    set,
    categories,
}: {
    form: FormValues
    set: SetField
    categories: CategoryTree[]
}) {
    const units = useUnits()
    return (
        <>
            <Section title="Product">
                <Field label="Name" required>
                    <input
                        required
                        value={form.name}
                        onChange={(e) => set("name", e.target.value)}
                        className={inputClass}
                    />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Name (Arabic)">
                        <input
                            dir="rtl"
                            value={form.nameAr}
                            onChange={(e) => set("nameAr", e.target.value)}
                            className={inputClass}
                        />
                    </Field>
                    <Field label="Brand">
                        <input
                            value={form.brand}
                            onChange={(e) => set("brand", e.target.value)}
                            className={inputClass}
                        />
                    </Field>
                </div>
                <Field label="Description">
                    <textarea
                        rows={3}
                        value={form.description}
                        onChange={(e) => set("description", e.target.value)}
                        className={textareaClass}
                    />
                </Field>
            </Section>

            <Section title="Category and unit" description="How the product is grouped and sold.">
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Category">
                        <select
                            value={form.categoryId}
                            onChange={(e) => set("categoryId", e.target.value)}
                            className={inputClass}
                        >
                            <option value="">No category</option>
                            {categories.map((root) =>
                                root.children.length > 0 ? (
                                    <optgroup key={root.id} label={root.name}>
                                        {root.children.map((c) => (
                                            <option key={c.id} value={c.id}>
                                                {c.name}
                                            </option>
                                        ))}
                                    </optgroup>
                                ) : (
                                    <option key={root.id} value={root.id}>
                                        {root.name}
                                    </option>
                                )
                            )}
                        </select>
                    </Field>
                    <Field label="Sold by">
                        <select
                            value={form.unit}
                            onChange={(e) => set("unit", e.target.value)}
                            className={inputClass}
                        >
                            {unitOptions(units, form.unit).map((u) => (
                                <option key={u.value} value={u.value}>
                                    {u.label}
                                </option>
                            ))}
                        </select>
                    </Field>
                </div>
            </Section>
        </>
    )
}

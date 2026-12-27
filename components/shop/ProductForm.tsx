"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { useToast } from "@/components/ui/Toast"
import type { CategoryTree, ProductDetail } from "@/lib/shops/shop-products"
import { useUnits } from "@/components/units/UnitsProvider"
import { findUnit, soldByEn, unitName } from "@/lib/catalogue/units"
import CatalogPicker, { type CatalogResult } from "./CatalogPicker"
import CompanyPicker from "./CompanyPicker"
import {
    CustomFields,
    Field,
    OfferFields,
    PacksField,
    Section,
    SharedFields,
    textareaClass,
    type FormValues,
    type SetField,
} from "./ProductFormParts"
import PhotosField, { sendPhotos, type PhotoDraft } from "@/components/photos/PhotosField"
import { shopFetch } from "@/lib/shops/shop-fetch"
import { useShopHref } from "@/lib/shops/use-shop"
import type { TaxRow } from "@/lib/pricing/taxes"
import TaxFields, { type TaxFormValue } from "./TaxFields"

const EMPTY: FormValues = {
    name: "",
    nameAr: "",
    description: "",
    brand: "",
    sku: "",
    unit: "PIECE",
    contentQty: "",
    contentUnit: "",
    packs: [],
    categoryId: "",
    price: "",
    stock: "0",
    minOrderQty: "",
    status: "ACTIVE",
}

function fromProduct(p: ProductDetail): FormValues {
    return {
        name: p.name,
        nameAr: p.nameAr ?? "",
        description: p.description ?? "",
        brand: p.brand ?? "",
        sku: p.sku ?? "",
        unit: p.unit,
        contentQty: p.contentQty === null ? "" : String(p.contentQty),
        contentUnit: p.contentUnit ?? "",
        packs: p.packs.map((k) => ({ key: k.id, id: k.id, name: k.name, size: String(k.size), price: k.price })),
        categoryId: p.categoryId ?? "",
        price: p.price,
        stock: String(p.stock),
        minOrderQty: p.minOrderQty === null ? "" : String(p.minOrderQty),
        status: p.status,
    }
}

type Source = "catalogue" | "custom" | "company"

function categoryName(tree: CategoryTree[], id: string): string | null {
    for (const root of tree) {
        if (root.id === id) return root.name
        const child = root.children.find((c) => c.id === id)
        if (child) return `${root.name} › ${child.name}`
    }
    return null
}

export default function ProductForm({
    mode,
    categories,
    product,
    stockManagedAt,
    taxes,
    canEditPrice,
    canEditShared,
    canEditTaxes,
    companyHasMore = false,
}: {
    /** "add": sell in this shop a product the company already has (`product`) */
    mode: "create" | "add" | "edit"
    categories: CategoryTree[]
    product?: ProductDetail
    /** The Inventory page of this product, when its stock is in several warehouses */
    stockManagedAt?: string
    /** The company's taxes, in the order they apply */
    taxes: TaxRow[]
    /** product.price.edit in this shop: the price of a pack */
    canEditPrice: boolean
    /** A company role that may change products: the details every shop of the company shows */
    canEditShared: boolean
    /** A company role with product.price.edit: the taxes are shared too */
    canEditTaxes: boolean
    /** The company has products this shop does not sell yet: offer them first */
    companyHasMore?: boolean
}) {
    const router = useRouter()
    const shopHref = useShopHref()
    const units = useUnits()
    const toast = useToast()
    const [form, setForm] = useState<FormValues>(product ? fromProduct(product) : EMPTY)
    const [catalog, setCatalog] = useState<{ id: string; name: string } | null>(
        product?.catalogItem ?? null
    )
    const [source, setSource] = useState<Source>(
        product && !product.catalogItem ? "custom" : mode === "create" && companyHasMore ? "company" : "catalogue"
    )
    const [tax, setTax] = useState<TaxFormValue>({ taxIds: product?.taxIds ?? [], taxExempt: product?.taxExempt ?? false })
    const [photos, setPhotos] = useState<PhotoDraft[]>(product?.photos ?? [])
    const [suggest, setSuggest] = useState(true)
    const [suggestNote, setSuggestNote] = useState("")
    const [error, setError] = useState("")
    const [existing, setExisting] = useState<{ href: string; label: string } | null>(null)
    const [loading, setLoading] = useState(false)

    const isLinked = catalog !== null
    // Catalogue source with nothing picked yet: the picker is shown, nothing to save
    const picking = mode === "create" && source !== "custom" && !catalog

    const set: SetField = (key, value) => setForm((f) => ({ ...f, [key]: value }))

    function chooseSource(next: Source) {
        if (next === source) return
        setSource(next)
        setCatalog(null)
        setForm(EMPTY)
        setError("")
        setExisting(null)
    }

    function pick(item: CatalogResult) {
        setCatalog({ id: item.id, name: item.name })
        setForm((f) => ({
            ...f,
            name: item.name,
            nameAr: item.nameAr ?? "",
            brand: item.brand ?? "",
            unit: item.unit,
            categoryId: item.category.id,
        }))
    }

    function cantFind(query: string) {
        setSource("custom")
        setCatalog(null)
        setSuggest(true)
        setForm({ ...EMPTY, name: query })
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault()
        if (picking) return
        setError("")
        setExisting(null)

        if (mode === "create" && source === "custom" && suggest && !form.categoryId) {
            setError("Choose a category to suggest this item for the catalogue.")
            return
        }

        setLoading(true)
        try {
            const isEdit = mode === "edit" && product
            const isAdd = mode === "add" && product
            // Taxes go with the price. Without permission to change prices nothing about them is sent, so the
            // rest of the form still saves. A new product sends them only when something was chosen.
            const taxPayload = !canEditTaxes || isAdd
                ? {}
                : isEdit
                    ? { taxIds: tax.taxExempt ? [] : tax.taxIds, taxExempt: tax.taxExempt }
                    : tax.taxExempt
                        ? { taxExempt: true }
                        : tax.taxIds.length > 0
                            ? { taxIds: tax.taxIds }
                            : {}
            // Photos are sent first. A photo that is already on the server is not sent again.
            let sent: (PhotoDraft & { key: string })[]
            try {
                sent = isAdd || !canEditShared ? [] : await sendPhotos(photos, "/api/shop/photos", shopFetch as typeof fetch)
            } catch (e) {
                setError(e instanceof Error && e.message ? e.message : "A photo could not be sent. Try again.")
                return
            }
            const images = sent.map((p) => p.key)
            // Only a package has a content; what was typed for a bag does not follow a change to tons
            const isPackage = findUnit(units, form.unit)?.kind === "COUNT"
            const { packs, price, stock, minOrderQty, status, ...shared } = form
            const values = {
                price, stock, minOrderQty, status,
                // Only what the person may change is sent: the rest belongs to every shop of the company
                ...(canEditShared && !isAdd ? { ...shared, contentQty: isPackage ? form.contentQty : "", images } : {}),
                ...(canEditPrice ? { packs: packs.map(({ id, name, size, price }) => ({ id, name, size, price })) } : {}),
            }
            const payload = isEdit
                ? { ...values, ...taxPayload }
                : isAdd
                ? { ...values, productId: product.id }
                : {
                    ...values,
                    ...taxPayload,
                    catalogItemId: catalog?.id,
                    ...(source === "custom" && suggest
                        ? { suggestToCatalogue: true, suggestionNote: suggestNote }
                        : {}),
                }
            const res = await shopFetch(
                isEdit ? `/api/shop/products/${product.id}` : "/api/shop/products",
                {
                    method: isEdit ? "PATCH" : "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload),
                }
            )
            const data = await res.json()
            if (!res.ok) {
                setError(data.error || "Failed to save product")
                if (data.companyProductId) {
                    setExisting({ href: shopHref(`products/new?product=${data.companyProductId}`), label: "Add it to this shop" })
                } else if (data.inTrash) {
                    setExisting({ href: shopHref("products/trash"), label: "Open the Trash" })
                } else if (data.productId) {
                    setExisting({
                        href: shopHref(`products/${data.productId}/edit`),
                        label: "Edit it",
                    })
                } else if (data.catalogItemName) {
                    setExisting({ href: "", label: data.catalogItemName })
                }
                return
            }
            toast.success(isEdit ? `Saved "${form.name || product.name}"` : `Added "${data.product?.name ?? form.name}"`)
            router.push(shopHref("products"))
            router.refresh()
        } catch {
            setError("Something went wrong")
        } finally {
            setLoading(false)
        }
    }

    // The shared details are read, not typed, by people without a company role and when adding a product the company has
    const readOnly = mode === "add" || (mode === "edit" && !canEditShared)
    const shops = product?.otherShops ?? []
    const sharedNote = readOnly ? (
        <p className="rounded-lg bg-zinc-50 px-4 py-3 text-sm text-zinc-600">
            {mode === "add"
                ? `Your company already has this product${shops.length > 0 ? `, sold by ${shops.join(", ")}` : ""}. Set the price of this shop; the rest is shared.`
                : "The details and taxes belong to your company, so only people with a company role can change them. You can change what this shop charges and shows."}
        </p>
    ) : shops.length > 0 ? (
        <p className="rounded-lg bg-zinc-50 px-4 py-3 text-sm text-zinc-600">
            Also sold by {shops.join(", ")}. The details, photos and taxes are shared, so a change shows there too. The offer and pack prices are only for this shop.
        </p>
    ) : null

    const submitLabel = loading
        ? "Saving..."
        : mode === "edit"
            ? "Save changes"
            : mode === "add"
                ? "Add to this shop"
                : "Create product"

    return (
        <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-zinc-200 bg-white p-6 space-y-6"
        >
            {mode === "create" && (
                <SourceChoice value={source} onChange={chooseSource} company={companyHasMore} />
            )}

            {mode === "edit" && product?.suggestion && !isLinked && (
                <SuggestionStatus
                    status={product.suggestion.status}
                    note={product.suggestion.reviewNote}
                />
            )}

            {picking && (source === "company" ? <CompanyPicker /> : <CatalogPicker onPick={pick} onCantFind={cantFind} />)}

            {product && sharedNote}

            {readOnly && product && <SharedSummary product={product} category={categoryName(categories, product.categoryId ?? "")} />}

            {isLinked && !readOnly && (
                <>
                    <LinkedSummary
                        name={catalog.name}
                        nameAr={form.nameAr}
                        brand={form.brand}
                        category={categoryName(categories, form.categoryId)}
                        unit={unitName(units, form.unit)}
                        onChange={
                            mode === "create"
                                ? () => {
                                    setCatalog(null)
                                    setForm(EMPTY)
                                }
                                : undefined
                        }
                    />
                    <Section title="Details" description="Optional. Shown with your offer.">
                        <SharedFields form={form} set={set} />
                        <Field label="Description">
                            <textarea
                                rows={3}
                                value={form.description}
                                onChange={(e) => set("description", e.target.value)}
                                className={textareaClass}
                            />
                        </Field>
                    </Section>
                </>
            )}

            {!picking && !isLinked && !readOnly && (
                <>
                    <CustomFields form={form} set={set} categories={categories} />
                    <SharedFields form={form} set={set} />
                    {mode === "create" && (
                        <SuggestBox
                            checked={suggest}
                            onChange={setSuggest}
                            note={suggestNote}
                            onNote={setSuggestNote}
                        />
                    )}
                </>
            )}

            {!picking && !readOnly && (
                <Section title="Photos" description="Up to 5. The first one is what buyers see in lists.">
                    <PhotosField
                        photos={photos}
                        onChange={setPhotos}
                        disabled={loading}
                        hint={isLinked ? "Optional. Without your own photos, buyers see the catalogue's photo when there is one." : "JPG or PNG. Photos are made smaller for you before they are sent."}
                    />
                </Section>
            )}

            {!picking && (
                <>
                    <OfferFields form={form} set={set} stockManagedAt={stockManagedAt} />
                    <PacksField form={form} set={set} canEdit={canEditPrice} canEditShared={canEditShared && mode !== "add"} others={product?.otherPacks ?? []} />
                    <TaxFields taxes={taxes} value={tax} onChange={setTax} price={form.price} canEdit={canEditTaxes && mode !== "add"} lockedNote={canEditTaxes ? "Taxes are shared by your company's shops. To change them, edit the product after adding it." : undefined} />
                </>
            )}

            {error && (
                <div
                    role="alert"
                    className="rounded-lg bg-red-50 border border-red-100 px-3.5 py-2.5 text-sm text-red-600"
                >
                    {error}
                    {existing?.href && (
                        <>
                            {" "}
                            <Link href={existing.href} className="underline">
                                {existing.label}
                            </Link>
                        </>
                    )}
                    {existing && !existing.href && (
                        <>
                            {" "}
                            Search for &ldquo;{existing.label}&rdquo; in the catalogue.
                        </>
                    )}
                </div>
            )}

            <div className="sticky bottom-0 -mx-6 -mb-6 flex items-center justify-end gap-3 rounded-b-xl border-t border-zinc-200 bg-white/95 px-6 py-3 backdrop-blur">
                <Link
                    href={shopHref("products")}
                    className="h-10 px-3 inline-flex items-center text-sm text-zinc-500 hover:text-zinc-900"
                >
                    Cancel
                </Link>
                <button
                    type="submit"
                    disabled={loading || picking}
                    className="h-10 px-5 rounded-lg bg-zinc-900 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-40"
                >
                    {submitLabel}
                </button>
            </div>
        </form>
    )
}

function SourceChoice({
    value,
    onChange,
    company,
}: {
    /** Offer the products the company already has */
    company: boolean
    value: Source
    onChange: (next: Source) => void
}) {
    const options: { id: Source; title: string; text: string }[] = [
        ...(company ? [{ id: "company" as const, title: "From your company", text: "Already sold by another of your shops. Set this shop's price." }] : []),
        {
            id: "catalogue",
            title: "From the catalogue",
            text: "Pick a known item. Clients can compare your price with other shops.",
        },
        {
            id: "custom",
            title: "Custom product",
            text: "Your own listing. You can also suggest it for the catalogue.",
        },
    ]
    return (
        <div role="radiogroup" aria-label="Product type" className={`grid gap-3 ${company ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
            {options.map((o) => {
                const on = value === o.id
                return (
                    <button
                        key={o.id}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => onChange(o.id)}
                        className={`rounded-lg border p-3.5 text-left transition ${on
                            ? "border-zinc-900 ring-1 ring-zinc-900"
                            : "border-zinc-200 hover:border-zinc-400"
                            }`}
                    >
                        <span className="block text-sm font-medium text-zinc-900">{o.title}</span>
                        <span className="mt-0.5 block text-xs text-zinc-500">{o.text}</span>
                    </button>
                )
            })}
        </div>
    )
}

/** The shared details of a product, for people who may not change them here. */
function SharedSummary({ product, category }: { product: ProductDetail; category: string | null }) {
    const units = useUnits()
    return (
        <div className="space-y-2 rounded-lg border border-zinc-200 px-4 py-3.5">
            <p className="font-medium text-zinc-900">{product.name}</p>
            {product.nameAr && <p className="text-sm text-zinc-500" dir="rtl">{product.nameAr}</p>}
            <p className="text-sm text-zinc-500">{[product.brand, category, soldByEn(units, product), product.sku].filter(Boolean).join(" · ")}</p>
            {product.description && <p className="whitespace-pre-line text-sm text-zinc-700">{product.description}</p>}
            {product.photos.length > 0 && (
                <ul className="flex flex-wrap gap-2 pt-1">
                    {product.photos.map((p, i) => (
                        <li key={p.key}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={p.url} alt={`Photo ${i + 1}`} className="h-16 w-24 rounded-lg border border-zinc-200 object-cover" />
                        </li>
                    ))}
                </ul>
            )}
        </div>
    )
}

function LinkedSummary({
    name,
    nameAr,
    brand,
    category,
    unit,
    onChange,
}: {
    name: string
    nameAr: string
    brand: string
    category: string | null
    unit: string
    onChange?: () => void
}) {
    return (
        <div className="rounded-lg bg-zinc-50 px-4 py-3.5">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">
                        Catalogue item
                    </p>
                    <p className="mt-0.5 font-medium text-zinc-900">{name}</p>
                    {nameAr && (
                        <p className="text-sm text-zinc-500" dir="rtl">
                            {nameAr}
                        </p>
                    )}
                    <p className="mt-1 text-sm text-zinc-500">
                        {[brand, category, unit].filter(Boolean).join(" · ")}
                    </p>
                </div>
                {onChange && (
                    <button
                        type="button"
                        onClick={onChange}
                        className="shrink-0 text-sm text-zinc-500 hover:text-zinc-900"
                    >
                        Change
                    </button>
                )}
            </div>
            <p className="mt-2 text-xs text-zinc-400">
                Name, unit and category come from the catalogue so prices stay comparable.
            </p>
        </div>
    )
}

function SuggestBox({
    checked,
    onChange,
    note,
    onNote,
}: {
    checked: boolean
    onChange: (v: boolean) => void
    note: string
    onNote: (v: string) => void
}) {
    return (
        <div className="rounded-lg border border-zinc-200 p-4 space-y-3">
            <label className="flex items-start gap-2.5 text-sm text-zinc-700">
                <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => onChange(e.target.checked)}
                    className="mt-0.5 rounded border-zinc-300"
                />
                <span>
                    <span className="font-medium text-zinc-900">Suggest this for the catalogue</span>
                    <span className="block text-zinc-500">
                        An admin reviews it. Once approved, your product is linked to the catalogue
                        item and compared with other shops. Your listing stays live meanwhile.
                    </span>
                </span>
            </label>
            {checked && (
                <Field label="Note for the admin" hint="Optional. For example the exact size or standard.">
                    <textarea
                        rows={2}
                        maxLength={500}
                        value={note}
                        onChange={(e) => onNote(e.target.value)}
                        className={textareaClass}
                    />
                </Field>
            )}
        </div>
    )
}

function SuggestionStatus({
    status,
    note,
}: {
    status: "PENDING" | "APPROVED" | "REJECTED"
    note: string | null
}) {
    if (status === "APPROVED") return null
    const pending = status === "PENDING"
    return (
        <div
            className={`rounded-lg px-4 py-3 text-sm ${pending ? "bg-amber-50 text-amber-800" : "bg-zinc-100 text-zinc-700"
                }`}
        >
            {pending
                ? "You suggested this item for the catalogue. It is waiting for review."
                : `Your catalogue suggestion was not accepted${note ? `: ${note}` : "."} The product stays as a custom listing.`}
        </div>
    )
}

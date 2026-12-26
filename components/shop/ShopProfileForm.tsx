"use client"
// components/shop/ShopProfileForm.tsx
// One form for the shop application (/become-shop) and the shop profile (/shop/<publicShopId>/profile).
// It collects the essentials; the parent decides where the body is sent.
import { useState } from "react"
import { GOVERNORATES, findGovernorate } from "@/lib/shared/governorates"
import { formatPhone } from "@/lib/shops/shop-input"
import type { LatLng } from "@/lib/shared/geo"
import LocationPicker, { type PinSource } from "@/components/map/LocationPicker"
import { useAccountLocale } from "@/lib/i18n/use-account-locale"

export type ProfileValues = {
    name: string
    description: string
    phone: string
    whatsapp: string
    address: string
    city: string
    governorate: string
    latitude: number | null
    longitude: number | null
    /** LOOKUP, PIN, GEOCODED, IMPORTED or null: how the saved pin was set */
    locationSource: string | null
    offersDelivery: boolean
    /** The governorates the shop delivers to, with the fee as typed ("" = free) */
    deliveryFees: Record<string, string>
}

export const EMPTY_PROFILE: ProfileValues = {
    name: "",
    description: "",
    phone: "",
    whatsapp: "",
    address: "",
    city: "",
    governorate: "",
    latitude: null,
    longitude: null,
    locationSource: null,
    offersDelivery: false,
    deliveryFees: {},
}

type Props = {
    initial: ProfileValues
    submitLabel: string
    /** Returns an error message, or null when saved */
    onSubmit: (body: Record<string, unknown>) => Promise<string | null>
    /** Shown above the buttons, e.g. the notice that name/address changes are reviewed */
    notice?: React.ReactNode
    disabled?: boolean
    /**
     * Two columns on wide screens: shop and location on the left, contact (and `children`) on the right.
     * Meant for pages that already have the full width, such as a shop in the Business area. On a phone
     * the order stays shop, contact, location, then the save button.
     */
    wide?: boolean
    children?: React.ReactNode
}

const input =
    "w-full h-11 px-3.5 rounded-lg border border-input-line bg-white text-ink text-[15px] placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-mint focus:border-transparent disabled:bg-warm disabled:text-muted"
const feeInput =
    "h-9 w-24 rounded-lg border border-input-line bg-white px-2.5 text-sm text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-mint disabled:bg-warm"
const label = "block text-sm font-medium text-ink"
const card = "rounded-2xl border border-line bg-white p-6 space-y-5"

function Field({ title, required, hint, children }: { title: string; required?: boolean; hint?: string; children: React.ReactNode }) {
    return (
        <div className="space-y-1.5">
            <label className={label}>
                {title} {required && <span className="text-red-500">*</span>}
            </label>
            {children}
            {hint && <p className="text-xs text-muted">{hint}</p>}
        </div>
    )
}

export default function ShopProfileForm({ initial, submitLabel, onSubmit, notice, disabled, wide, children }: Props) {
    const { t, lang } = useAccountLocale()
    const [v, setV] = useState<ProfileValues>({
        ...initial,
        phone: initial.phone ? formatPhone(initial.phone) : "",
        whatsapp: initial.whatsapp ? formatPhone(initial.whatsapp) : "",
    })
    // True once the person placed the pin themselves: only then is the pin sent to the server
    const [pinTouched, setPinTouched] = useState(false)
    const [source, setSource] = useState<PinSource>("PIN")
    const [error, setError] = useState("")
    const [saving, setSaving] = useState(false)
    const [sameFee, setSameFee] = useState("")

    const gov = findGovernorate(v.governorate)
    const centre: LatLng | null = gov ? { latitude: gov.latitude, longitude: gov.longitude } : null
    const pin: LatLng | null = v.latitude != null && v.longitude != null ? { latitude: v.latitude, longitude: v.longitude } : null

    function set<K extends keyof ProfileValues>(key: K, value: ProfileValues[K]) {
        setV((prev) => ({ ...prev, [key]: value }))
    }

    function setFee(governorate: string, fee: string | null) {
        setV((prev) => {
            const next = { ...prev.deliveryFees }
            if (fee === null) delete next[governorate]
            else next[governorate] = fee
            return { ...prev, deliveryFees: next }
        })
    }

    function chooseGovernorate(name: string) {
        const g = findGovernorate(name)
        setV((prev) => {
            // A pin the person did not place this session follows the governorate centre
            // (the server does the same when the governorate changes without a pin)
            const follows = !pinTouched && prev.governorate !== name
            return {
                ...prev,
                governorate: name,
                ...(g && follows ? { latitude: g.latitude, longitude: g.longitude, locationSource: "LOOKUP" } : {}),
            }
        })
    }

    function placePin(p: LatLng, s: PinSource) {
        setPinTouched(true)
        setSource(s)
        setV((prev) => ({ ...prev, latitude: p.latitude, longitude: p.longitude, locationSource: s }))
    }

    async function submit(e: React.FormEvent) {
        e.preventDefault()
        if (disabled) return
        setError("")
        setSaving(true)
        const body: Record<string, unknown> = {
            name: v.name,
            description: v.description,
            phone: v.phone,
            whatsapp: v.whatsapp,
            address: v.address,
            city: v.city,
            governorate: v.governorate,
            offersDelivery: v.offersDelivery,
            deliveryFee: null, // replaced by the fee of each governorate
            deliveryGovernorates: Object.keys(v.deliveryFees),
            deliveryFees: Object.fromEntries(Object.entries(v.deliveryFees).map(([g, fee]) => [g, Number(fee)])),
        }
        if (pinTouched && pin) {
            body.latitude = pin.latitude
            body.longitude = pin.longitude
            body.locationSource = source
        }
        try {
            const message = await onSubmit(body)
            if (message) setError(message)
        } catch {
            setError(t("shopform.errGeneric"))
        } finally {
            setSaving(false)
        }
    }

    const searchText = [v.address, v.city, v.governorate, "Tunisia"].filter((x) => x.trim()).join(", ")

    // Wide: a two-column grid on large screens, each block placed by hand so the phone order stays natural
    const form = wide ? "grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start" : "space-y-6"
    const shopPlace = wide ? "lg:col-start-1 lg:row-start-1" : ""
    const contactPlace = wide ? "lg:col-start-2 lg:row-start-1 lg:row-span-3 lg:space-y-5" : ""
    const locationPlace = wide ? "lg:col-start-1 lg:row-start-2" : ""
    const actionsPlace = wide ? "lg:col-start-1 lg:row-start-3" : ""

    return (
        <form onSubmit={submit} className={form}>
            <section className={`${card} ${shopPlace}`}>
                <h2 className="text-base font-semibold text-ink">{t("shopform.yourShop")}</h2>
                <Field title={t("shopform.name")} required>
                    <input required disabled={disabled} type="text" maxLength={120} placeholder={t("shopform.namePh")} value={v.name} onChange={(e) => set("name", e.target.value)} className={input} />
                </Field>
                <Field title={t("shopform.desc")} hint={t("shopform.descHint")}>
                    <textarea rows={4} disabled={disabled} maxLength={2000} placeholder={t("shopform.descPh")} value={v.description} onChange={(e) => set("description", e.target.value)} className={`${input} h-auto py-2.5 resize-none`} />
                </Field>
            </section>

            <div className={`space-y-6 ${contactPlace}`}>
                <section className={card}>
                    <h2 className="text-base font-semibold text-ink">{t("shopform.contact")}</h2>
                    <div className={`grid gap-4 ${wide ? "sm:grid-cols-2 lg:grid-cols-1" : "sm:grid-cols-2"}`}>
                        <Field title={t("shopform.phone")} required hint={t("shopform.phoneHint")}>
                            <input required disabled={disabled} type="tel" placeholder={t("shopform.phonePh")} value={v.phone} onChange={(e) => set("phone", e.target.value)} className={input} />
                        </Field>
                        <Field title={t("shopform.whatsapp")} hint={t("shopform.whatsappHint")}>
                            <input disabled={disabled} type="tel" placeholder={t("shopform.whatsappPh")} value={v.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} className={input} />
                        </Field>
                    </div>
                </section>
                {wide && children}
            </div>

            <section className={`${card} ${locationPlace}`}>
                <h2 className="text-base font-semibold text-ink">{t("shopform.location")}</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field title={t("shopform.governorate")} required>
                        <select required disabled={disabled} value={v.governorate} onChange={(e) => chooseGovernorate(e.target.value)} className={input}>
                            <option value="">{t("shopform.selectGov")}</option>
                            {GOVERNORATES.map((g) => (
                                <option key={g.name} value={g.name}>
                                    {g.name}
                                </option>
                            ))}
                        </select>
                    </Field>
                    <Field title={t("shopform.city")} required>
                        <input required disabled={disabled} type="text" maxLength={80} placeholder={t("shopform.cityPh")} value={v.city} onChange={(e) => set("city", e.target.value)} className={input} />
                    </Field>
                </div>
                <Field title={t("shopform.address")} hint={t("shopform.addressHint")}>
                    <input disabled={disabled} type="text" maxLength={200} placeholder={t("shopform.addressPh")} value={v.address} onChange={(e) => set("address", e.target.value)} className={input} />
                </Field>
                <div className="space-y-1.5">
                    <p className={label}>{t("shopform.pinTitle")}</p>
                    <LocationPicker centre={centre} pin={pin} searchText={searchText} onChange={placePin} disabled={disabled} />
                    {pin && !pinTouched && v.locationSource === "LOOKUP" && (
                        <p className="text-xs text-amber-700">
                            {t("shopform.pinHint")}
                        </p>
                    )}
                </div>
            </section>

            <section className={card}>
                <h2 className="text-base font-semibold text-ink">{t("shopform.delivery")}</h2>
                <label className="flex items-start gap-3">
                    <input
                        type="checkbox"
                        disabled={disabled}
                        checked={v.offersDelivery}
                        onChange={(e) => set("offersDelivery", e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-input-line accent-teal"
                    />
                    <span>
                        <span className="block text-sm font-medium text-ink">{t("shopform.deliverTitle")}</span>
                        <span className="block text-xs text-muted">{t("shopform.deliverSub")}</span>
                    </span>
                </label>
                {v.offersDelivery && (
                    <div className="space-y-4 border-t border-row-line pt-4">
                        <div>
                            <p className={label}>{t("shopform.deliveryGovs")}</p>
                            <p className="mt-1 text-xs text-muted">{t("shopform.deliveryGovsHint")}</p>
                        </div>
                        <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                            {GOVERNORATES.map((g) => {
                                const fee = v.deliveryFees[g.name]
                                const name = lang === "ar" ? g.nameAr : g.name
                                return (
                                    <li key={g.name} className="flex h-11 items-center justify-between gap-3">
                                        <label className="flex min-w-0 items-center gap-2 text-sm text-ink">
                                            <input
                                                type="checkbox"
                                                disabled={disabled}
                                                checked={fee !== undefined}
                                                onChange={(e) => setFee(g.name, e.target.checked ? "" : null)}
                                                className="h-4 w-4 rounded border-input-line accent-teal"
                                            />
                                            {name}
                                        </label>
                                        {fee !== undefined && (
                                            <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted">
                                                <input
                                                    disabled={disabled}
                                                    type="number"
                                                    min={0}
                                                    max={999999}
                                                    step="0.001"
                                                    inputMode="decimal"
                                                    aria-label={t("shopform.deliveryFeeFor", { gov: name })}
                                                    placeholder={t("shopform.deliveryFree")}
                                                    value={fee}
                                                    onChange={(e) => setFee(g.name, e.target.value)}
                                                    className={feeInput}
                                                />
                                                DT
                                            </span>
                                        )}
                                    </li>
                                )
                            })}
                        </ul>
                        {Object.keys(v.deliveryFees).length > 1 && (
                            <div className="flex flex-wrap items-center gap-2 border-t border-row-line pt-4 text-sm text-ink">
                                <label htmlFor="same-fee">{t("shopform.deliverySame")}</label>
                                <input
                                    id="same-fee"
                                    disabled={disabled}
                                    type="number"
                                    min={0}
                                    max={999999}
                                    step="0.001"
                                    inputMode="decimal"
                                    placeholder={t("shopform.deliveryFree")}
                                    value={sameFee}
                                    onChange={(e) => setSameFee(e.target.value)}
                                    className={feeInput}
                                />
                                <button
                                    type="button"
                                    disabled={disabled}
                                    onClick={() => set("deliveryFees", Object.fromEntries(Object.keys(v.deliveryFees).map((g) => [g, sameFee])))}
                                    className="h-9 rounded-lg border border-input-line px-3 text-sm font-medium text-ink hover:bg-warm disabled:opacity-50"
                                >
                                    {t("shopform.deliveryApply")}
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </section>

            {!wide && children}

            <div className={`space-y-6 ${actionsPlace}`}>
                {notice && <div className="rounded-lg border border-amber-100 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">{notice}</div>}

                {error && <div className="rounded-lg bg-red-50 border border-red-100 px-3.5 py-2.5 text-sm text-danger">{error}</div>}

                <button type="submit" disabled={saving || disabled} className="h-11 px-5 rounded-full bg-ink text-white text-[15px] font-medium hover:bg-teal disabled:opacity-50 disabled:cursor-not-allowed">
                    {saving ? t("shopform.saving") : submitLabel}
                </button>
            </div>
        </form>
    )
}

// lib/shops/shop-input.ts
// Validation of the shop profile coming from API request bodies. One parser serves the application
// form (creating, `current` is null) and the profile page (updating, `current` is the saved row), so
// both ask for the same things in the same way.
//
// Rules
//   - name 2..120 and city 2..80 are required when creating; when updating they are only
//     checked if sent
//   - governorate must be one of the 24 (lib/shared/governorates.ts) and is stored with its canonical spelling
//   - phone and WhatsApp are Tunisian numbers, stored as +216XXXXXXXX
//   - the map pin is latitude + longitude together, inside Tunisia, and not absurdly far from the
//     chosen governorate. Without a pin, the governorate centre is used (source LOOKUP)
//   - the result says which fields really changed and whether a verified shop must be flagged for admin
//     review (name, address, city, governorate or location; phone, WhatsApp and description are not)
import { distanceKm, isInTunisia } from "@/lib/shared/geo"
import { findGovernorate } from "@/lib/shared/governorates"
import { fail, ok, parseText, type Parsed } from "@/lib/shared/parse"

/** A pin farther than this from the governorate centre is refused (the largest governorates are ~200 km across). */
export const MAX_PIN_DISTANCE_KM = 250

/** Sources a client may claim. IMPORTED is only set by seeds and scripts. */
export const CLIENT_LOCATION_SOURCES = ["LOOKUP", "PIN", "GEOCODED"] as const
export type ClientLocationSource = (typeof CLIENT_LOCATION_SOURCES)[number]

export type ProfileSnapshot = {
    name: string
    description: string | null
    phone: string | null
    whatsapp: string | null
    address: string | null
    city: string
    governorate: string | null
    latitude: number | null
    longitude: number | null
    locationSource: string | null
    offersDelivery?: boolean
    /** Decimal from Prisma or a plain number; compared as a number */
    deliveryFee?: unknown
    deliveryFees?: unknown
    deliveryGovernorates?: string[]
}

/** What to write. Only the keys that were sent (or derived) are present. */
export type ProfileData = {
    name?: string
    description?: string | null
    phone?: string | null
    whatsapp?: string | null
    address?: string | null
    city?: string
    governorate?: string
    latitude?: number
    longitude?: number
    locationSource?: ClientLocationSource
    offersDelivery?: boolean
    /** Flat delivery fee in TND; null = free delivery */
    deliveryFee?: number | null
    /** Fee in TND for each governorate, 0 = free; replaces the flat fee where it says something */
    deliveryFees?: Record<string, number>
    /** Governorate names (canonical spelling) the shop delivers to */
    deliveryGovernorates?: string[]
}

export type ProfileChange =
    | "name"
    | "description"
    | "phone"
    | "whatsapp"
    | "address"
    | "city"
    | "governorate"
    | "location"
    | "delivery"

export type ProfileResult = {
    data: ProfileData
    /** Fields whose value really differs from the saved one (everything, when creating) */
    changed: ProfileChange[]
    /** True when a verified shop's change should be flagged for admin review */
    sensitive: boolean
}

const SENSITIVE: ProfileChange[] = ["name", "address", "city", "governorate", "location"]

/** Tunisian number to +216XXXXXXXX. Empty means "none" (null). */
export function parsePhone(v: unknown, label: string): Parsed<string | null> {
    if (v === undefined || v === null) return ok(null)
    if (typeof v !== "string") return fail(`${label} must be text`)
    const raw = v.trim()
    if (!raw) return ok(null)
    const compact = raw.replace(/[\s.\-()]/g, "")
    const m = /^(?:\+216|00216|216)?([2-9]\d{7})$/.exec(compact)
    if (!m) return fail(`${label} must be a Tunisian number: 8 digits, with or without +216`)
    return ok(`+216${m[1]}`)
}

/** +21612345678 to "+216 12 345 678". Anything else is returned as it is. */
export function formatPhone(v: string | null | undefined): string {
    if (!v) return ""
    const m = /^\+216(\d{2})(\d{3})(\d{3})$/.exec(v)
    return m ? `+216 ${m[1]} ${m[2]} ${m[3]}` : v
}

function parseRequiredText(v: unknown, label: string, min: number, max: number): Parsed<string> {
    const r = parseText(v, label, max)
    if (!r.ok) return fail(r.error)
    if (!r.value) return fail(`${label} is required`)
    if (r.value.length < min) return fail(`${label} is too short (min ${min} characters)`)
    return ok(r.value)
}

const SAME_PLACE = 1e-6

export function parseProfileFields(body: unknown, current: ProfileSnapshot | null): Parsed<ProfileResult> {
    if (typeof body !== "object" || body === null || Array.isArray(body)) return fail("Invalid request")
    const b = body as Record<string, unknown>
    const creating = current === null
    const data: ProfileData = {}

    if (creating || b.name !== undefined) {
        const r = parseRequiredText(b.name, "Shop name", 2, 120)
        if (!r.ok) return r
        data.name = r.value
    }
    if (creating || b.city !== undefined) {
        const r = parseRequiredText(b.city, "City", 2, 80)
        if (!r.ok) return r
        data.city = r.value
    }
    if (b.description !== undefined) {
        const r = parseText(b.description, "Description", 2000)
        if (!r.ok) return r
        data.description = r.value
    }
    if (b.address !== undefined) {
        const r = parseText(b.address, "Address", 200)
        if (!r.ok) return r
        data.address = r.value
    }
    if (b.phone !== undefined) {
        const r = parsePhone(b.phone, "Phone")
        if (!r.ok) return r
        data.phone = r.value
    }
    if (b.whatsapp !== undefined) {
        const r = parsePhone(b.whatsapp, "WhatsApp number")
        if (!r.ok) return r
        data.whatsapp = r.value
    }
    if (creating || b.governorate !== undefined) {
        const g = findGovernorate(b.governorate)
        if (!g) return fail("Choose one of the 24 governorates")
        data.governorate = g.name
    }

    // ---- location -----------------------------------------------------------------------------
    const gov = findGovernorate(data.governorate ?? current?.governorate)
    const governorateChanged = data.governorate !== undefined && data.governorate !== (current?.governorate ?? null)
    const sentPin = b.latitude !== undefined || b.longitude !== undefined

    if (sentPin) {
        const lat = b.latitude
        const lng = b.longitude
        if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)) {
            return fail("Latitude and longitude must both be numbers")
        }
        if (!isInTunisia({ latitude: lat, longitude: lng })) return fail("The location must be inside Tunisia")
        let source: ClientLocationSource = "PIN"
        if (b.locationSource !== undefined) {
            if (!(CLIENT_LOCATION_SOURCES as readonly unknown[]).includes(b.locationSource)) {
                return fail("Invalid location source")
            }
            source = b.locationSource as ClientLocationSource
        }
        data.latitude = lat
        data.longitude = lng
        data.locationSource = source
    } else if (gov && (creating || governorateChanged || current?.latitude == null || current?.longitude == null)) {
        // No pin sent: start from the governorate centre
        data.latitude = gov.latitude
        data.longitude = gov.longitude
        data.locationSource = "LOOKUP"
    }

    // A new pin or a new governorate must agree with each other
    if (gov && (data.latitude !== undefined || data.governorate !== undefined)) {
        const lat = data.latitude ?? current?.latitude
        const lng = data.longitude ?? current?.longitude
        if (lat != null && lng != null) {
            const d = distanceKm({ latitude: gov.latitude, longitude: gov.longitude }, { latitude: lat, longitude: lng })
            if (d > MAX_PIN_DISTANCE_KM) {
                return fail(`The pin is about ${Math.round(d)} km from ${gov.name}. Choose the right governorate or move the pin.`)
            }
        }
    }

    // ---- delivery -----------------------------------------------------------------------------
    // offersDelivery, a flat fee in TND (null = free) and the governorates the shop delivers to.
    // A shop that offers delivery must name at least one governorate; the fee may be empty (free).
    if (b.offersDelivery !== undefined) {
        if (typeof b.offersDelivery !== "boolean") return fail("offersDelivery must be true or false")
        data.offersDelivery = b.offersDelivery
    }
    if (b.deliveryFee !== undefined) {
        if (b.deliveryFee === null || b.deliveryFee === "") {
            data.deliveryFee = null
        } else if (typeof b.deliveryFee === "number" && Number.isFinite(b.deliveryFee) && b.deliveryFee >= 0 && b.deliveryFee <= 999999) {
            data.deliveryFee = Math.round(b.deliveryFee * 1000) / 1000
        } else {
            return fail("Delivery fee must be a number of TND, 0 or more (leave empty for free delivery)")
        }
    }
    if (b.deliveryGovernorates !== undefined) {
        if (!Array.isArray(b.deliveryGovernorates)) return fail("deliveryGovernorates must be a list")
        const names: string[] = []
        for (const raw of b.deliveryGovernorates) {
            const g = findGovernorate(raw)
            if (!g) return fail("Delivery governorates must be one of the 24 governorates")
            if (!names.includes(g.name)) names.push(g.name)
        }
        data.deliveryGovernorates = names
    }

    if (b.deliveryFees !== undefined) {
        if (b.deliveryFees === null || typeof b.deliveryFees !== "object" || Array.isArray(b.deliveryFees)) return fail("deliveryFees must be an object")
        const zones = data.deliveryGovernorates ?? current?.deliveryGovernorates ?? []
        const fees: Record<string, number> = {}
        for (const [raw, fee] of Object.entries(b.deliveryFees)) {
            const g = findGovernorate(raw)
            if (!g) return fail("Delivery governorates must be one of the 24 governorates")
            if (typeof fee !== "number" || !Number.isFinite(fee) || fee < 0 || fee > 999999) {
                return fail(`Delivery fee for ${g.name} must be a number of TND, 0 or more`)
            }
            if (zones.includes(g.name)) fees[g.name] = Math.round(fee * 1000) / 1000
        }
        data.deliveryFees = fees
    }

    const delivers = data.offersDelivery ?? current?.offersDelivery ?? false
    if (delivers) {
        const zones = data.deliveryGovernorates ?? current?.deliveryGovernorates ?? []
        if (zones.length === 0) return fail("Pick at least one governorate you deliver to")
    }

    // ---- what really changed ------------------------------------------------------------------
    const changed: ProfileChange[] = []
    const text = ["name", "description", "phone", "whatsapp", "address", "city", "governorate"] as const
    for (const key of text) {
        if (data[key] !== undefined && data[key] !== (current?.[key] ?? null)) changed.push(key)
    }
    if (data.latitude !== undefined && data.longitude !== undefined) {
        const moved =
            current?.latitude == null ||
            current?.longitude == null ||
            Math.abs(data.latitude - current.latitude) > SAME_PLACE ||
            Math.abs(data.longitude - current.longitude) > SAME_PLACE
        if (moved) changed.push("location")
    }

    const feeList = (fees: unknown) => Object.entries(fees ?? {}).sort(([a], [b]) => a.localeCompare(b))
    const deliveryBefore = JSON.stringify([
        current?.offersDelivery ?? false,
        current?.deliveryFee == null ? null : Number(current.deliveryFee),
        [...(current?.deliveryGovernorates ?? [])].sort(),
        feeList(current?.deliveryFees),
    ])
    const deliveryAfter = JSON.stringify([
        data.offersDelivery ?? current?.offersDelivery ?? false,
        data.deliveryFee !== undefined ? data.deliveryFee : current?.deliveryFee == null ? null : Number(current.deliveryFee),
        [...(data.deliveryGovernorates ?? current?.deliveryGovernorates ?? [])].sort(),
        feeList(data.deliveryFees ?? current?.deliveryFees),
    ])
    if (deliveryBefore !== deliveryAfter) changed.push("delivery")

    return ok({ data, changed, sensitive: changed.some((c) => SENSITIVE.includes(c)) })
}

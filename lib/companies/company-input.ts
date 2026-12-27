// lib/companies/company-input.ts
// Checks what a company owner sends for the company page (name, legal and billing details).
// Pure (unit tested). Only the fields present in the request are looked at, so a form can send just
// what changed. Legal details (legal name, tax number, registry number) are separate from the rest
// because changing them needs a stronger permission (company.profile.edit_legal).
import { fail, ok, parseText, type Parsed } from "@/lib/shared/parse"
import { parseEmail } from "@/lib/auth/email-input"
import { parsePhone } from "@/lib/shops/shop-input"

export type CompanySnapshot = {
    name: string
    legalName: string | null
    taxId: string | null
    registryNumber: string | null
    billingEmail: string | null
    billingPhone: string | null
    billingAddress: string | null
}

export type CompanyField = keyof CompanySnapshot

export type CompanyResult = {
    /** only the fields that were sent, normalised */
    data: Partial<CompanySnapshot>
    /** the fields whose value really changes */
    changed: CompanyField[]
    /** true when a legal field changes (needs company.profile.edit_legal) */
    legal: boolean
}

export const LEGAL_FIELDS: readonly CompanyField[] = ["legalName", "taxId", "registryNumber"]

/** Uppercase, single spaces. Letters, digits and / . - space only (a Tunisian matricule fiscal looks like 1234567/A/M/000). */
function parseReference(v: unknown, label: string): Parsed<string | null> {
    const t = parseText(v, label, 40)
    if (!t.ok) return t
    if (!t.value) return ok(null)
    const value = t.value.toUpperCase().replace(/\s+/g, " ")
    if (!/^[A-Z0-9/.\- ]+$/.test(value)) return fail(`${label} can only contain letters, digits and / . -`)
    return ok(value)
}

export function parseCompanyFields(body: unknown, current: CompanySnapshot): Parsed<CompanyResult> {
    if (typeof body !== "object" || body === null || Array.isArray(body)) return fail("Invalid request")
    const b = body as Record<string, unknown>
    const data: Partial<CompanySnapshot> = {}

    if (b.name !== undefined) {
        const r = parseText(b.name, "Company name", 100)
        if (!r.ok) return r
        if (!r.value) return fail("Company name is required")
        if (r.value.length < 2) return fail("Company name is too short (min 2 characters)")
        data.name = r.value
    }
    if (b.legalName !== undefined) {
        const r = parseText(b.legalName, "Legal name", 150)
        if (!r.ok) return r
        data.legalName = r.value
    }
    if (b.taxId !== undefined) {
        const r = parseReference(b.taxId, "Tax number")
        if (!r.ok) return r
        data.taxId = r.value
    }
    if (b.registryNumber !== undefined) {
        const r = parseReference(b.registryNumber, "Registry number")
        if (!r.ok) return r
        data.registryNumber = r.value
    }
    if (b.billingEmail !== undefined) {
        const raw = typeof b.billingEmail === "string" ? b.billingEmail.trim() : b.billingEmail
        if (raw === "" || raw === null) data.billingEmail = null
        else {
            const r = parseEmail(raw)
            if (!r.ok) return fail("Billing email: " + r.error.charAt(0).toLowerCase() + r.error.slice(1))
            data.billingEmail = r.value
        }
    }
    if (b.billingPhone !== undefined) {
        const r = parsePhone(b.billingPhone, "Billing phone")
        if (!r.ok) return r
        data.billingPhone = r.value
    }
    if (b.billingAddress !== undefined) {
        const r = parseText(b.billingAddress, "Billing address", 300)
        if (!r.ok) return r
        data.billingAddress = r.value
    }

    const changed = (Object.keys(data) as CompanyField[]).filter((k) => data[k] !== current[k])
    return ok({ data, changed, legal: changed.some((k) => LEGAL_FIELDS.includes(k)) })
}

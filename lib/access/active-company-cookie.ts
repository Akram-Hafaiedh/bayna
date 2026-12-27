// lib/access/active-company-cookie.ts
// Reads the "active company" hint. Server only. Never trusted: pickActiveCompany() checks it
// against the companies the person really belongs to.
import { cookies } from "next/headers"
import { ACTIVE_COMPANY_COOKIE } from "./active-company"

export async function readActiveCompanyHint(): Promise<string | null> {
    try {
        return (await cookies()).get(ACTIVE_COMPANY_COOKIE)?.value ?? null
    } catch {
        return null // not in a request (scripts, tests)
    }
}

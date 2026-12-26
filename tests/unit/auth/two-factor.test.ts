// tests/unit/auth/two-factor.test.ts
// Run: npm run test:unit
import { describe, expect, test } from "vitest"
import {
    RECOVERY_CODE_COUNT, codeForStep, fromBase32, matchCode, newRecoveryCodes, newSecret, openSecret, recoveryHash, sealSecret, setupAddress, stepAt, toBase32,
} from "@/lib/auth/two-factor"

// The secret of the test vectors in RFC 6238 (appendix B)
const RFC = toBase32(Buffer.from("12345678901234567890"))

describe("codes", () => {
    test("match the published test vectors", () => {
        for (const [seconds, code] of [[59, "287082"], [1111111109, "081804"], [1111111111, "050471"], [1234567890, "005924"], [2000000000, "279037"], [20000000000, "353130"]] as const) {
            expect(codeForStep(RFC, stepAt(new Date(seconds * 1000)))).toBe(code)
        }
    })

    test("work one step early or late, not two", () => {
        const now = new Date("2026-12-26T12:00:00Z")
        const step = stepAt(now)
        for (const off of [-1, 0, 1]) expect(matchCode(RFC, codeForStep(RFC, step + off), 0, now)).toBe(step + off)
        for (const off of [-2, 2]) expect(matchCode(RFC, codeForStep(RFC, step + off), 0, now)).toBeNull()
    })

    test("work once, may hold spaces, and anything else is refused", () => {
        const now = new Date("2026-12-26T12:00:00Z")
        const step = stepAt(now)
        const code = codeForStep(RFC, step)
        expect(matchCode(RFC, code, step, now)).toBeNull()
        expect(matchCode(RFC, `${code.slice(0, 3)} ${code.slice(3)}`, step - 1, now)).toBe(step)
        for (const bad of ["", "12345", "1234567", "abcdef", "١٢٣٤٥٦"]) expect(matchCode(RFC, bad, 0, now)).toBeNull()
    })
})

test("base32 goes both ways", () => {
    expect(toBase32(Buffer.from("foobar"))).toBe("MZXW6YTBOI")
    const secret = newSecret()
    expect(secret).toMatch(/^[A-Z2-7]{32}$/)
    expect(toBase32(fromBase32(secret))).toBe(secret)
    expect(() => fromBase32("1!")).toThrow()
})

test("the QR address names the account", () => {
    expect(setupAddress("ABC", "a+b@c.tn")).toBe("otpauth://totp/Bayna%3Aa%2Bb%40c.tn?secret=ABC&issuer=Bayna&algorithm=SHA1&digits=6&period=30")
})

test("recovery codes are distinct and read with or without dashes, in any case", () => {
    const codes = newRecoveryCodes()
    expect(new Set(codes).size).toBe(RECOVERY_CODE_COUNT)
    for (const c of codes) expect(c).toMatch(/^[2-9A-HJKMNP-TV-Z]{4}(-[2-9A-HJKMNP-TV-Z]{4}){2}$/)
    expect(recoveryHash(codes[0].toLowerCase().replace(/-/g, " "))).toBe(recoveryHash(codes[0]))
    expect(recoveryHash(codes[0])).not.toBe(recoveryHash(codes[1]))
    expect(recoveryHash("123456")).toBeNull()
})

test("the stored secret opens only with the same key, and not when altered", () => {
    const sealed = sealSecret("MYSECRET", "key-1")
    expect(sealed).not.toContain("MYSECRET")
    expect(openSecret(sealed, "key-1")).toBe("MYSECRET")
    expect(openSecret(sealed, "key-2")).toBeNull()
    expect(openSecret(sealed.slice(0, -2) + "AA", "key-1")).toBeNull()
    expect(openSecret("nonsense", "key-1")).toBeNull()
})

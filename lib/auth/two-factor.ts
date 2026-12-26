// lib/auth/two-factor.ts
// Two-step verification with an authenticator app (TOTP, RFC 6238: SHA-1, 6 digits, a new code every 30 seconds, which
// is what every app supports). No database here (unit tested); lib/auth/two-factor-actions.ts keeps the state.
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, randomInt, timingSafeEqual } from "node:crypto"

const STEP_SECONDS = 30
const DIGITS = 6
/** Codes from one step before or after still work, for a phone whose clock is a little off. */
const WINDOW = 1

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"

export function toBase32(bytes: Uint8Array): string {
    let bits = 0
    let value = 0
    let out = ""
    for (const byte of bytes) {
        value = (value << 8) | byte
        bits += 8
        while (bits >= 5) {
            out += BASE32[(value >>> (bits - 5)) & 31]
            bits -= 5
        }
        value &= (1 << bits) - 1
    }
    return bits > 0 ? out + BASE32[(value << (5 - bits)) & 31] : out
}

export function fromBase32(text: string): Buffer {
    let bits = 0
    let value = 0
    const out: number[] = []
    for (const char of text.toUpperCase().replace(/[\s=]/g, "")) {
        const index = BASE32.indexOf(char)
        if (index < 0) throw new Error("Not a base32 text")
        value = (value << 5) | index
        bits += 5
        if (bits >= 8) {
            out.push((value >>> (bits - 8)) & 255)
            bits -= 8
        }
        value &= (1 << bits) - 1
    }
    return Buffer.from(out)
}

/** A new secret, as the text the person can type into their app (160 bits). */
export const newSecret = () => toBase32(randomBytes(20))

export const stepAt = (now: Date) => Math.floor(now.getTime() / 1000 / STEP_SECONDS)

export function codeForStep(secret: string, step: number): string {
    const counter = Buffer.alloc(8)
    counter.writeBigUInt64BE(BigInt(step))
    const mac = createHmac("sha1", fromBase32(secret)).update(counter).digest()
    const offset = mac[mac.length - 1] & 15
    return String((mac.readUInt32BE(offset) & 0x7fffffff) % 10 ** DIGITS).padStart(DIGITS, "0")
}

/** The step this code belongs to, or null when it is wrong. A step up to `lastUsedStep` is refused: a code works once. */
export function matchCode(secret: string, code: string, lastUsedStep = 0, now: Date = new Date()): number | null {
    const typed = code.replace(/\s/g, "")
    if (!/^\d{6}$/.test(typed)) return null
    const current = stepAt(now)
    let found: number | null = null
    for (let step = current - WINDOW; step <= current + WINDOW; step++) {
        if (timingSafeEqual(Buffer.from(codeForStep(secret, step)), Buffer.from(typed)) && step > lastUsedStep) found = step
    }
    return found
}

/** What the QR code holds: every authenticator app reads this address. */
export function setupAddress(secret: string, account: string): string {
    return `otpauth://totp/${encodeURIComponent(`Bayna:${account}`)}?secret=${secret}&issuer=Bayna&algorithm=SHA1&digits=${DIGITS}&period=${STEP_SECONDS}`
}

// --- recovery codes: for a lost phone, each works once -----------------------------------------------------------

export const RECOVERY_CODE_COUNT = 10
// No 0/O, 1/I/L or U: they are copied by hand
const RECOVERY_ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ"

export function newRecoveryCodes(): string[] {
    return Array.from({ length: RECOVERY_CODE_COUNT }, () => {
        const c = Array.from({ length: 12 }, () => RECOVERY_ALPHABET[randomInt(RECOVERY_ALPHABET.length)]).join("")
        return `${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8)}`
    })
}

/** Typed with or without dashes, in any case. Null when it cannot be a recovery code. */
export function recoveryHash(code: string): string | null {
    const plain = code.toUpperCase().replace(/[\s-]/g, "")
    if (plain.length !== 12) return null
    // 12 random characters are far too many to guess, so a plain hash is enough
    return createHash("sha256").update(`bayna-recovery:${plain}`).digest("hex")
}

// --- the secret at rest: AES-256-GCM with a key made from AUTH_SECRET ----------------------------------------------

function keyFrom(authSecret: string | undefined): Buffer {
    if (!authSecret) throw new Error("AUTH_SECRET is not set")
    return Buffer.from(hkdfSync("sha256", authSecret, "", "bayna two-factor secret", 32))
}

export function sealSecret(secret: string, authSecret = process.env.AUTH_SECRET): string {
    const iv = randomBytes(12)
    const cipher = createCipheriv("aes-256-gcm", keyFrom(authSecret), iv)
    const body = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()])
    return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), body.toString("base64url")].join(".")
}

/** Null when it cannot be read, for example after AUTH_SECRET was changed. Recovery codes still work then. */
export function openSecret(sealed: string, authSecret = process.env.AUTH_SECRET): string | null {
    try {
        const [version, iv, tag, body] = sealed.split(".")
        if (version !== "v1") return null
        const decipher = createDecipheriv("aes-256-gcm", keyFrom(authSecret), Buffer.from(iv, "base64url"), { authTagLength: 16 })
        decipher.setAuthTag(Buffer.from(tag, "base64url"))
        return Buffer.concat([decipher.update(Buffer.from(body, "base64url")), decipher.final()]).toString("utf8")
    } catch {
        return null
    }
}

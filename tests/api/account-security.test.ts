// tests/api/account-security.test.ts
// Two-step verification from setup to sign-in, the profile photo, signing one device out, and the notification settings.
// Run: npm run test:api
import { afterAll, afterEach, expect, test } from "vitest"
import bcrypt from "bcryptjs"
import { DELETE as turnOff, GET as state, POST as start } from "@/app/api/profile/two-factor/route"
import { POST as confirm } from "@/app/api/profile/two-factor/confirm/route"
import { POST as renew } from "@/app/api/profile/two-factor/recovery-codes/route"
import { DELETE as removePhoto, POST as uploadPhoto } from "@/app/api/profile/photo/route"
import { GET as getPhoto } from "@/app/api/photos/[publicPhotoId]/route"
import { DELETE as signOutDevice } from "@/app/api/profile/sessions/[sessionId]/route"
import { GET as list } from "@/app/api/notifications/route"
import { SignInRefused, authorizeCredentials } from "@/lib/auth/sign-in"
import { TWO_FACTOR_REQUIRED, TWO_FACTOR_WRONG } from "@/lib/auth/two-factor-codes"
import { codeForStep, stepAt } from "@/lib/auth/two-factor"
import { notifications, notify } from "@/lib/notifications"
import { call, cleanUp, freshEmail, freshIp, prisma, signInAs, signOut } from "./helpers"

const PASSWORD = "right-password-1"
const made: string[] = []

afterEach(() => signOut())
afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: made } } })
    await cleanUp()
})

async function person(preferences?: object) {
    const u = await prisma.user.create({
        data: { email: freshEmail("security"), name: "Se Curity", role: "CLIENT", password: await bcrypt.hash(PASSWORD, 4), preferences },
        select: { id: true, email: true },
    })
    made.push(u.id)
    await signInAs(u.email)
    return u
}

const signInWith = async (email: string, secondFactor?: string) => {
    try {
        const request = new Request("http://localhost/api/auth/callback/credentials", { method: "POST", headers: { "x-forwarded-for": freshIp() } })
        return (await authorizeCredentials({ email, password: PASSWORD, secondFactor }, request))?.id ?? null
    } catch (e) {
        return e instanceof SignInRefused ? e.code : "other error"
    }
}
/** The app's code `ahead` steps from now: each code works once, so a test uses them in order. */
const appCode = (secret: string, ahead = 0) => codeForStep(secret, stepAt(new Date()) + ahead)

test("two-step verification: set up, sign in, recovery codes, turn off", async () => {
    const u = await person()
    expect((await call(start, { body: { password: "wrong" } })).status).toBe(400)
    const begun = await call(start, { body: { password: PASSWORD } })
    expect(begun.status).toBe(200)
    const secret = begun.json?.secret as string

    // Started is not on: the password alone still works, and the secret is not kept in the clear
    expect(await signInWith(u.email)).toBe(u.id)
    expect((await prisma.userTwoFactor.findUniqueOrThrow({ where: { userId: u.id } })).secret).not.toContain(secret)

    expect((await call(confirm, { body: { code: "000000" === appCode(secret) ? "111111" : "000000" } })).status).toBe(400)
    const first = appCode(secret, -1)
    const done = await call(confirm, { body: { code: first } })
    expect(done.status).toBe(200)
    const codes = done.json?.recoveryCodes as string[]
    expect(codes).toHaveLength(10)
    expect((await call(state, { method: "GET" })).json).toMatchObject({ enabled: true, recoveryLeft: 10 })

    expect(await signInWith(u.email)).toBe(TWO_FACTOR_REQUIRED)
    expect(await signInWith(u.email, first)).toBe(TWO_FACTOR_WRONG) // used at setup
    const now = appCode(secret)
    expect(await signInWith(u.email, now)).toBe(u.id)
    expect(await signInWith(u.email, now)).toBe(TWO_FACTOR_WRONG) // works once
    // The same recovery code twice at the same moment: one gets in
    const twice = await Promise.all([signInWith(u.email, codes[0]), signInWith(u.email, codes[0])])
    expect(twice.filter((r) => r === u.id)).toHaveLength(1)

    // New codes replace the old ones
    expect((await call(renew, { body: { password: PASSWORD, code: "nope" } })).status).toBe(400)
    const renewed = await call(renew, { body: { password: PASSWORD, code: codes[1] } })
    expect(renewed.status).toBe(200)
    expect(await signInWith(u.email, codes[2])).toBe(TWO_FACTOR_WRONG)

    expect((await call(turnOff, { method: "DELETE", body: { password: PASSWORD } })).status).toBe(400)
    const off = await call(turnOff, { method: "DELETE", body: { password: PASSWORD, code: (renewed.json?.recoveryCodes as string[])[0] } })
    expect(off.status).toBe(200)
    expect(await signInWith(u.email)).toBe(u.id)

    const told = await prisma.notification.findMany({ where: { userId: u.id }, select: { type: true } })
    expect(told.map((n) => n.type).sort()).toEqual(["account.recovery.used", "account.two_factor.off", "account.two_factor.on"])
    // Nothing secret in the activity log
    const log = JSON.stringify(await prisma.activityLog.findMany({ where: { actorId: u.id } }))
    expect(log).not.toContain(secret)
})

test("wrong codes run out", async () => {
    const u = await person()
    const secret = (await call(start, { body: { password: PASSWORD } })).json?.secret as string
    expect((await call(confirm, { body: { code: appCode(secret, -1) } })).status).toBe(200)
    for (let i = 0; i < 8; i++) expect(await signInWith(u.email, "not-a-code")).toBe(TWO_FACTOR_WRONG)
    expect(await signInWith(u.email, appCode(secret))).toBe("too_many_attempts")
})

test("a photo: only a JPEG, only for signed-in people, a new address each time, gone when removed", async () => {
    const u = await person()
    const jpeg = new Uint8Array(400)
    jpeg.set([0xff, 0xd8, 0xff])
    jpeg.set([0xff, 0xd9], 398)
    const send = async (body: BodyInit) => uploadPhoto(new Request("http://localhost/api/profile/photo", { method: "POST", body }))
    expect((await send("<html>")).status).toBe(400)

    const one = ((await (await send(jpeg)).json()) as { image: string }).image
    const two = ((await (await send(jpeg)).json()) as { image: string }).image
    expect(two).not.toBe(one)
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).image).toBe(two)

    const open = (path: string) => getPhoto(new Request(`http://localhost${path}`), { params: Promise.resolve({ publicPhotoId: path.split("/").pop()! }) })
    const res = await open(two)
    expect(res.headers.get("content-type")).toBe("image/jpeg")
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(jpeg)
    expect((await open(one)).status).toBe(404)
    signOut()
    expect((await open(two)).status).toBe(401)

    await signInAs(u.email)
    expect((await call(removePhoto, { method: "DELETE" })).status).toBe(200)
    expect((await open(two)).status).toBe(404)
})

test("one device can be signed out, but not someone else's", async () => {
    const other = await person()
    const theirs = await prisma.loginSession.create({ data: { userId: other.id } })
    const u = await person()
    const mine = await prisma.loginSession.create({ data: { userId: u.id } })
    const out = (sessionId: string) => signOutDevice(new Request("http://localhost/", { method: "DELETE" }), { params: Promise.resolve({ sessionId }) })
    expect((await out(theirs.id)).status).toBe(404)
    expect((await out(mine.id)).status).toBe(200)
    expect((await prisma.loginSession.findUniqueOrThrow({ where: { id: theirs.id } })).revokedAt).toBeNull()
    expect((await prisma.loginSession.findUniqueOrThrow({ where: { id: mine.id } })).revokedAt).not.toBeNull()
})

test("a kind that was switched off is not sent, security always is, and the text follows the reader's language", async () => {
    const quiet = await person({ mutedNotifications: ["my-orders"] })
    const u = await person()
    await prisma.$transaction(async (tx) => {
        expect(await notify(tx, [quiet.id, u.id], notifications.orderAccepted({ order: "x", number: 7, shop: "Sfax BTP" }))).toBe(1)
        expect(await notify(tx, [quiet.id], notifications.passwordChanged())).toBe(1)
    })
    const read = async (cookie: string) => (await (await list(new Request("http://localhost/api/notifications", { headers: { cookie } }))).json()) as { lang: string; items: { title: string }[] }
    expect((await read("bayna_locale=fr")).items[0].title).toBe("Sfax BTP a accepté la commande 7")
    expect((await read("")).items[0].title).toBe("Sfax BTP accepted order 7")
})

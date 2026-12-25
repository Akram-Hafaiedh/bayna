import { Suspense } from "react"
import type { Metadata } from "next"
import { connection } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { normalizeEmail } from "@/lib/auth/email-input"
import { hashInviteToken, inviteState, isPlausibleToken } from "@/lib/access/invite-token"
import InviteAccept from "@/components/InviteAccept"
import { AuthTitle, accountInputClass } from "@/components/auth/ui"
import { getAuthLocale } from "@/lib/i18n/server-locale"
import { authT } from "@/lib/i18n/auth"

export const metadata: Metadata = { title: "Invitation" }

export default function InvitePage({ params }: { params: Promise<{ token: string }> }) {
    return (
        <Suspense fallback={<div className="h-64 animate-pulse rounded-3xl bg-[#FBFAF6]" />}>
            <InviteContent params={params} />
        </Suspense>
    )
}

function initials(name: string) {
    return name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]!.toUpperCase())
        .join("")
}

type T = (key: string, vars?: Record<string, string>) => string

function StateCard({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <div>
            <AuthTitle title={title} subtitle="" />
            <div className="rounded-[18px] border border-[#DAD4C6] bg-[#FBFAF6] px-[18px] py-4 text-sm leading-[1.55] text-[#5B6D6B]">
                {children}
            </div>
        </div>
    )
}

async function InviteContent({ params }: { params: Promise<{ token: string }> }) {
    await connection()
    const [{ token }, lang] = await Promise.all([params, getAuthLocale()])
    const t: T = (key, vars) => authT(lang, key, vars)

    const invite = isPlausibleToken(token)
        ? await prisma.accessInvite.findUnique({
            where: { tokenHash: hashInviteToken(token) },
            select: {
                scope: true, email: true, status: true, expiresAt: true, invitedById: true,
                role: { select: { name: true, description: true } },
                shop: { select: { name: true, city: true, governorate: true, status: true, deletedAt: true } },
                business: { select: { name: true, deletedAt: true, shops: { where: { deletedAt: null }, select: { name: true } } } },
            },
        })
        : null

    if (!invite) {
        return (
            <StateCard title={t("invite.stateInvalidTitle")}>
                {t("invite.stateInvalidBody")}
            </StateCard>
        )
    }

    const state = inviteState(invite)
    const isStaff = invite.scope === "PLATFORM"
    const target = invite.scope === "SHOP" ? invite.shop : invite.business
    const name = isStaff ? "the Bayna team" : invite.scope === "SHOP" ? invite.shop?.name : invite.business?.name
    if (!isStaff && (!target || target.deletedAt || !name)) {
        return (
            <StateCard title={t("invite.stateGoneTitle")}>
                {t("invite.stateGoneBody", { kind: t(invite.scope === "SHOP" ? "invite.kindShop" : "invite.kindBusiness") })}
            </StateCard>
        )
    }
    if (state !== "pending") {
        const whyKey =
            state === "expired" ? "invite.whyExpired" : state === "revoked" ? "invite.whyRevoked" : "invite.whyUsed"
        return (
            <StateCard title={t("invite.stateUsedTitle", { why: t(whyKey) })}>
                {t("invite.stateUsedBody")}
            </StateCard>
        )
    }

    const inviter = invite.invitedById
        ? await prisma.user.findUnique({ where: { id: invite.invitedById }, select: { name: true, email: true } })
        : null
    const session = await auth()
    const signedInEmail = session?.user?.email ? normalizeEmail(session.user.email) : null

    const shopNames =
        invite.scope === "SHOP" && invite.shop
            ? [invite.shop.name]
            : invite.scope === "BUSINESS" && invite.business
              ? invite.business.shops.map((s) => s.name)
              : []
    const place =
        invite.scope === "SHOP" && invite.shop?.city
            ? [invite.shop.city, invite.shop.governorate].filter(Boolean).join(" · ")
            : null
    const verified = invite.scope === "SHOP" && invite.shop?.status === "ACTIVE"

    return (
        <div>
            <AuthTitle
                title={t("invite.title")}
                subtitle={
                    <>
                        <b className="text-[#0A2A30]">{inviter ? inviter.name || inviter.email || "Someone" : "Someone"}</b>{" "}
                        {t("invite.subtitleTail", { what: t(isStaff ? "invite.whatTeam" : "invite.whatBusiness") })}
                    </>
                }
            />

            <div className="mb-6 rounded-[26px] border-[1.5px] border-[#DAD4C6] bg-[#FBFAF6] p-6">
                <div className="mb-[18px] flex items-center gap-4">
                    <span className="font-account-title flex h-[60px] w-[60px] flex-none items-center justify-center rounded-[18px] bg-[#0E4F57] text-[22px] text-white">
                        {initials(name ?? "Bayna")}
                    </span>
                    <div>
                        <div className="font-account-title text-[22px] tracking-[-0.01em]">{name}</div>
                        <div className="mt-0.5 text-sm text-[#5B6D6B]">
                            {isStaff ? "Bayna · Platform" : invite.scope === "SHOP" ? t("invite.cardShop") : t("invite.cardBusiness")}
                            {place ? ` · ${place}` : ""}
                            {verified ? (
                                <>
                                    {" · "}
                                    <span className="ms-1 inline-flex h-[22px] items-center rounded-full bg-[#E1F4E8] px-2.5 text-[12.5px] font-bold text-[#0E5C34]">
                                        {t("invite.verified")}
                                    </span>
                                </>
                            ) : null}
                        </div>
                    </div>
                </div>
                <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-[22px] gap-y-2.5 text-[15px]">
                    <dt className="text-[#5B6D6B]">{t("invite.roleLabel")}</dt>
                    <dd className="m-0 font-bold">{invite.role.name}</dd>
                    {shopNames.length > 0 && (
                        <>
                            <dt className="text-[#5B6D6B]">{invite.scope === "BUSINESS" ? t("invite.shopsLabel") : t("invite.shopLabel")}</dt>
                            <dd className="m-0 font-bold">{shopNames.join(", ")}</dd>
                        </>
                    )}
                    {invite.role.description && (
                        <>
                            <dt className="text-[#5B6D6B]">{t("invite.canLabel")}</dt>
                            <dd className="m-0">{invite.role.description}</dd>
                        </>
                    )}
                </dl>
            </div>

            <div className="mb-[18px]">
                <label htmlFor="invite-email" className="mb-[7px] block text-sm font-bold">
                    {t("invite.emailLabel")}
                </label>
                <input id="invite-email" type="email" readOnly value={invite.email} className={`${accountInputClass} bg-[#FBFAF6]`} />
                <p className="mt-[7px] text-[13px] leading-[1.5] text-[#5B6D6B]">{t("invite.emailHint")}</p>
            </div>

            <InviteAccept token={token} inviteEmail={invite.email} signedInEmail={signedInEmail} />

            <p className="mt-[22px] text-center text-[15px] text-[#5B6D6B]">
                {t("invite.alreadyHave")}{" "}
                <a href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`} className="font-extrabold text-[#0E4F57] hover:underline">
                    {t("invite.signInToAccept")}
                </a>
            </p>
        </div>
    )
}

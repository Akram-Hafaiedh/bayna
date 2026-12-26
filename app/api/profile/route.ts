// app/api/profile/route.ts
import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { withAudit } from "@/lib/audit/run"
import type { Prisma } from "@/app/generated/prisma/client"
import { actorFromSession, requestMeta } from "@/lib/audit/actor"

export async function GET() {
    try {
        const session = await auth()
        if (!session?.user?.id) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
        }

        const user = await prisma.user.findUnique({
            where: { id: session.user.id },
            select: {
                id: true,
                email: true,
                name: true,
                phone: true,
                role: true,
                createdAt: true,
                image: true,
                emailVerified: true,
                lastLoginAt: true,
                passwordChangedAt: true,
                twoFactor: { select: { enabledAt: true } },
                locale: true,
                timezone: true,
                preferences: true,
            },
        })

        if (!user) return NextResponse.json({ user })
        const { twoFactor, ...shown } = user
        return NextResponse.json({ user: { ...shown, twoFactorOn: !!twoFactor?.enabledAt } })
    } catch (error) {
        console.error("Get profile error:", error)
        return NextResponse.json(
            { error: "Something went wrong" },
            { status: 500 }
        )
    }
}

export async function PATCH(req: Request) {
    try {
        const session = await auth()
        if (!session?.user?.id) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
        }

        const body = await req.json()
        const { name, phone, locale, timezone, preferences } = body ?? {}

        // Preferences are a JSON bag; merge so one settings page cannot wipe another's keys.
        let preferencesData: Record<string, unknown> | undefined
        if (preferences && typeof preferences === "object" && !Array.isArray(preferences)) {
            const current = await prisma.user.findUnique({
                where: { id: session.user.id },
                select: { preferences: true },
            })
            const existing =
                current?.preferences && typeof current.preferences === "object" && !Array.isArray(current.preferences)
                    ? (current.preferences as Record<string, unknown>)
                    : {}
            preferencesData = { ...existing, ...(preferences as Record<string, unknown>) }
        }

        const userId = session.user.id
        const user = await withAudit(actorFromSession(session, requestMeta(req)), (tx) =>
            tx.user.update({
                where: { id: userId },
                data: {
                    name: name ?? undefined,
                    phone: phone ?? undefined,
                    locale: locale ?? undefined,
                    timezone: timezone ?? undefined,
                    preferences: preferencesData as Prisma.InputJsonValue,
                },
                select: {
                    id: true,
                    email: true,
                    name: true,
                    phone: true,
                    role: true,
                    locale: true,
                    timezone: true,
                    preferences: true,
                },
            })
        )

        return NextResponse.json({ user })
    } catch (error) {
        console.error("Update profile error:", error)
        return NextResponse.json(
            { error: "Something went wrong" },
            { status: 500 }
        )
    }
}

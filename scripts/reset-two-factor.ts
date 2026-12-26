// scripts/reset-two-factor.ts
// Turns two-step verification off for someone who lost both their phone and their recovery codes. Make sure it really is
// them first: from then on the password alone lets them in. Run: npm run db:reset-two-factor -- name@example.com
import "dotenv/config"
import { PrismaClient } from "../app/generated/prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) })

async function main() {
    const email = process.argv[2]?.trim().toLowerCase()
    if (!email) throw new Error("Give the email address: npm run db:reset-two-factor -- name@example.com")
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true } })
    if (!user) throw new Error("No account with this email")
    await prisma.$transaction(async (tx) => {
        const { count } = await tx.userTwoFactor.deleteMany({ where: { userId: user.id } })
        if (count === 0) throw new Error("Two-step verification was not set up on this account")
        await tx.activityLog.create({
            data: { entityType: "User", entityId: user.id, action: "TWO_FACTOR_OFF", note: "Two-step verification reset by the platform team", actorName: "Reset script", source: "JOB" },
        })
    })
    console.log("Two-step verification is off for this account")
}

main()
    .catch((e) => {
        console.error(e instanceof Error ? e.message : e)
        process.exitCode = 1
    })
    .finally(() => prisma.$disconnect())

// scripts/set-addon-price.ts
// Sets an add-on's prices per plan and period until the admin area has an add-ons page.
// Prices merge into AddOn.prices — pass only the period you want to change.
//
//   npm run db:set-addon-price -- EXTRA_SEAT --monthly PRO:10,BUSINESS:8 --yearly PRO:100,BUSINESS:80
//   npm run db:set-addon-price -- EXTRA_SEAT --monthly PRO:12        change one plan, keep the rest
//   npm run db:set-addon-price -- EXTRA_SEAT --monthly none          remove the monthly prices
import "dotenv/config"
import { PrismaClient } from "../app/generated/prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"
import { Pool } from "pg"
import { parseAddonPrices, type AddOnPrices } from "@/lib/billing/addons"
import { serializeActor, systemActor } from "../lib/audit/actor"

const pool = new Pool({ connectionString: process.env.DATABASE_URL })
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) })

function parsePeriod(flag: string, raw: string | undefined): Record<string, number> | null | undefined {
    if (raw === undefined) return undefined
    if (raw.toLowerCase() === "none") return null
    const out: Record<string, number> = {}
    for (const pair of raw.split(",")) {
        const [plan, price] = pair.split(":")
        const n = Number(price)
        if (!plan || !Number.isFinite(n) || n <= 0) throw new Error(`${flag}: "${pair}" must look like PRO:10`)
        out[plan.trim().toUpperCase()] = n
    }
    return out
}

async function main() {
    const argv = process.argv.slice(2)
    const key = argv[0]
    if (!key) throw new Error("Usage: npm run db:set-addon-price -- <add-on key> --monthly PRO:10,BUSINESS:8 [--yearly ...]")

    const flags = new Map<string, string>()
    for (let i = 1; i < argv.length; i++) {
        if (argv[i].startsWith("--")) {
            const v = argv[i + 1]
            if (v === undefined || v.startsWith("--")) throw new Error(`${argv[i]} needs a value`)
            flags.set(argv[i], v)
            i++
        }
    }
    const monthly = parsePeriod("--monthly", flags.get("--monthly"))
    const yearly = parsePeriod("--yearly", flags.get("--yearly"))
    if (monthly === undefined && yearly === undefined) throw new Error("Pass --monthly and/or --yearly")

    const addOn = await prisma.addOn.findUnique({ where: { key }, select: { id: true, name: true, prices: true } })
    if (!addOn) throw new Error(`No add-on ${key}. Run "npm run seed addons" first.`)

    const current = parseAddonPrices(addOn.prices)
    const prices: AddOnPrices = {
        monthly: monthly === undefined ? current.monthly : monthly === null ? undefined : { ...current.monthly, ...monthly },
        yearly: yearly === undefined ? current.yearly : yearly === null ? undefined : { ...current.yearly, ...yearly },
    }

    await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.audit', ${serializeActor(systemActor("SYSTEM", "set-addon-price script"))}, true)`
        await tx.addOn.update({ where: { id: addOn.id }, data: { prices: JSON.parse(JSON.stringify(prices)) } })
    })
    console.log(`${addOn.name} prices: ${JSON.stringify(prices)}`)
}

main()
    .catch((e) => {
        console.error(e instanceof Error ? e.message : e)
        process.exitCode = 1
    })
    .finally(async () => {
        await prisma.$disconnect()
        await pool.end()
    })

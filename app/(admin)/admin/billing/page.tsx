import { Suspense } from "react"
import type { Metadata } from "next"
import { connection } from "next/server"
import { requireRole } from "@/lib/auth/session"
import { platformCan } from "@/lib/access/page"
import { prisma } from "@/lib/prisma"
import { Role } from "@/app/generated/prisma/enums"
import BillingInvoiceActions from "@/components/admin/BillingInvoiceActions"

export const metadata: Metadata = { title: "Billing" }

const STATUS_BADGE: Record<string, string> = {
    PENDING: "bg-amber-50 text-amber-700 border-amber-100",
    CONFIRMED: "bg-emerald-50 text-emerald-700 border-emerald-100",
    VOID: "bg-zinc-100 text-zinc-500 border-zinc-200",
}

const KIND_LABEL: Record<string, string> = {
    PLAN_CHANGE: "Plan change",
    CANCELLATION: "Cancellation",
    ADD_ON: "Add-ons",
}

const fmt = (n: unknown) =>
    `${Number(n).toLocaleString("fr-TN", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} DT`

const date = (d: Date | null) =>
    d ? d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—"

export default function AdminBillingPage() {
    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Billing</h1>
                <p className="mt-1 text-sm text-zinc-500">Plan-change and cancellation invoices from businesses</p>
            </div>
            <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-zinc-200" />}>
                <BillingContent />
            </Suspense>
        </div>
    )
}

async function BillingContent() {
    await connection()
    await requireRole([Role.ADMIN])
    const perms = await platformCan(["billing.invoice.view", "billing.invoice.manage"] as const)
    if (!perms["billing.invoice.view"]) {
        return <p className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm text-zinc-600">You do not have access to billing.</p>
    }
    const canManage = perms["billing.invoice.manage"]

    const invoices = (await prisma.billingInvoice.findMany({
        orderBy: { createdAt: "desc" },
        take: 200,
        include: {
            business: { select: { name: true, publicBusinessId: true } },
            plan: { select: { name: true } },
            lines: { include: { addOn: { select: { name: true } } } },
        },
    })).sort((a, b) => (a.status === "PENDING" ? 0 : 1) - (b.status === "PENDING" ? 0 : 1))

    return (
        <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
            <table className="w-full min-w-[760px] border-collapse text-sm">
                <thead>
                    <tr className="border-b border-zinc-200 text-left text-[11.5px] font-bold uppercase tracking-[0.07em] text-zinc-500">
                        <th className="px-4 py-3">Invoice</th>
                        <th className="px-4 py-3">Business</th>
                        <th className="px-4 py-3">Kind</th>
                        <th className="px-4 py-3">Plan</th>
                        <th className="px-4 py-3 text-right">Amount</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Created</th>
                        <th className="px-4 py-3">Due</th>
                        {canManage && <th className="px-4 py-3" />}
                    </tr>
                </thead>
                <tbody>
                    {invoices.length === 0 && (
                        <tr>
                            <td colSpan={canManage ? 9 : 8} className="px-4 py-10 text-center text-zinc-500">
                                No invoices yet.
                            </td>
                        </tr>
                    )}
                    {invoices.map((i) => (
                        <tr key={i.id} className="border-b border-zinc-100 last:border-0">
                            <td className="px-4 py-3 font-mono text-[13px] font-medium text-zinc-900">{i.number}</td>
                            <td className="px-4 py-3 text-zinc-800">{i.business.name}</td>
                            <td className="px-4 py-3">
                                {KIND_LABEL[i.kind] ?? i.kind}
                                {i.lines.length > 0 && (
                                    <div className="mt-0.5 text-xs text-zinc-500">
                                        {i.lines.map((l) => `${l.quantity}× ${l.addOn.name}`).join(", ")}
                                    </div>
                                )}
                            </td>
                            <td className="px-4 py-3 text-zinc-600">{i.plan?.name ?? i.planKey ?? "—"}</td>
                            <td className="px-4 py-3 text-right font-mono text-[13px] text-zinc-900">{fmt(i.amount)}</td>
                            <td className="px-4 py-3">
                                <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_BADGE[i.status] ?? STATUS_BADGE.VOID}`}>
                                    {i.status}
                                </span>
                            </td>
                            <td className="px-4 py-3 text-zinc-600">{date(i.createdAt)}</td>
                            <td className="px-4 py-3 text-zinc-600">{date(i.dueAt)}</td>
                            {canManage && (
                                <td className="px-4 py-3 text-right">
                                    {i.status === "PENDING" && <BillingInvoiceActions publicId={i.publicId} />}
                                </td>
                            )}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    )
}

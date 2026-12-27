import { Suspense } from "react"
import type { Metadata } from "next"
import { requireCompanyArea } from "@/lib/companies/company-auth"
import { prisma } from "@/lib/prisma"
import { effective, has } from "@/lib/access/evaluate"
import { loadInvites, loadMembers, loadRoleOptions } from "@/lib/access/team"
import { teamPermission } from "@/lib/access/team-rules"
import { toInviteView, toMemberView, toRoleChoices } from "@/lib/access/team-view"
import { groupPeople, type PersonRow } from "@/lib/access/people"
import TeamSection from "@/components/access/TeamSection"
import CompanyInviteForm, { type InviteTarget } from "@/components/company/CompanyInviteForm"

export const metadata: Metadata = { title: "Company team" }

type Params = Promise<{ publicCompanyId: string }>

export default function CompanyTeamPage({ params }: { params: Params }) {
    return (
        <div className="space-y-6">
            <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-zinc-200" />}>
                <TeamContent params={params} />
            </Suspense>
        </div>
    )
}

async function TeamContent({ params }: { params: Params }) {
    const { publicCompanyId } = await params
    const { company, access, userId } = await requireCompanyArea(publicCompanyId)

    const companyEff = effective(access.assignments, { companyId: company.id })
    const canCompany = (k: string) => has(companyEff, k)

    if (!canCompany(teamPermission("COMPANY", "view"))) {
        return (
            <>
                <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Team</h1>
                <p className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm text-zinc-600">
                    The company team is managed by the company owner. Ask the owner if you need access.
                </p>
            </>
        )
    }

    // Shop-level teams can only be managed for shops that are live
    const shops = await prisma.shop.findMany({
        where: { companyId: company.id, deletedAt: null, status: "ACTIVE" },
        orderBy: [{ name: "asc" }, { id: "asc" }],
        select: { id: true, publicShopId: true, name: true, city: true },
    })

    const [companyRoles, companyMembers, companyInvites] = await Promise.all([
        loadRoleOptions({ scope: "COMPANY", companyId: company.id }),
        loadMembers({ scope: "COMPANY", companyId: company.id }),
        canCompany(teamPermission("COMPANY", "invite")) ? loadInvites({ scope: "COMPANY", companyId: company.id }) : [],
    ])

    // What this person may do in each shop of the company, worked out the way the routes do it
    const perShop = await Promise.all(
        shops.map(async (shop) => {
            const eff = effective(access.assignments, { shopId: shop.id, companyId: company.id })
            const can = (k: string) => has(eff, k)
            const visible = can(teamPermission("SHOP", "view"))
            const [members, invites, roles] = visible
                ? await Promise.all([
                    loadMembers({ scope: "SHOP", shopId: shop.id }),
                    can(teamPermission("SHOP", "invite")) ? loadInvites({ scope: "SHOP", shopId: shop.id }) : [],
                    // the shop's own roles plus the roles of the company
                    loadRoleOptions({ scope: "SHOP", shopId: shop.id, companyId: company.id }),
                ])
                : [[], [], []]
            return { shop, can, visible, members, invites, roles }
        })
    )

    // Everyone, in one list: company role plus the role in each shop
    const rows: PersonRow[] = [
        ...companyMembers.map((m) => ({
            userId: m.userId, name: m.name, email: m.email, roleName: m.roleName,
            shop: null, suspended: m.status === "SUSPENDED", accountClosed: m.accountClosed,
        })),
        ...perShop.flatMap((s) =>
            s.members.map((m) => ({
                userId: m.userId, name: m.name, email: m.email, roleName: m.roleName,
                shop: { id: s.shop.publicShopId, name: s.shop.name }, suspended: m.status === "SUSPENDED", accountClosed: m.accountClosed,
            }))
        ),
    ]
    const people = groupPeople(rows)

    // Where this person may invite, with the roles they may hand out in each place
    const companyRoleChoices = toRoleChoices(companyRoles, canCompany, "COMPANY")
    const inviteTargets: InviteTarget[] = [
        ...(canCompany(teamPermission("COMPANY", "invite")) && companyRoleChoices.length > 0
            ? [{ id: company.publicCompanyId, scope: "COMPANY" as const, label: "The whole company", roles: companyRoleChoices }]
            : []),
        ...perShop.flatMap((s) => {
            const roles = toRoleChoices(s.roles, s.can, "SHOP")
            return s.visible && s.can(teamPermission("SHOP", "invite")) && roles.length > 0
                ? [{ id: s.shop.publicShopId, scope: "SHOP" as const, label: s.shop.name, roles }]
                : []
        }),
    ]

    return (
        <>
            <div>
                <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Team</h1>
                <p className="mt-1 text-sm text-zinc-500">
                    Everyone who works in {company.name}, and what they can do. Invitations are links you send yourself.
                </p>
            </div>

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
                <div className="min-w-0 space-y-6">
                    <TeamSection
                        scope="COMPANY"
                        targetId={company.publicCompanyId}
                        hideInviteForm
                        title="Company team"
                        subtitle="People who work in every shop of this company, such as owners and accountants."
                        members={companyMembers.map((m) => toMemberView(m, canCompany, userId))}
                        invites={companyInvites.map((i) => toInviteView(i, companyRoles, canCompany))}
                        roles={toRoleChoices(companyRoles, canCompany, "COMPANY")}
                        can={{
                            invite: canCompany(teamPermission("COMPANY", "invite")),
                            setRole: canCompany(teamPermission("COMPANY", "set_role")),
                            suspend: canCompany(teamPermission("COMPANY", "suspend")),
                            remove: canCompany(teamPermission("COMPANY", "remove")),
                        }}
                    />

                    <h2 className="pt-2 text-base font-semibold text-zinc-900">Shop teams</h2>
                    {perShop.filter((s) => s.visible).length === 0 && (
                        <p className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm text-zinc-600">No live shops to manage yet.</p>
                    )}
                    {perShop.filter((s) => s.visible).map((s) => (
                        <details key={s.shop.id} open={perShop.length === 1} className="group rounded-xl border border-zinc-200 bg-white">
                            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-6 py-4 text-sm">
                                <span className="min-w-0">
                                    <span className="font-medium text-zinc-900">{s.shop.name}</span>
                                    <span className="ml-2 text-zinc-400">{s.shop.city}</span>
                                </span>
                                <span className="shrink-0 text-xs text-zinc-500">
                                    {s.members.length} {s.members.length === 1 ? "person" : "people"}
                                    {s.invites.length > 0 ? `, ${s.invites.length} waiting` : ""}
                                </span>
                            </summary>
                            <div className="border-t border-zinc-100 p-2">
                                <TeamSection
                                    scope="SHOP"
                                    targetId={s.shop.publicShopId}
                                    hideInviteForm
                                    title={`Team of ${s.shop.name}`}
                                    subtitle="People who work in this shop only."
                                    members={s.members.map((m) => toMemberView(m, s.can, userId))}
                                    invites={s.invites.map((i) => toInviteView(i, s.roles, s.can))}
                                    roles={toRoleChoices(s.roles, s.can, "SHOP")}
                                    can={{
                                        invite: s.can(teamPermission("SHOP", "invite")),
                                        setRole: s.can(teamPermission("SHOP", "set_role")),
                                        suspend: s.can(teamPermission("SHOP", "suspend")),
                                        remove: s.can(teamPermission("SHOP", "remove")),
                                    }}
                                />
                            </div>
                        </details>
                    ))}

                    <details className="rounded-xl border border-zinc-200 bg-white">
                        <summary className="cursor-pointer list-none px-6 py-4 text-sm">
                            <span className="font-medium text-zinc-900">Everyone at a glance</span>
                            <span className="ml-2 text-zinc-400">{people.length} {people.length === 1 ? "person" : "people"}, each with every role they hold</span>
                        </summary>
                        <div className="border-t border-zinc-100 px-6 pb-4">
                            <ul className="mt-4 divide-y divide-zinc-100 text-sm">
                                {people.length === 0 && <li className="py-3 text-zinc-500">Nobody yet.</li>}
                                {people.map((p) => (
                                    <li key={p.userId} className="py-3">
                                        <p className="font-medium text-zinc-900">
                                            {p.name || p.email}
                                            {p.userId === userId && <span className="ml-2 text-xs font-normal text-zinc-400">you</span>}
                                            {p.accountClosed && <span className="ml-2 rounded-full bg-zinc-200 px-2 py-0.5 text-xs font-normal text-zinc-700">Account closed</span>}
                                        </p>
                                        {p.name && <p className="text-xs text-zinc-500">{p.email}</p>}
                                        <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs">
                                            {p.companyRole && (
                                                <span className="rounded-full bg-zinc-900 px-2.5 py-0.5 text-white">
                                                    Company: {p.companyRole}{p.suspendedInCompany ? " (suspended)" : ""}
                                                </span>
                                            )}
                                            {p.shopRoles.map((r) => (
                                                <span key={r.shopId} className="rounded-full border border-zinc-200 px-2.5 py-0.5 text-zinc-700">
                                                    {r.shopName}: {r.roleName}{r.suspended ? " (suspended)" : ""}
                                                </span>
                                            ))}
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </details>
                </div>
                <aside className="lg:sticky lg:top-20">
                    <CompanyInviteForm targets={inviteTargets} />
                </aside>
            </div>
        </>
    )
}

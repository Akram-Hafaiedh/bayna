"use client"
// components/backoffice/WorkspaceSwitcher.tsx
// The only way to change company or shop: the identity block at the top of the
// sidebar opens this popover — companies on top, the selected company's shops
// below, then "Add a shop" and the account actions. Rendered through a portal so
// the sidebar's own scrolling can never clip it.
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { useToast } from "@/components/ui/Toast"
import { NavIcon } from "@/components/shell/NavIcon"
import { shopPath } from "@/lib/shops/shop-paths"
import type { SwitcherCompany, SwitcherShop, WorkspaceSwitcherData } from "@/lib/backoffice/switcher-data"

function initialsOf(name: string): string {
    const words = name.trim().split(/\s+/).filter(Boolean)
    if (words.length === 0) return "?"
    return words
        .slice(0, 2)
        .map((w) => w[0]!.toUpperCase())
        .join("")
}

function Check() {
    return (
        <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0 text-zinc-900" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4 10l4 4 8-8" />
        </svg>
    )
}

export default function WorkspaceSwitcher({ data }: { data: WorkspaceSwitcherData }) {
    const router = useRouter()
    const pathname = usePathname()
    const toast = useToast()
    const [open, setOpen] = useState(false)
    const [busy, setBusy] = useState<string | null>(null)
    const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
    const triggerRef = useRef<HTMLButtonElement>(null)
    const popRef = useRef<HTMLDivElement>(null)

    const activeCompany = data.companies.find((c) => c.id === data.activeBusinessId) ?? data.companies[0] ?? null
    const allShops = data.companies.flatMap((c) => c.shops)
    const activeShop = allShops.find((s) => s.id === data.activeShopId) ?? null

    // The identity block shows the current shop; without one it shows the company
    const title = activeShop?.name ?? activeCompany?.name ?? "Workspace"
    const subtitle = activeCompany ? (title === activeCompany.name ? activeCompany.subtitle : activeCompany.name) : ""

    // Close on navigation: adjust state during render (the documented alternative to an effect)
    const [prevPath, setPrevPath] = useState(pathname)
    if (prevPath !== pathname) {
        setPrevPath(pathname)
        setOpen(false)
    }

    useEffect(() => {
        if (!open) return
        function onDown(e: MouseEvent) {
            const t = e.target as Node
            if (triggerRef.current?.contains(t) || popRef.current?.contains(t)) return
            setOpen(false)
        }
        function onKey(e: KeyboardEvent) {
            if (e.key === "Escape") setOpen(false)
        }
        // Fixed positioning: any scroll would detach the popover from its trigger
        function onScroll() {
            setOpen(false)
        }
        document.addEventListener("mousedown", onDown)
        document.addEventListener("keydown", onKey)
        window.addEventListener("scroll", onScroll, true)
        window.addEventListener("resize", onScroll)
        return () => {
            document.removeEventListener("mousedown", onDown)
            document.removeEventListener("keydown", onKey)
            window.removeEventListener("scroll", onScroll, true)
            window.removeEventListener("resize", onScroll)
        }
    }, [open])

    function toggle() {
        if (!open && triggerRef.current) {
            const r = triggerRef.current.getBoundingClientRect()
            const width = 360
            setPos({
                top: r.bottom + 8,
                left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)),
            })
        }
        setOpen((o) => !o)
    }

    async function chooseCompany(company: SwitcherCompany) {
        if (company.id === data.activeBusinessId) {
            setOpen(false)
            return
        }
        setBusy(company.id)
        try {
            await fetch("/api/me/active-business", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ businessId: company.id }),
            }).catch(() => {})
            setOpen(false)
            router.push(`/businesses/${company.publicBusinessId}`)
        } finally {
            setBusy(null)
        }
    }

    async function chooseShop(shop: SwitcherShop) {
        if (shop.status !== "ACTIVE" || shop.id === data.activeShopId) {
            setOpen(false)
            return
        }
        setBusy(shop.id)
        try {
            const res = await fetch("/api/me/active-shop", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ shopId: shop.id }),
            })
            const body = await res.json().catch(() => ({}))
            if (!res.ok) {
                toast.error("Could not switch shop", { description: body.error })
                return
            }
            setOpen(false)
            router.push(shopPath(shop.publicShopId, "dashboard"))
        } catch {
            toast.error("Something went wrong", { description: "The shop was not switched." })
        } finally {
            setBusy(null)
        }
    }

    const rowClass =
        "flex w-full items-center gap-3 rounded-[10px] px-2 py-2 text-left transition hover:bg-[#F3EFE4] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent"
    const labelClass = "px-2 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[0.09em] text-zinc-500"

    return (
        <div>
            {/* Identity block = the trigger */}
            <button
                ref={triggerRef}
                type="button"
                onClick={toggle}
                aria-haspopup="dialog"
                aria-expanded={open}
                className="flex w-full items-center gap-3 rounded-[10px] px-1 py-1 text-left transition hover:bg-[#0F3A41]"
            >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#0E4F57] text-[15px] font-bold text-white">
                    {initialsOf(title)}
                </span>
                <span className="min-w-0 flex-1 leading-tight">
                    <span className="block truncate text-[15px] font-semibold text-white">{title}</span>
                    <span className="block truncate text-[12.5px] text-[#8A9794]">{subtitle}</span>
                </span>
                <NavIcon name="chevrons" />
            </button>

            {open &&
                pos &&
                createPortal(
                    <div
                        ref={popRef}
                        role="dialog"
                        aria-label="Switch company or shop"
                        style={{ top: pos.top, left: pos.left }}
                        className="fixed z-50 flex max-h-[75vh] w-[360px] max-w-[calc(100vw-16px)] flex-col overflow-hidden rounded-[14px] border border-[#D8D2C3] bg-white shadow-[0_12px_40px_rgba(10,42,48,0.25)]"
                    >
                        <div className="overflow-y-auto p-2">
                            <p className={labelClass}>Company</p>
                            <ul>
                                {data.companies.map((c) => (
                                    <li key={c.id}>
                                        <button
                                            type="button"
                                            disabled={busy !== null}
                                            onClick={() => void chooseCompany(c)}
                                            className={rowClass}
                                        >
                                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#0E4F57] text-[13px] font-bold text-white">
                                                {initialsOf(c.name)}
                                            </span>
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-[14px] font-semibold text-zinc-900">{c.name}</span>
                                                <span className="block truncate text-[12px] text-zinc-500">{c.subtitle}</span>
                                            </span>
                                            {c.id === data.activeBusinessId && <Check />}
                                        </button>
                                    </li>
                                ))}
                            </ul>

                            {activeCompany && (
                                <>
                                    <p className={labelClass}>Shops in {activeCompany.name}</p>
                                    <ul>
                                        {activeCompany.shops.map((s) => {
                                            const live = s.status === "ACTIVE"
                                            const statusLine = !live
                                                ? "Waiting for approval"
                                                : s.waitingOrders > 0
                                                  ? `${s.waitingOrders} ${s.waitingOrders === 1 ? "order" : "orders"} waiting`
                                                  : "Nothing waiting"
                                            return (
                                                <li key={s.id}>
                                                    <button
                                                        type="button"
                                                        disabled={!live || busy !== null}
                                                        onClick={() => void chooseShop(s)}
                                                        className={rowClass}
                                                    >
                                                        <span className="min-w-0 flex-1">
                                                            <span className="flex items-center gap-2">
                                                                <span className="truncate text-[14px] font-medium text-zinc-900">{s.name}</span>
                                                                {live && (
                                                                    <span className="shrink-0 rounded-full bg-[#E4F2EA] px-2 py-0.5 text-[10px] font-semibold text-[#1F7A4D]">
                                                                        Live
                                                                    </span>
                                                                )}
                                                            </span>
                                                            <span className="block truncate text-[12px] text-zinc-500">{statusLine}</span>
                                                        </span>
                                                        {s.id === data.activeShopId && <Check />}
                                                    </button>
                                                </li>
                                            )
                                        })}
                                    </ul>
                                    <Link
                                        href={`/businesses/${activeCompany.publicBusinessId}/shops/new`}
                                        onClick={() => setOpen(false)}
                                        className={`${rowClass} mt-1 text-[14px] font-medium text-zinc-900`}
                                    >
                                        <NavIcon name="plus" size={16} />
                                        <span className="flex-1">
                                            Add a shop
                                            {activeCompany.shopsLeft !== null && (
                                                <span className="text-zinc-500">
                                                    {" "}
                                                    ·{" "}
                                                    {activeCompany.shopsLeft === 0
                                                        ? "plan limit reached"
                                                        : `${activeCompany.shopsLeft} left on your plan`}
                                                </span>
                                            )}
                                        </span>
                                    </Link>
                                </>
                            )}
                        </div>

                        <div className="border-t border-[#EAE5D8] p-2">
                            {activeCompany && (
                                <Link
                                    href={`/businesses/${activeCompany.publicBusinessId}/profile`}
                                    onClick={() => setOpen(false)}
                                    className={`${rowClass} text-[14px] font-medium text-zinc-900`}
                                >
                                    <NavIcon name="building" size={16} />
                                    Manage the company
                                </Link>
                            )}
                            <Link
                                href="/become-shop"
                                onClick={() => setOpen(false)}
                                className={`${rowClass} text-[14px] font-medium text-zinc-900`}
                            >
                                <NavIcon name="plus" size={16} />
                                Create another company
                            </Link>
                        </div>
                    </div>,
                    document.body
                )}
        </div>
    )
}

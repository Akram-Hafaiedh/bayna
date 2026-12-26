"use client"
// components/shell/UserMenu.tsx
// The account dropdown behind the avatar in the WorkspaceBar: who you are, account
// shortcuts, your workspaces, a language switcher, help and sign out. Closes on
// outside click, Escape and navigation. Arrow keys move between items.
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useSwitchLocale } from "@/lib/i18n/use-switch-locale"
import { signOut, useSession } from "next-auth/react"
import { useEffect, useRef, useState } from "react"
import { accountT, type AccountLocale } from "@/lib/i18n/account"
import { isAuthLocale } from "@/lib/i18n/auth"

type Shop = {
    id: string
    publicShopId: string
    name: string
    businessName: string
    status: "ACTIVE" | "PENDING"
}
type Business = { id: string; publicBusinessId: string; name: string }

const LANGS = [
    { code: "fr", label: "FR" },
    { code: "ar", label: "AR" },
    { code: "en", label: "EN" },
] as const

function initialsOf(name: string): string {
    const words = name.trim().split(/\s+/).filter(Boolean)
    if (words.length === 0) return "?"
    return words
        .slice(0, 2)
        .map((w) => w[0]!.toUpperCase())
        .join("")
}

const itemClass =
    "flex w-full items-center gap-2.5 rounded-[8px] px-3 py-2 text-left text-[13.5px] font-medium text-zinc-700 transition hover:bg-[#F3EFE4]"

export default function UserMenu({ userName, userEmail, dashboardHref }: { userName?: string | null; userEmail?: string | null; dashboardHref?: string | null }) {
    const router = useRouter()
    const pathname = usePathname()
    const [open, setOpen] = useState(false)
    const [busy, setBusy] = useState(false)
    const boxRef = useRef<HTMLDivElement>(null)
    const menuRef = useRef<HTMLDivElement>(null)

    // Workspace list, loaded lazily the first time the menu opens
    const [workspaces, setWorkspaces] = useState<{ shops: Shop[]; businesses: Business[] } | null>(null)
    const [lang, setLang] = useState<AccountLocale>("en")
    const t = (key: string) => accountT(lang, key)
    const { pick: switchLocale } = useSwitchLocale(lang)

    const [prevPath, setPrevPath] = useState(pathname)
    if (prevPath !== pathname) {
        setPrevPath(pathname)
        setOpen(false)
    }

    useEffect(() => {
        if (!open) return
        function onDown(e: MouseEvent) {
            if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false)
        }
        function onKey(e: KeyboardEvent) {
            if (e.key === "Escape") setOpen(false)
        }
        document.addEventListener("mousedown", onDown)
        document.addEventListener("keydown", onKey)
        return () => {
            document.removeEventListener("mousedown", onDown)
            document.removeEventListener("keydown", onKey)
        }
    }, [open])

    // Load workspaces + saved language once, when the menu first opens
    useEffect(() => {
        if (!open || workspaces !== null) return
        let cancelled = false
        Promise.all([
            fetch("/api/me/shops", { cache: "no-store" }).then((r) => (r.ok ? r.json() : { shops: [] })),
            fetch("/api/me/businesses", { cache: "no-store" }).then((r) => (r.ok ? r.json() : { businesses: [] })),
        ])
            .then(([s, b]) => {
                if (!cancelled) {
                    setWorkspaces({
                        shops: Array.isArray(s.shops) ? s.shops : [],
                        businesses: Array.isArray(b.businesses) ? b.businesses : [],
                    })
                }
            })
            .catch(() => {
                if (!cancelled) setWorkspaces({ shops: [], businesses: [] })
            })
        return () => {
            cancelled = true
        }
    }, [open, workspaces])

    // Arrow-key navigation between menu items (menu pattern)
    function onMenuKeyDown(e: React.KeyboardEvent) {
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return
        const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>("a[href], button:not([disabled])") ?? [])
        if (items.length === 0) return
        const idx = items.indexOf(document.activeElement as HTMLElement)
        e.preventDefault()
        const next = e.key === "ArrowDown" ? (idx + 1) % items.length : (idx - 1 + items.length) % items.length
        items[next]?.focus()
    }

    // Restore the saved language on mount (cookie first — it is what the server
    // reads — then localStorage), then apply it to the document.
    useEffect(() => {
        try {
            const cookie = document.cookie.match(/(?:^|; )bayna_locale=(en|fr|ar)/)?.[1]
            const saved = cookie ?? localStorage.getItem("bayna-locale")
            // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate the saved locale once on mount
            if (isAuthLocale(saved)) setLang(saved)
        } catch {}
    }, [])

    function pickLang(code: AccountLocale) {
        setLang(code)
        switchLocale(code)
    }

    // Apply the chosen language to the document (dir=rtl for Arabic)
    useEffect(() => {
        document.documentElement.lang = lang
        document.documentElement.dir = lang === "ar" ? "rtl" : "ltr"
    }, [lang])

    async function logout() {
        setBusy(true)
        await signOut({ callbackUrl: "/" })
        router.refresh()
    }

    const photo = useSession().data?.user?.image
    const name = userName?.trim() || userEmail || "Account"
    const hasWorkspaces = (workspaces?.shops.length ?? 0) + (workspaces?.businesses.length ?? 0) > 0

    return (
        <div ref={boxRef} className="relative">
            <button
                type="button"
                onClick={() => setOpen((o) => !o)}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label={t("menu.ariaLabel")}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#DCEBEA] text-[14px] font-bold text-[#0A3A41] transition hover:ring-2 hover:ring-[#0E4F57]/30"
            >
                {photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={photo} alt="" className="h-11 w-11 rounded-full object-cover" />
                ) : (
                    initialsOf(name)
                )}
            </button>

            {open && (
                <div
                    ref={menuRef}
                    role="menu"
                    onKeyDown={onMenuKeyDown}
                    className="absolute right-0 top-full z-50 mt-2 w-[300px] rounded-[14px] border border-[#D8D2C3] bg-white p-1.5 shadow-[0_12px_40px_rgba(10,42,48,0.18)]"
                >
                    <div className="border-b border-[#EFEAE0] px-3 pb-2.5 pt-2">
                        <p className="truncate text-[14px] font-semibold text-zinc-900">{name}</p>
                        {userEmail && <p className="truncate text-[12px] text-zinc-500">{userEmail}</p>}
                    </div>

                    <div className="py-1">
                        <Link href="/profile" role="menuitem" onClick={() => setOpen(false)} className={itemClass}>
                            {t("menu.profile")}
                        </Link>
                        <Link href="/profile/security" role="menuitem" onClick={() => setOpen(false)} className={itemClass}>
                            {t("menu.security")}
                        </Link>
                        <Link href="/profile/notifications" role="menuitem" onClick={() => setOpen(false)} className={itemClass}>
                            {t("menu.notifications")}
                        </Link>
                        <Link href="/profile/businesses" role="menuitem" onClick={() => setOpen(false)} className={itemClass}>
                            {t("menu.businesses")}
                        </Link>
                        <Link href="/profile/subscription" role="menuitem" onClick={() => setOpen(false)} className={itemClass}>
                            {t("menu.subscription")}
                        </Link>
                        {dashboardHref && (
                            <Link href={dashboardHref} role="menuitem" onClick={() => setOpen(false)} className={itemClass}>
                                {t("menu.backToDashboard")}
                            </Link>
                        )}
                    </div>

                    {/* Open workspace — shops and businesses, current one checked */}
                    {hasWorkspaces && (
                        <>
                            <div className="my-1 border-t border-[#EFEAE0]" />
                            <p className="px-3 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#8A9794]">
                                {t("menu.openWorkspace")}
                            </p>
                            <div className="max-h-44 overflow-y-auto py-1">
                                {workspaces?.businesses.map((b) => {
                                    const active = dashboardHref === `/businesses/${b.publicBusinessId}`
                                    return (
                                        <Link
                                            key={b.id}
                                            href={`/businesses/${b.publicBusinessId}`}
                                            role="menuitem"
                                            onClick={() => setOpen(false)}
                                            className={`${itemClass} ${active ? "text-[#0A2A30]" : ""}`}
                                        >
                                            <span className="min-w-0 flex-1 truncate">{b.name}</span>
                                            {active && (
                                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0E4F57" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                                    <path d="M5 13l4 4L19 7" />
                                                </svg>
                                            )}
                                        </Link>
                                    )
                                })}
                                {workspaces?.shops.map((s) => {
                                    const active = dashboardHref === `/shop/${s.publicShopId}`
                                    return (
                                        <Link
                                            key={s.id}
                                            href={`/shop/${s.publicShopId}`}
                                            role="menuitem"
                                            onClick={() => setOpen(false)}
                                            className={`${itemClass} ${active ? "text-[#0A2A30]" : ""}`}
                                        >
                                            <span className="min-w-0 flex-1 truncate">{s.name}</span>
                                            <span className="ml-2 shrink-0 text-[11px] text-[#8A9794]">{s.businessName}</span>
                                            {active && (
                                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0E4F57" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                                    <path d="M5 13l4 4L19 7" />
                                                </svg>
                                            )}
                                        </Link>
                                    )
                                })}
                            </div>
                        </>
                    )}

                    <div className="my-1 border-t border-[#EFEAE0]" />

                    {/* Language switcher */}
                    <div className="flex items-center gap-1 px-2 py-1.5">
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-[#8A9794]">{t("menu.language")}</span>
                        <div className="ml-auto flex gap-1">
                            {LANGS.map((l) => (
                                <button
                                    key={l.code}
                                    type="button"
                                    role="menuitemradio"
                                    onClick={() => pickLang(l.code)}
                                    aria-checked={lang === l.code}
                                    className={`h-7 min-w-9 rounded-full px-2 text-[12px] font-medium transition ${
                                        lang === l.code
                                            ? "bg-[#0A2A30] text-white"
                                            : "text-[#5B6D6B] hover:bg-[#F3EFE4]"
                                    }`}
                                >
                                    {l.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="my-1 border-t border-[#EFEAE0]" />

                    <div className="py-1">
                        <Link href="/contact" role="menuitem" onClick={() => setOpen(false)} className={itemClass}>
                            {t("menu.helpSupport")}
                        </Link>
                    </div>

                    <div className="my-1 border-t border-[#EFEAE0]" />

                    <button
                        type="button"
                        role="menuitem"
                        disabled={busy}
                        onClick={() => void logout()}
                        className={`${itemClass} text-[#B3402E] hover:bg-red-50`}
                    >
                        {busy ? t("menu.signingOut") : t("menu.signOut")}
                    </button>
                </div>
            )}
        </div>
    )
}

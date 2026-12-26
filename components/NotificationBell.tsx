"use client"
// components/NotificationBell.tsx
// The bell in the header. Shows the number of unread notifications and a dropdown with the latest.
// It checks every 45 seconds while the tab is visible, and again when the tab gets focus.
// When new notifications arrive it also fires a "notifications:new" event on window, so a page that
// shows the same information (for example the shop profile) can refresh itself.
import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { LOCALE_EVENT } from "@/lib/i18n/use-switch-locale"
import { timeAgo } from "@/lib/shared/time-ago"
import { accountT, type AccountLocale } from "@/lib/i18n/account"

type Item = {
    id: string
    type: string
    title: string
    body: string | null
    href: string | null
    readAt: string | null
    createdAt: string
}

const POLL_MS = 45_000
export const NOTIFICATIONS_NEW_EVENT = "notifications:new"

export default function NotificationBell({ className, dot = false }: { className?: string; dot?: boolean }) {
    const router = useRouter()
    const [items, setItems] = useState<Item[]>([])
    const [unread, setUnread] = useState(0)
    const [open, setOpen] = useState(false)
    const [loaded, setLoaded] = useState(false)
    // The API answers in the reader's language; the bell's own words follow it
    const [lang, setLang] = useState<AccountLocale>("en")
    const t = (key: string, vars?: Record<string, string>) => accountT(lang, key, vars)
    const ref = useRef<HTMLDivElement>(null)
    const lastUnread = useRef<number | null>(null)

    const load = useCallback(async () => {
        try {
            const res = await fetch("/api/notifications?limit=15", { cache: "no-store" })
            if (!res.ok) return
            const data = (await res.json()) as { items: Item[]; unreadCount: number; lang: AccountLocale }
            setLang(data.lang)
            setItems(data.items)
            setUnread(data.unreadCount)
            // More unread than last time: something new arrived (not on the very first load)
            if (lastUnread.current !== null && data.unreadCount > lastUnread.current) {
                window.dispatchEvent(new CustomEvent(NOTIFICATIONS_NEW_EVENT))
            }
            lastUnread.current = data.unreadCount
        } catch {
            // offline or the server restarted: try again at the next tick
        } finally {
            setLoaded(true)
        }
    }, [])

    useEffect(() => {
        const first = setTimeout(load, 0)
        const tick = () => {
            if (document.visibilityState === "visible") load()
        }
        const timer = setInterval(tick, POLL_MS)
        document.addEventListener("visibilitychange", tick)
        window.addEventListener(LOCALE_EVENT, load)
        return () => {
            clearTimeout(first)
            clearInterval(timer)
            document.removeEventListener("visibilitychange", tick)
            window.removeEventListener(LOCALE_EVENT, load)
        }
    }, [load])

    useEffect(() => {
        function outside(e: MouseEvent) {
            if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
        }
        document.addEventListener("mousedown", outside)
        return () => document.removeEventListener("mousedown", outside)
    }, [])

    async function markRead(body: { ids: string[] } | { all: true }) {
        try {
            const res = await fetch("/api/notifications/read", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body),
            })
            if (res.ok) {
                const data = (await res.json()) as { unreadCount: number }
                setUnread(data.unreadCount)
                lastUnread.current = data.unreadCount
            }
        } catch {
            // the list is refreshed at the next tick
        }
    }

    function openItem(n: Item) {
        setOpen(false)
        if (!n.readAt) {
            setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)))
            markRead({ ids: [n.id] })
        }
        if (n.href) router.push(n.href)
    }

    function markAll() {
        const now = new Date().toISOString()
        setItems((prev) => prev.map((x) => (x.readAt ? x : { ...x, readAt: now })))
        markRead({ all: true })
    }

    return (
        <div className="relative" ref={ref}>
            <button
                type="button"
                onClick={() => {
                    setOpen((v) => !v)
                    if (!open) load()
                }}
                aria-label={unread > 0 ? t("bell.unread", { n: String(unread) }) : t("bell.title")}
                aria-expanded={open}
                className={
                    className ??
                    "relative flex h-8 w-8 items-center justify-center rounded-full text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                }
            >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                </svg>
                {unread > 0 &&
                    (dot ? (
                        <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-red-600" aria-hidden="true" />
                    ) : (
                        <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold leading-none text-white">
                            {unread > 99 ? "99+" : unread}
                        </span>
                    ))}
            </button>

            {open && (
                <div className="absolute end-0 z-40 mt-2 w-[380px] max-w-[calc(100vw-2rem)] rounded-[14px] border border-[#DAD4C6] bg-white shadow-[0_12px_40px_rgba(10,42,48,0.18)]">
                    <div className="flex items-center justify-between border-b border-[#EFEAE0] px-4 py-3">
                        <p className="text-sm font-semibold text-[#0A2A30]">{t("bell.title")}</p>
                        {unread > 0 && (
                            <button type="button" onClick={markAll} className="text-xs font-medium text-[#0E4F57] hover:underline">
                                {t("bell.markAll")}
                            </button>
                        )}
                    </div>

                    <div className="max-h-96 overflow-y-auto">
                        {!loaded ? (
                            <p className="px-4 py-6 text-center text-sm text-[#8A9794]">{t("common.loading")}</p>
                        ) : items.length === 0 ? (
                            <p className="px-4 py-6 text-center text-sm text-[#8A9794]">{t("bell.empty")}</p>
                        ) : (
                            <ul className="divide-y divide-[#EFEAE0]">
                                {items.map((n) => (
                                    <li key={n.id}>
                                        <button
                                            type="button"
                                            onClick={() => openItem(n)}
                                            className={`flex w-full gap-2.5 px-4 py-3 text-start hover:bg-[#FBFAF6] ${n.readAt ? "" : "bg-[#FBFAF6]/60"}`}
                                        >
                                            <span aria-hidden="true" className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.readAt ? "bg-transparent" : "bg-red-500"}`} />
                                            <span className="min-w-0">
                                                <span className={`block text-sm ${n.readAt ? "text-[#5B6D6B]" : "font-medium text-[#0A2A30]"}`}>{n.title}</span>
                                                {n.body && <span className="mt-0.5 block text-xs text-[#8A9794]">{n.body}</span>}
                                                <span className="mt-1 block text-[11px] text-[#8A9794]">{timeAgo(n.createdAt, undefined, lang)}</span>
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>

                    <div className="border-t border-[#EFEAE0] px-4 py-2.5">
                        <Link href="/profile/notifications" onClick={() => setOpen(false)} className="text-xs font-medium text-[#0E4F57] hover:underline">
                            {t("bell.settings")}
                        </Link>
                    </div>
                </div>
            )}
        </div>
    )
}

"use client"
// components/storefront/StoreRequest.tsx
// The buyer's request (the cart) on a shop's public page: one shared state behind the header count, the
// "Add" controls on the cards, the side panel and the phone bar.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import type { AuthLocale } from "@/lib/i18n/auth"
import { storefrontT } from "@/lib/i18n/storefront"
import { formatAmount } from "@/lib/money"
import { cleanQtyText, formatQty, readQty, roundQty, roundUpTo, smallestQty } from "@/lib/shared/quantity"
import { packText, unitLabel } from "@/lib/catalogue/units"
import type { SoldFields } from "@/lib/catalogue/sold"
import { useUnits } from "@/components/units/UnitsProvider"
import { lineAmount, lineKey, type RequestLine as Line } from "@/lib/orders/request"

type RequestState = {
    lang: AuthLocale
    t: (key: string, vars?: Record<string, string | number>) => string
    signedIn: boolean
    signInHref: string
    lines: Line[]
    loading: boolean
    error: string
    /** The line being changed (see lineKey); the others wait, so answers cannot overwrite each other */
    busy: string | null
    /** Sets the quantity (null removes the line). Resolves to an error message, or null when it worked */
    setQuantity: (productId: string, quantity: number | null, packId?: string | null) => Promise<string | null>
    /** Reads the request again, when stock or prices may have changed */
    reload: () => Promise<void>
}

const RequestContext = createContext<RequestState | null>(null)

export function useRequest(): RequestState {
    const value = useContext(RequestContext)
    if (!value) throw new Error("StoreRequestProvider is missing")
    return value
}

export function StoreRequestProvider({ lang, signedIn, children }: { lang: AuthLocale; signedIn: boolean; children: React.ReactNode }) {
    const router = useRouter()
    const pathname = usePathname()
    const search = useSearchParams().toString()
    const here = `${pathname}${search ? `?${search}` : ""}`
    // From the home page, signing in leads to the account's own start page
    const signInHref = here === "/" ? "/login" : `/login?next=${encodeURIComponent(here)}`
    const [lines, setLines] = useState<Line[]>([])
    const [loading, setLoading] = useState(signedIn)
    const [error, setError] = useState("")
    const [busy, setBusy] = useState<string | null>(null)
    const busyRef = useRef(false)
    const t = useCallback((key: string, vars?: Record<string, string | number>) => storefrontT(lang, key, vars), [lang])

    useEffect(() => {
        if (!signedIn) return
        const stop = new AbortController()
        fetch("/api/cart", { cache: "no-store", signal: stop.signal })
            .then(async (res) => {
                if (!res.ok) throw new Error()
                const json = await res.json()
                if (!busyRef.current) setLines(json.lines)
                setLoading(false)
            })
            .catch(() => {
                if (stop.signal.aborted) return
                setError(storefrontT(lang, "cart.loadError"))
                setLoading(false)
            })
        return () => stop.abort()
    }, [signedIn, lang])

    const setQuantity = useCallback(
        async (productId: string, quantity: number | null, packId: string | null = null) => {
            if (!signedIn) {
                router.push(signInHref)
                return null
            }
            if (busyRef.current) return null
            busyRef.current = true
            setBusy(lineKey(productId, packId))
            try {
                const res = await fetch("/api/cart", {
                    method: quantity === null ? "DELETE" : "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(quantity === null ? { productId, packId } : { productId, packId, quantity }),
                })
                if (res.status === 401) {
                    router.push(signInHref)
                    return null
                }
                const json = await res.json().catch(() => null)
                if (!res.ok || !json) return (json?.error as string | undefined) ?? t("cart.updateError")
                setLines(json.lines)
                setError("")
                return null
            } catch {
                return t("cart.updateError")
            } finally {
                busyRef.current = false
                setBusy(null)
            }
        },
        [signedIn, signInHref, router, t]
    )

    const reload = useCallback(async () => {
        const res = await fetch("/api/cart", { cache: "no-store" }).catch(() => null)
        const json = res?.ok ? await res.json().catch(() => null) : null
        if (json) setLines(json.lines)
    }, [])

    const value = useMemo(
        () => ({ lang, t, signedIn, signInHref, lines, loading, error, busy, setQuantity, reload }),
        [lang, t, signedIn, signInHref, lines, loading, error, busy, setQuantity, reload]
    )
    return <RequestContext.Provider value={value}>{children}</RequestContext.Provider>
}

const lineTotal = (lines: Line[]) => lines.reduce((sum, l) => sum + (l.buyable ? lineAmount(l.priceTtc, l.quantity) : 0), 0)

function BagIcon() {
    return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 7h12l1.2 14H4.8L6 7Z" />
            <path d="M9 10V6a3 3 0 0 1 6 0v4" />
        </svg>
    )
}

/** Header link: the account, or signing in and coming back to this page. */
export function AccountLink() {
    const { t, signedIn, signInHref } = useRequest()
    return (
        <Link href={signedIn ? "/profile" : signInHref} className="font-semibold hover:text-white hover:underline">
            {t(signedIn ? "header.account" : "header.signIn")}
        </Link>
    )
}

/** Header button: every product in the request, whichever shop it is from. */
export function RequestButton() {
    const { t, lines } = useRequest()
    return (
        <Link href="/cart" className="inline-flex h-[50px] items-center gap-2 whitespace-nowrap rounded-full bg-ink px-4 text-[15px] font-bold text-white hover:bg-teal sm:px-6">
            <BagIcon />
            <span className="max-[479px]:sr-only">{t("header.request")}</span>
            {lines.length > 0 && (
                <span className="font-account-mono inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-amber px-1 text-xs font-medium text-ink">
                    {lines.length}
                </span>
            )}
        </Link>
    )
}

/** Quantity and "Add" on a product card. Adding again raises the quantity already in the request. */
export function AddToRequest({ productId, name, sold, stock }: { productId: string; name: string; sold: SoldFields; stock: number }) {
    const { lang, t, lines, busy, loading, setQuantity } = useRequest()
    const units = useUnits()
    const [packId, setPackId] = useState("")
    const [error, setError] = useState("")
    // Packs are counted whole, single units as their unit allows
    const pack = sold.packs.find((p) => p.id === packId) ?? null
    const decimals = pack ? 0 : sold.decimals
    const smallest = smallestQty(decimals)
    const most = pack ? Math.floor(roundQty(stock / pack.size)) : stock
    const first = pack ? 1 : (sold.minOrderQty ?? Math.min(1, stock))
    const [value, setValue] = useState(formatQty(first))
    const inRequest = lines.find((l) => l.productId === productId && (l.pack?.id ?? "") === packId)?.quantity ?? 0
    const parsed = readQty(value)
    const quantity = parsed === null ? first : Math.min(Math.max(roundUpTo(parsed, decimals), smallest), most)
    const choices = sold.packs.filter((p) => p.size <= stock)

    async function add() {
        setError("")
        const problem = await setQuantity(productId, roundQty(inRequest + quantity), pack?.id)
        if (problem) setError(problem)
        else setValue("1") // the minimum is met now, so any amount can be added
    }

    const stepClass = "w-[38px] text-xl font-semibold text-ink hover:bg-warm disabled:opacity-30"
    return (
        <div className="mt-3.5">
            {choices.length > 0 && (
                <select
                    aria-label={t("unit.buyBy")}
                    value={packId}
                    onChange={(e) => {
                        setPackId(e.target.value)
                        setValue(e.target.value ? "1" : formatQty(sold.minOrderQty ?? Math.min(1, stock)))
                        setError("")
                    }}
                    className="mb-2.5 h-11 w-full rounded-xl border-[1.5px] border-[#B9B4A4] bg-white px-3 text-[14px] font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-mint"
                >
                    <option value="">{t("unit.each", { unit: unitLabel(units, sold.unit, lang) })}</option>
                    {choices.map((p) => (
                        <option key={p.id} value={p.id}>{packText(units, p, sold.unit, lang)} · {formatAmount(p.priceTtc)} DT TTC</option>
                    ))}
                </select>
            )}
            <div className="flex items-center gap-2.5">
                <div className="inline-flex h-11 shrink-0 items-stretch overflow-hidden rounded-xl border-[1.5px] border-[#B9B4A4] bg-white focus-within:ring-2 focus-within:ring-mint">
                    <button type="button" aria-label={t("product.less")} disabled={quantity - 1 < smallest} onClick={() => setValue(formatQty(quantity - 1))} className={stepClass}>−</button>
                    <input
                        inputMode={decimals === 0 ? "numeric" : "decimal"}
                        value={value}
                        onChange={(e) => setValue(cleanQtyText(e.target.value, decimals))}
                        onBlur={() => setValue(formatQty(quantity))}
                        aria-label={t("product.quantity", { name })}
                        className={`font-account-mono ${decimals === 0 ? "w-[42px]" : "w-[62px]"} border-x-[1.5px] border-[#E3DECF] text-center text-[15px] font-medium text-ink outline-none`}
                    />
                    <button type="button" aria-label={t("product.more")} disabled={quantity >= most} onClick={() => setValue(formatQty(Math.min(quantity + 1, most)))} className={stepClass}>+</button>
                </div>
                <button
                    type="button"
                    onClick={() => void add()}
                    disabled={busy !== null || loading}
                    aria-label={t("product.addLabel", { name })}
                    className="h-11 min-w-0 flex-1 whitespace-nowrap rounded-full bg-ink px-3 text-[14.5px] font-bold text-white hover:bg-teal disabled:opacity-50"
                >
                    {busy === lineKey(productId, pack?.id) ? t("product.adding") : t("product.add")}
                </button>
            </div>
            <p aria-live="polite" className={`mt-1.5 min-h-[18px] text-[12.5px] font-semibold ${error ? "text-danger" : "text-teal"}`}>
                {error || (inRequest > 0 ? t("product.inRequest", { n: formatQty(inRequest) }) : "")}
            </p>
        </div>
    )
}

/** Compare page: puts exactly this quantity from one shop in the request, then leads to the request. */
export function OrderButton({ productId, quantity, label, main, className = "" }: { productId: string; quantity: number; label: string; main: boolean; className?: string }) {
    const { t, lines, busy, loading, setQuantity } = useRequest()
    const [error, setError] = useState("")
    const inRequest = lines.find((l) => l.productId === productId && l.pack === null)?.quantity ?? 0
    const shape = `inline-flex min-h-[50px] w-full items-center justify-center rounded-full border-[1.5px] px-6 py-2 text-center text-[15px] font-bold ${className}`
    return (
        <div className="min-w-0">
            {inRequest === quantity ? (
                <Link href="/cart" className={`${shape} border-teal bg-focus-ring text-teal hover:border-ink`}>{t("compare.inRequest", { n: formatQty(quantity) })}</Link>
            ) : (
                <button
                    type="button"
                    onClick={async () => setError((await setQuantity(productId, quantity)) ?? "")}
                    disabled={busy !== null || loading}
                    className={`${shape} border-ink disabled:opacity-50 ${main ? "bg-ink text-white hover:bg-teal" : "hover:bg-white"}`}
                >
                    {busy === lineKey(productId, null) ? t("product.adding") : label}
                </button>
            )}
            {error && <p role="alert" className="mt-1.5 text-[13px] font-semibold text-danger">{error}</p>}
        </div>
    )
}

/** The side panel: this shop's part of the request. */
export function RequestPanel({ publicShopId, shopName }: { publicShopId: string; shopName: string }) {
    const { lang, t, signedIn, signInHref, lines, loading, error, busy, setQuantity } = useRequest()
    const [problem, setProblem] = useState("")
    const units = useUnits()
    const mine = lines.filter((l) => l.shopPublicId === publicShopId)
    const [whole, decimals] = formatAmount(lineTotal(mine)).split(",")
    const mainButton = "flex h-[50px] w-full items-center justify-center rounded-full bg-ink px-6 text-[15px] font-bold text-white hover:bg-teal"

    return (
        <aside id="request" aria-label={t("cart.title")} className="w-full scroll-mt-24 rounded-3xl border border-line bg-card p-6 lg:sticky lg:top-24 lg:w-[340px] lg:shrink-0">
            <h2 className="font-account-title text-2xl font-bold tracking-[-0.01em]">{t("cart.title")}</h2>
            <p className="mt-1 text-sm text-muted">{t("cart.from", { shop: shopName })}</p>

            {!signedIn ? (
                <>
                    <p className="my-4 border-t border-line pt-4 text-[14.5px] leading-relaxed text-muted">{t("cart.signedOut")}</p>
                    <Link href={signInHref} className={mainButton}>{t("cart.signIn")}</Link>
                </>
            ) : loading ? (
                <div aria-hidden="true" className="mt-4 h-24 animate-pulse rounded-xl bg-warm" />
            ) : mine.length === 0 ? (
                <p className="mt-4 border-t border-line pt-4 text-[14.5px] leading-relaxed text-muted">{error || t("cart.empty")}</p>
            ) : (
                <>
                    <ul className="mt-3.5 max-h-[45vh] overflow-y-auto overflow-x-hidden">
                        {mine.map((l) => {
                            const name = lang === "ar" ? (l.nameAr ?? l.name) : l.name
                            return (
                                <li key={lineKey(l.productId, l.pack?.id)} className="flex items-start gap-2.5 border-t border-line py-2.5 text-[14.5px]">
                                    <span className="min-w-0 flex-1">
                                        {name}
                                        {l.pack && l.sold && <span className="block text-[12.5px] text-muted">{packText(units, l.pack, l.sold.unit, lang)}</span>}
                                        {!l.buyable && <span className="block text-[12.5px] font-semibold text-danger">{t("cart.unavailable")}</span>}
                                    </span>
                                    <span className="font-account-mono text-muted" dir="ltr">× {formatQty(l.quantity)}</span>
                                    <span className="font-account-mono min-w-[76px] whitespace-nowrap text-end" dir="ltr">{l.buyable ? formatAmount(lineAmount(l.priceTtc, l.quantity)) : "—"}</span>
                                    <button
                                        type="button"
                                        disabled={busy !== null}
                                        aria-label={t("cart.remove", { name })}
                                        onClick={async () => setProblem((await setQuantity(l.productId!, null, l.pack?.id)) ?? "")}
                                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-lg leading-none text-muted hover:bg-warm hover:text-danger disabled:opacity-40"
                                    >
                                        ×
                                    </button>
                                </li>
                            )
                        })}
                    </ul>
                    <div className="flex items-baseline justify-between border-t-2 border-ink pb-3 pt-3.5">
                        <span className="font-bold">{t("cart.total")}</span>
                        <span className="flex items-baseline gap-1.5" dir="ltr">
                            <span className="font-account-title text-[28px] font-bold tracking-[-0.02em]">
                                {whole}<span className="text-base text-muted">,{decimals}</span>
                            </span>
                            <span className="text-[13px] font-semibold text-muted">DT</span>
                            <TaxTag />
                        </span>
                    </div>
                    {problem && <p role="alert" className="mb-3 text-[13px] font-semibold text-danger">{problem}</p>}
                    <p className="mb-4 text-[13.5px] leading-relaxed text-muted">{t("cart.note")}</p>
                    <Link href="/cart" className={mainButton}>{t("cart.review")}</Link>
                    {mine.length < lines.length && <p className="mt-3 text-[13px] text-muted">{t("cart.others")}</p>}
                </>
            )}
        </aside>
    )
}

/** On a phone the panel is below the products, so a bar keeps the request one tap away. */
export function RequestBar({ publicShopId }: { publicShopId: string }) {
    const { t, lines } = useRequest()
    const mine = lines.filter((l) => l.shopPublicId === publicShopId)
    if (mine.length === 0) return null
    return (
        <a href="#request" className="fixed inset-x-3 bottom-3 z-20 flex h-14 items-center justify-between rounded-2xl bg-teal px-[18px] text-[15px] font-semibold text-white shadow-[0_8px_20px_rgba(10,42,48,0.25)] lg:hidden">
            <span>{t("cart.title")} · {mine.length}</span>
            <span className="font-account-mono" dir="ltr">{formatAmount(lineTotal(mine))} DT</span>
        </a>
    )
}

export function TaxTag() {
    return <span className="font-account-mono self-center rounded-full bg-ink px-2 py-[3px] text-[11px] font-medium tracking-[0.08em] text-white">TTC</span>
}

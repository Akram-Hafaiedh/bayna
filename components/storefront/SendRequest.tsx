"use client"
// components/storefront/SendRequest.tsx
// The body of /cart: check the items, choose pickup or delivery for each shop, give your details, send.
import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { GOVERNORATES } from "@/lib/shared/governorates"
import { formatAmount } from "@/lib/money"
import { cleanQtyText, formatQty, readQty, roundUpTo } from "@/lib/shared/quantity"
import { packText, qtyText, soldBy } from "@/lib/catalogue/units"
import { useUnits } from "@/components/units/UnitsProvider"
import { storePath } from "@/lib/catalogue/store-query"
import { feeTo, groupByShop, lineAmount, lineKey, lineProblem, requestTotals, type Fulfilment, type RequestLine, type RequestShop } from "@/lib/orders/request"
import { STORE_WIDTH } from "./width"
import { NoPhoto } from "./photo-bits"
import { TaxTag, useRequest } from "./StoreRequest"

type Initial = { name: string; phone: string; governorate: string; city: string; address: string }

const card = "rounded-3xl border border-line bg-card p-5 sm:px-7 sm:py-6"
const title = "font-account-title text-[22px] font-bold tracking-[-0.01em]"
const field = "mt-1.5 w-full rounded-[14px] border-[1.5px] border-[#B9B4A4] bg-white px-4 text-base font-semibold text-ink placeholder:font-medium placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-mint"
const label = "block min-w-0 text-[13.5px] font-bold"
const pill = "inline-flex h-[50px] items-center justify-center rounded-full border-[1.5px] border-ink px-6 text-[15px] font-bold hover:bg-white"

export default function SendRequest({ initial }: { initial: Initial }) {
    const router = useRouter()
    const { lang, t, lines, loading, error: loadError, busy, reload } = useRequest()
    const [form, setForm] = useState({ ...initial, note: "" })
    const [chosen, setChosen] = useState<Record<string, Fulfilment>>({})
    const [sending, setSending] = useState(false)
    const [error, setError] = useState("")

    const shops = groupByShop(lines)
    const governorate = form.governorate || null
    // A delivery the shop does not offer in the chosen governorate falls back to pickup
    const choice = Object.fromEntries(
        shops.map((s) => [s.publicId, chosen[s.publicId] === "DELIVERY" && feeTo(s, governorate) !== null ? "DELIVERY" : "PICKUP"] as const)
    )
    const delivering = Object.values(choice).includes("DELIVERY")
    const anyDelivers = shops.some((s) => Object.keys(s.deliveryFees).length > 0)
    const totals = requestTotals(shops, choice, governorate)
    const blocked = lines.some((l) => lineProblem(l) !== null)
    const [whole, decimals] = formatAmount(totals.total).split(",")

    const input = (key: keyof typeof form) => ({
        value: form[key],
        onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [key]: e.target.value })),
    })

    async function send(e: React.FormEvent) {
        e.preventDefault()
        if (sending || blocked || busy !== null) return
        setSending(true)
        setError("")
        try {
            const res = await fetch("/api/orders", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    buyerName: form.name,
                    buyerPhone: form.phone,
                    buyerNote: form.note || null,
                    deliveryGovernorate: delivering ? governorate : null,
                    deliveryCity: delivering ? form.city : null,
                    deliveryAddress: delivering ? form.address : null,
                    fulfilment: choice,
                }),
            })
            if (res.status === 401) return router.push("/login?next=/cart")
            const json = await res.json().catch(() => ({}))
            if (res.ok) return router.push(`/orders/${json.orderId}?sent=1`)
            setError(json.error || t("send.error"))
            // Stock or price may have changed since the page was opened: show the current state
            if (res.status === 409) await reload()
        } catch {
            setError(t("send.error"))
        }
        setSending(false)
    }

    return (
        <main className={`${STORE_WIDTH} flex flex-1 flex-col gap-7 pb-[72px] pt-8`}>
            <div>
                <h1 className="font-account-title text-[clamp(32px,4vw,48px)] font-bold leading-[1.05] tracking-[-0.03em]">{t("send.title")}</h1>
                <p className="mt-2.5 max-w-[60ch] text-[16.5px] leading-relaxed text-muted">{t(shops.length > 1 ? "send.leadMany" : "send.lead")}</p>
            </div>

            {loading ? (
                <div aria-hidden="true" className="h-72 animate-pulse rounded-3xl bg-warm" />
            ) : loadError ? (
                <p role="alert" className="rounded-2xl border border-line bg-card px-5 py-4 font-semibold text-danger">{loadError}</p>
            ) : lines.length === 0 ? (
                <div className="rounded-3xl border border-line bg-card px-6 py-14 text-center">
                    <p className="font-account-title text-xl font-bold">{t("send.empty")}</p>
                    <p className="mb-5 mt-2 text-muted">{t("send.emptyHint")}</p>
                    <Link href="/search" className={pill}>{t("send.browse")}</Link>
                </div>
            ) : (
                <form onSubmit={send} className="flex flex-col items-start gap-7 lg:flex-row">
                    <div className="flex w-full min-w-0 flex-1 flex-col gap-6">
                        {shops.map((s) => (
                            <section key={s.publicId} className={card} aria-label={s.name}>
                                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pb-4">
                                    <h2 className={title}><bdi>{s.name}</bdi></h2>
                                    <Link href={storePath(s.publicId)} className="text-[14.5px] font-bold text-teal hover:underline">{t("send.addMore")}</Link>
                                </div>
                                <ul>
                                    {s.lines.map((l) => <Item key={l.productId ? lineKey(l.productId, l.pack?.id) : l.name} line={l} />)}
                                </ul>
                            </section>
                        ))}

                        <section className={card}>
                            <h2 className={title}>{t("send.how")}</h2>
                            {anyDelivers && (
                                <label className={`${label} mt-4 sm:max-w-[320px]`}>
                                    {t("send.governorate")}
                                    <select {...input("governorate")} className={`${field} h-[50px]`}>
                                        <option value="">{t("compare.nearNone")}</option>
                                        {GOVERNORATES.map((g) => <option key={g.name} value={g.name}>{lang === "ar" ? g.nameAr : g.name}</option>)}
                                    </select>
                                </label>
                            )}
                            {shops.map((s) => (
                                <HowToGet
                                    key={s.publicId}
                                    shop={s}
                                    named={shops.length > 1}
                                    governorate={governorate}
                                    value={choice[s.publicId]}
                                    onChange={(v) => setChosen((c) => ({ ...c, [s.publicId]: v }))}
                                />
                            ))}
                            {delivering && (
                                <div className="mt-5 grid gap-4 border-t border-line pt-5 sm:grid-cols-[1fr_2fr]">
                                    <label className={label}>{t("send.city")}<input required maxLength={80} autoComplete="address-level2" {...input("city")} className={`${field} h-[50px]`} /></label>
                                    <label className={label}>{t("send.address")}<input required maxLength={300} autoComplete="street-address" {...input("address")} className={`${field} h-[50px]`} /></label>
                                </div>
                            )}
                        </section>

                        <section className={card}>
                            <h2 className={title}>{t("send.details")}</h2>
                            <div className="mt-4 grid gap-4 sm:grid-cols-2">
                                <label className={label}>{t("send.name")}<input required maxLength={120} autoComplete="name" {...input("name")} className={`${field} h-[50px]`} /></label>
                                <label className={label}>
                                    {t("send.phone")}
                                    <input required type="tel" maxLength={30} autoComplete="tel" dir="ltr" {...input("phone")} className={`${field} font-account-mono h-[50px] rtl:text-right`} />
                                    <span className="mt-1.5 block text-[13px] font-normal text-muted">{t("send.phoneHint")}</span>
                                </label>
                                <label className={`${label} sm:col-span-2`}>
                                    {t("send.note")}
                                    <textarea rows={3} maxLength={500} placeholder={t("send.notePlaceholder")} {...input("note")} className={`${field} py-3`} />
                                </label>
                            </div>
                        </section>
                    </div>

                    <aside className="flex w-full flex-col gap-5 lg:sticky lg:top-24 lg:w-[380px] lg:shrink-0">
                        <section className={card}>
                            <h2 className={title}>{t("send.summary")}</h2>
                            <dl className="mt-3 text-[15px]">
                                <Sum label={t("send.itemsHt")} value={formatAmount(totals.ht)} />
                                <Sum label={t("send.taxes")} value={formatAmount(totals.tax)} />
                                <Sum label={t(delivering ? "shop.delivery" : "shop.pickup")} value={totals.delivery === 0 ? t("shop.free") : formatAmount(totals.delivery)} />
                                <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 border-t-2 border-ink pt-3.5">
                                    <dt className="flex items-center gap-2 text-base font-extrabold">{t("cart.total")} <TaxTag /></dt>
                                    <dd dir="ltr" className="font-account-title text-[34px] font-bold tracking-[-0.02em]">
                                        {whole}<span className="text-lg tracking-normal text-muted">,{decimals}</span> <span className="text-[15px] text-muted">DT</span>
                                    </dd>
                                </div>
                            </dl>
                            {blocked && <p className="mt-4 rounded-2xl bg-[#FBEBCB] px-4 py-3 text-[14px] font-semibold text-badge-warn-text">{t("send.blocked")}</p>}
                            {error && <p role="alert" className="mt-4 text-[14px] font-semibold text-danger">{error}</p>}
                            <button type="submit" disabled={sending || blocked || busy !== null} className="mt-5 flex h-[54px] w-full items-center justify-center rounded-full bg-ink px-6 text-base font-bold text-white hover:bg-teal disabled:opacity-50">
                                {t(sending ? "send.sending" : "send.submit")}
                            </button>
                            <p className="mt-3.5 text-[13.5px] leading-relaxed text-muted">{t("send.payment")}</p>
                        </section>

                        <section className={card}>
                            <h2 className="font-account-title text-lg font-bold">{t("send.next")}</h2>
                            <ol className="mt-4 flex flex-col gap-4">
                                {[1, 2, 3].map((n) => (
                                    <li key={n} className="flex gap-3">
                                        <span aria-hidden="true" className="font-account-title flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-[#E8E4D8] text-[13px] font-bold">{n}</span>
                                        <p className="text-[15px] font-bold">{t(`send.next${n}`)}<span className="block text-sm font-normal text-muted">{t(`send.next${n}Text`)}</span></p>
                                    </li>
                                ))}
                            </ol>
                        </section>
                    </aside>
                </form>
            )}
        </main>
    )
}

function Sum({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex justify-between gap-4 py-1.5">
            <dt className="text-muted">{label}</dt>
            <dd className="font-account-mono"><bdi>{value}</bdi></dd>
        </div>
    )
}

function Item({ line: l }: { line: RequestLine }) {
    const { lang, t, busy, setQuantity } = useRequest()
    const units = useUnits()
    const [typed, setTyped] = useState<string | null>(null)
    const [error, setError] = useState("")
    const name = lang === "ar" ? (l.nameAr ?? l.name) : l.name
    const problem = lineProblem(l)
    const locked = busy !== null

    async function change(quantity: number | null) {
        setTyped(null)
        if (!l.productId || quantity === l.quantity) return
        setError((await setQuantity(l.productId, quantity, l.pack?.id)) ?? "")
    }
    // Keeps what is typed between the shop's minimum and its stock
    const fit = (n: number) => Math.min(Math.max(roundUpTo(n, l.decimals), l.min), Math.max(l.stock, l.min))
    const amount = (n: number) => (l.sold && !l.pack ? qtyText(units, n, l.sold.unit, lang) : formatQty(n))
    const step = "w-10 text-xl font-semibold hover:bg-warm disabled:opacity-30"

    return (
        <li className="flex flex-wrap items-center gap-x-[18px] gap-y-3 border-t border-line py-[18px] last:pb-1">
            <div className="aspect-[3/2] w-[84px] shrink-0 overflow-hidden rounded-[14px] border border-line">
                {l.image ? (
                    // eslint-disable-next-line @next/next/no-img-element -- shop photos can come from any host
                    <img src={l.image} alt="" className="h-full w-full object-cover" />
                ) : (
                    <NoPhoto />
                )}
            </div>
            <div className="min-w-0 flex-[1_1_180px]">
                <p className="font-account-title text-lg font-bold leading-tight">{name}</p>
                {l.priceTtc !== null && (
                    <p className="mt-1 text-[13.5px] text-muted">
                        <bdi className="font-account-mono">{formatAmount(l.priceTtc)} DT TTC</bdi> {l.sold && t("product.per", { unit: l.pack ? packText(units, l.pack, l.sold.unit, lang) : soldBy(units, l.sold, lang, t) })}
                    </p>
                )}
                {problem && (
                    <p className="mt-1 text-[13.5px] font-semibold text-danger">
                        {problem === "gone" ? t(`send.gone.${l.unavailableReason ?? "unavailable"}`) : problem === "stock" ? t("compare.onlyStock", { n: amount(l.stock) }) : t("product.min", { n: amount(l.min) })}
                    </p>
                )}
                {error && <p role="alert" className="mt-1 text-[13.5px] font-semibold text-danger">{error}</p>}
            </div>
            {l.buyable && (
                <div className="inline-flex h-11 shrink-0 items-stretch overflow-hidden rounded-xl border-[1.5px] border-[#B9B4A4] bg-white focus-within:ring-2 focus-within:ring-mint">
                    <button type="button" aria-label={t("product.less")} disabled={locked || l.quantity <= l.min} onClick={() => void change(fit(l.quantity - 1))} className={step}>−</button>
                    <input
                        inputMode={l.decimals === 0 ? "numeric" : "decimal"}
                        aria-label={t("product.quantity", { name })}
                        value={typed ?? formatQty(l.quantity)}
                        disabled={locked}
                        onChange={(e) => setTyped(cleanQtyText(e.target.value, l.decimals))}
                        onBlur={() => typed !== null && void change(fit(readQty(typed) ?? l.quantity))}
                        onKeyDown={(e) => {
                            if (e.key === "Enter") {
                                e.preventDefault() // Enter sets the quantity; it does not send the request
                                e.currentTarget.blur()
                            }
                        }}
                        className="font-account-mono w-[58px] border-x-[1.5px] border-[#E3DECF] text-center text-[15px] font-medium outline-none"
                    />
                    <button type="button" aria-label={t("product.more")} disabled={locked || l.quantity >= l.stock} onClick={() => void change(fit(l.quantity + 1))} className={step}>+</button>
                </div>
            )}
            <p dir="ltr" className="font-account-title ms-auto min-w-[120px] whitespace-nowrap text-end text-xl font-bold rtl:text-left">
                {l.buyable ? <>{formatAmount(lineAmount(l.priceTtc, l.quantity))} <span className="text-[13px] text-muted">DT</span></> : "—"}
            </p>
            <button type="button" aria-label={t("cart.remove", { name })} disabled={locked} onClick={() => void change(null)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-2xl leading-none text-muted hover:bg-warm hover:text-danger disabled:opacity-40">×</button>
        </li>
    )
}

function HowToGet({ shop, named, governorate, value, onChange }: {
    shop: RequestShop
    /** More than one shop: say which one this is about */
    named: boolean
    governorate: string | null
    value: Fulfilment
    onChange: (v: Fulfilment) => void
}) {
    const { lang, t } = useRequest()
    const fee = feeTo(shop, governorate)
    const delivers = Object.keys(shop.deliveryFees).length > 0
    const g = GOVERNORATES.find((x) => x.name === governorate)
    const place = g ? (lang === "ar" ? g.nameAr : g.name) : ""
    const about = !delivers
        ? t("send.pickupOnly")
        : governorate === null
          ? t("send.chooseGovernorate")
          : fee === null
            ? t("search.noDelivery", { place })
            : fee === 0
              ? t("shop.free")
              : `${formatAmount(fee)} DT`
    const box = (on: boolean, off = false) =>
        `flex flex-[1_1_240px] gap-3 rounded-[18px] border-2 px-4 py-3.5 ${on ? "border-teal bg-white" : "border-line"} ${off ? "text-muted" : "cursor-pointer hover:border-teal"}`

    return (
        <fieldset className="mt-5">
            <legend className={named ? "mb-2.5 text-[15px] font-bold" : "sr-only"}>{named ? <bdi>{shop.name}</bdi> : t("send.how")}</legend>
            <div className="flex flex-wrap gap-3.5">
                <label className={box(value === "PICKUP")}>
                    <input type="radio" name={`how-${shop.publicId}`} checked={value === "PICKUP"} onChange={() => onChange("PICKUP")} className="mt-1 h-[18px] w-[18px] shrink-0 accent-teal" />
                    <span className="text-base font-bold">{t("send.pickup")}<span className="block text-sm font-normal text-muted"><bdi>{shop.pickupAddress ?? shop.name}</bdi></span></span>
                </label>
                <label className={box(value === "DELIVERY", fee === null)}>
                    <input type="radio" name={`how-${shop.publicId}`} disabled={fee === null} checked={value === "DELIVERY"} onChange={() => onChange("DELIVERY")} className="mt-1 h-[18px] w-[18px] shrink-0 accent-teal" />
                    <span className="text-base font-bold">{t("shop.delivery")}<span className="block text-sm font-normal text-muted"><bdi>{about}</bdi></span></span>
                </label>
            </div>
        </fieldset>
    )
}

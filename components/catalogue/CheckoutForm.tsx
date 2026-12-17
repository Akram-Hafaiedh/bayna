"use client"
// components/catalogue/CheckoutForm.tsx
// Turns the cart into an order: who the buyer is, where delivery goes, and pickup vs delivery per shop.
import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useSession } from "next-auth/react"
import { GOVERNORATES, findGovernorate } from "@/lib/shared/governorates"
import { UNIT_LABELS } from "@/lib/catalogue/units"
import type { Unit } from "@/app/generated/prisma/enums"

type Line = {
    productId: string | null
    name: string
    nameAr: string | null
    unit: string | null
    shopName: string | null
    shopPublicId: string | null
    offersDelivery: boolean
    deliveryGovernorates: string[]
    deliveryFee: number | null
    priceTtc: number | null
    quantity: number
    buyable: boolean
    stock: number
}

type Shop = { publicId: string; name: string; lines: Line[]; offersDelivery: boolean; deliveryGovernorates: string[]; deliveryFee: number | null }

const input =
    "h-11 w-full rounded-lg border border-zinc-300 bg-white px-3.5 text-[15px] text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-900"
const label = "block text-sm font-medium text-zinc-700"

export default function CheckoutForm() {
    const router = useRouter()
    const { data: session } = useSession()
    const [shops, setShops] = useState<Shop[] | null>(null)
    const [error, setError] = useState("")
    const [loadError, setLoadError] = useState("")

    const [name, setName] = useState("")
    const [phone, setPhone] = useState("")
    const [note, setNote] = useState("")
    const [gov, setGov] = useState("")
    const [address, setAddress] = useState("")
    const [city, setCity] = useState("")
    const [fulfilment, setFulfilment] = useState<Record<string, "PICKUP" | "DELIVERY">>({})
    const [sending, setSending] = useState(false)

    useEffect(() => {
        fetch("/api/cart", { cache: "no-store" })
            .then(async (res) => {
                if (res.status === 401) {
                    router.push("/login?next=/checkout")
                    return
                }
                const json = await res.json()
                if (!res.ok) {
                    setLoadError(json.error || "Could not load the cart")
                    return
                }
                const lines: Line[] = json.lines ?? []
                const map = new Map<string, Shop>()
                for (const l of lines) {
                    const key = l.shopPublicId ?? l.shopName ?? "?"
                    const g =
                        map.get(key) ??
                        ({
                            publicId: l.shopPublicId ?? "",
                            name: l.shopName ?? "Shop",
                            lines: [],
                            offersDelivery: l.offersDelivery,
                            deliveryGovernorates: l.deliveryGovernorates,
                            deliveryFee: l.deliveryFee,
                        } satisfies Shop)
                    g.lines.push(l)
                    map.set(key, g)
                }
                setShops([...map.values()])
            })
            .catch(() => setLoadError("Could not load the cart"))
    }, [router])

    useEffect(() => {
        if (session?.user?.name && !name) setName(session.user.name)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [session])

    const govName = gov ? findGovernorate(gov)?.name ?? null : null
    const anyDelivery = shops?.some((s) => fulfilment[s.publicId] === "DELIVERY") ?? false

    const totals = useMemo(() => {
        let goods = 0
        let fees = 0
        for (const s of shops ?? []) {
            const sub = s.lines.reduce((sum, l) => sum + (l.priceTtc ?? 0) * l.quantity, 0)
            goods += sub
            if (fulfilment[s.publicId] === "DELIVERY") fees += s.deliveryFee ?? 0
        }
        return { goods, fees, total: goods + fees }
    }, [shops, fulfilment])

    function deliversTo(s: Shop) {
        return s.offersDelivery && govName != null && s.deliveryGovernorates.includes(govName)
    }

    async function submit(e: React.FormEvent) {
        e.preventDefault()
        if (!shops || sending) return
        setError("")
        setSending(true)
        try {
            const res = await fetch("/api/orders", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    buyerName: name,
                    buyerPhone: phone,
                    buyerNote: note || null,
                    deliveryGovernorate: anyDelivery ? govName : null,
                    deliveryAddress: anyDelivery ? address : null,
                    deliveryCity: anyDelivery ? city : null,
                    fulfilment,
                }),
            })
            const json = await res.json().catch(() => ({}))
            if (!res.ok) {
                setError(json.error || "Could not place the order")
                setSending(false)
                return
            }
            router.push(`/orders/${json.orderId}`)
        } catch {
            setError("Could not place the order")
            setSending(false)
        }
    }

    if (loadError) return <div className="rounded-lg bg-red-50 border border-red-100 px-3.5 py-2.5 text-sm text-red-600">{loadError}</div>
    if (!shops) return <p className="text-sm text-zinc-500">Loading...</p>
    if (shops.length === 0)
        return (
            <div className="rounded-xl border border-zinc-200 bg-white p-10 text-center">
                <p className="text-sm text-zinc-500">Your cart is empty.</p>
                <Link href="/search" className="mt-4 inline-block rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800">
                    Browse products
                </Link>
            </div>
        )

    const unbuyable = shops.some((s) => s.lines.some((l) => !l.buyable))

    return (
        <form onSubmit={submit} className="space-y-6">
            <section className="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
                <h2 className="text-base font-semibold text-zinc-900">Your details</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                        <label className={label} htmlFor="name">Full name <span className="text-red-500">*</span></label>
                        <input id="name" required className={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
                    </div>
                    <div className="space-y-1.5">
                        <label className={label} htmlFor="phone">Phone <span className="text-red-500">*</span></label>
                        <input id="phone" required type="tel" className={input} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+216 20 123 456" />
                    </div>
                </div>
                <div className="space-y-1.5">
                    <label className={label} htmlFor="note">Note for the shops <span className="text-zinc-400 font-normal">(optional)</span></label>
                    <textarea id="note" rows={2} maxLength={500} className={`${input} h-auto py-2.5 resize-none`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything the shops should know" />
                </div>
            </section>

            <section className="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
                <h2 className="text-base font-semibold text-zinc-900">Delivery</h2>
                <p className="text-sm text-zinc-500">
                    Pick up at each shop, or have it delivered — only shops that deliver to your governorate can bring it to you.
                </p>
                <div className="space-y-1.5">
                    <label className={label} htmlFor="gov">Your governorate</label>
                    <select id="gov" className={input} value={gov} onChange={(e) => setGov(e.target.value)}>
                        <option value="">Choose…</option>
                        {GOVERNORATES.map((g) => (
                            <option key={g.name} value={g.name}>{g.name}</option>
                        ))}
                    </select>
                </div>
                {anyDelivery && (
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                            <label className={label} htmlFor="city">City <span className="text-red-500">*</span></label>
                            <input id="city" required={anyDelivery} className={input} value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Sousse" />
                        </div>
                        <div className="space-y-1.5 sm:col-span-2">
                            <label className={label} htmlFor="address">Delivery address <span className="text-red-500">*</span></label>
                            <input id="address" required={anyDelivery} className={input} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street, building, landmark" />
                        </div>
                    </div>
                )}
            </section>

            {shops.map((s) => {
                const sub = s.lines.reduce((sum, l) => sum + (l.priceTtc ?? 0) * l.quantity, 0)
                const choice = fulfilment[s.publicId] ?? "PICKUP"
                const canDeliver = deliversTo(s)
                return (
                    <section key={s.publicId || s.name} className="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
                        <div className="flex items-center justify-between">
                            <h2 className="text-base font-semibold text-zinc-900">{s.name}</h2>
                            <span className="text-sm text-zinc-600">{sub.toFixed(3)} TND</span>
                        </div>
                        <ul className="divide-y divide-zinc-100 text-sm">
                            {s.lines.map((l) => (
                                <li key={l.productId ?? l.name} className="flex justify-between py-2">
                                    <span className="text-zinc-700">
                                        {l.nameAr ?? l.name} <span className="text-zinc-400">× {l.quantity}</span>
                                    </span>
                                    <span className="text-zinc-900">{((l.priceTtc ?? 0) * l.quantity).toFixed(3)} TND</span>
                                </li>
                            ))}
                        </ul>
                        <div className="flex flex-wrap gap-4 border-t border-zinc-100 pt-4 text-sm">
                            <label className="flex items-center gap-2">
                                <input
                                    type="radio"
                                    name={`f-${s.publicId}`}
                                    checked={choice === "PICKUP"}
                                    onChange={() => setFulfilment((f) => ({ ...f, [s.publicId]: "PICKUP" }))}
                                />
                                Pickup at the shop
                            </label>
                            {s.offersDelivery ? (
                                <label className={`flex items-center gap-2 ${canDeliver ? "" : "text-zinc-400"}`}>
                                    <input
                                        type="radio"
                                        name={`f-${s.publicId}`}
                                        disabled={!canDeliver}
                                        checked={choice === "DELIVERY"}
                                        onChange={() => setFulfilment((f) => ({ ...f, [s.publicId]: "DELIVERY" }))}
                                    />
                                    Delivery{s.deliveryFee != null && s.deliveryFee > 0 ? ` (+${s.deliveryFee.toFixed(3)} TND)` : " (free)"}
                                    {!canDeliver && govName && <span className="text-xs">— not to {govName}</span>}
                                </label>
                            ) : (
                                <span className="text-zinc-400">Pickup only</span>
                            )}
                        </div>
                    </section>
                )
            })}

            <section className="rounded-xl border border-zinc-200 bg-white p-6">
                <dl className="space-y-2 text-sm">
                    <div className="flex justify-between"><dt className="text-zinc-500">Goods</dt><dd>{totals.goods.toFixed(3)} TND</dd></div>
                    <div className="flex justify-between"><dt className="text-zinc-500">Delivery fees</dt><dd>{totals.fees.toFixed(3)} TND</dd></div>
                    <div className="flex justify-between border-t border-zinc-100 pt-2 text-base font-semibold"><dt>Total</dt><dd>{totals.total.toFixed(3)} TND</dd></div>
                </dl>
                <p className="mt-3 text-xs text-zinc-500">Taxes are included in the prices. Payment is cash on pickup or on delivery.</p>
            </section>

            {unbuyable && <div className="rounded-lg bg-amber-50 border border-amber-100 px-3.5 py-2.5 text-sm text-amber-800">Some items in your cart can no longer be ordered — remove them before checkout.</div>}
            {error && <div className="rounded-lg bg-red-50 border border-red-100 px-3.5 py-2.5 text-sm text-red-600">{error}</div>}

            <button
                type="submit"
                disabled={sending || unbuyable}
                className="h-12 w-full rounded-lg bg-zinc-900 text-[15px] font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
            >
                {sending ? "Placing order..." : "Place order"}
            </button>
        </form>
    )
}

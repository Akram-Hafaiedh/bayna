// components/storefront/StoreHero.tsx
// The teal band at the top of a shop's public page: who the shop is, how to reach it, pickup and delivery.
import type { AuthLocale } from "@/lib/i18n/auth"
import { storefrontT } from "@/lib/i18n/storefront"
import type { Store } from "@/lib/catalogue/store"
import { whatsappNumber } from "@/lib/catalogue/store-query"
import { GOVERNORATES } from "@/lib/shared/governorates"
import { formatAmount } from "@/lib/money"
import { STORE_WIDTH } from "./StoreFrame"

function initials(name: string): string {
    const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
    return words.slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "B"
}

export default function StoreHero({ store, lang }: { store: Store; lang: AuthLocale }) {
    const t = (key: string, vars?: Record<string, string | number>) => storefrontT(lang, key, vars)
    const place = [...new Set([store.address, store.city, store.governorate].filter(Boolean))].join(", ")
    const destination = store.latitude !== null && store.longitude !== null ? `${store.latitude},${store.longitude}` : `${store.name}, ${place}`
    const wa = store.whatsapp ? whatsappNumber(store.whatsapp) : null
    const outline = "inline-flex h-12 items-center rounded-full border-[1.5px] border-white/55 px-[18px] text-[14.5px] font-bold text-white hover:bg-white/10"
    const zones = GOVERNORATES.filter((g) => Object.hasOwn(store.deliveryFees, g.name)).map((g) => ({ name: lang === "ar" ? g.nameAr : g.name, fee: store.deliveryFees[g.name] }))
    const fees = zones.map((z) => z.fee)
    const cheapest = Math.min(...fees)
    const dearest = Math.max(...fees)
    const money = (fee: number) => (fee === 0 ? t("shop.free") : <span className="font-account-mono" dir="ltr">{formatAmount(fee)} DT</span>)

    return (
        <section className="relative overflow-hidden bg-teal text-white">
            <svg aria-hidden="true" width="520" height="260" viewBox="0 0 520 260" className="absolute -end-10 -top-5 hidden opacity-90 md:block">
                <clipPath id="store-hero-overlap"><circle cx="360" cy="150" r="105" /></clipPath>
                <rect x="250" y="20" width="110" height="230" rx="55" fill="#0A2A30" />
                <circle cx="360" cy="150" r="105" fill="#0A6068" />
                <rect x="250" y="20" width="110" height="230" rx="55" fill="#E9A23B" clipPath="url(#store-hero-overlap)" opacity=".9" />
            </svg>
            <div className={`${STORE_WIDTH} relative flex flex-wrap items-center gap-x-7 gap-y-5 py-9`}>
                <div aria-hidden="true" className="font-account-title flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-[22px] border-4 border-white/25 bg-amber text-[26px] font-bold text-ink md:h-[104px] md:w-[104px] md:rounded-[30px] md:text-[38px]">
                    {initials(store.name)}
                </div>
                <div className="min-w-0 flex-[1_1_260px] md:flex-[1_1_420px]">
                    <span className="inline-block rounded-full bg-white/15 px-3.5 py-1 text-[13px] font-bold">{t("shop.approved")}</span>
                    <h1 className="font-account-title mt-3 text-[clamp(30px,4.4vw,56px)] font-bold leading-none tracking-[-0.03em]">{store.name}</h1>
                    <p className="mt-3 text-base text-[#CFE4E3]">{place}</p>
                    {store.description && <p className="mt-2 max-w-[62ch] whitespace-pre-line text-[15px] leading-relaxed text-[#CFE4E3]">{store.description}</p>}
                    <div className="mt-5 flex flex-wrap gap-2.5">
                        {store.phone && (
                            <a href={`tel:${store.phone.replace(/[^\d+]/g, "")}`} className="inline-flex h-12 items-center rounded-full bg-white px-[18px] text-[14.5px] font-bold text-ink hover:bg-warm">
                                {t("shop.call")}
                            </a>
                        )}
                        {wa && <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className={outline}>{t("shop.whatsapp")}</a>}
                        <a href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`} target="_blank" rel="noopener noreferrer" className={outline}>
                            {t("shop.directions")}
                        </a>
                    </div>
                </div>
                <dl className="grid w-full grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 rounded-[20px] bg-[#0A2A30]/75 px-[22px] py-[18px] text-sm sm:w-auto sm:max-w-[340px]">
                    <dt className="text-[#9DC9CB]">{t("shop.pickup")}</dt>
                    <dd>{store.city}</dd>
                    <dt className="text-[#9DC9CB]">{t("shop.delivery")}</dt>
                    <dd>{zones.length === 0 ? t("shop.pickupOnly") : zones.length <= 3 ? zones.map((z) => z.name).join(", ") : t("shop.governorates", { n: zones.length })}</dd>
                    {zones.length > 0 && (
                        <>
                            <dt className="text-[#9DC9CB]">{t("shop.deliveryFee")}</dt>
                            <dd>
                                {cheapest === dearest ? (
                                    money(cheapest)
                                ) : (
                                    <details>
                                        <summary className="cursor-pointer underline decoration-dotted underline-offset-4">
                                            {money(cheapest)} – {money(dearest)}
                                        </summary>
                                        <ul className="mt-2 max-h-44 space-y-1 overflow-y-auto pe-2">
                                            {zones.map((z) => (
                                                <li key={z.name} className="flex justify-between gap-4">
                                                    <span>{z.name}</span>
                                                    {money(z.fee)}
                                                </li>
                                            ))}
                                        </ul>
                                    </details>
                                )}
                            </dd>
                        </>
                    )}
                </dl>
            </div>
        </section>
    )
}

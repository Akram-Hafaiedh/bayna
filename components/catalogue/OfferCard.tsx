// components/catalogue/OfferCard.tsx
// One shop's offer for a product, on the search results and the comparison page. Server component:
// it only renders what the query computed (price, distance, landed cost, delivery options).
import Link from "next/link"
import type { PublicOffer } from "@/lib/catalogue/public-catalogue"
import { UNIT_LABELS } from "@/lib/catalogue/units"
import AddToCart from "./AddToCart"

export const tnd = (n: number) => `${n.toFixed(3)} TND`

function km(n: number) {
    return n >= 10 ? `${Math.round(n)} km` : `${n.toFixed(1)} km`
}

export default function OfferCard({ offer }: { offer: PublicOffer }) {
    const out = offer.stock <= 0
    const review = offer.needsPriceReview
    const canOrder = !out && !review
    const unit = UNIT_LABELS[offer.unit as keyof typeof UNIT_LABELS] ?? offer.unit

    return (
        <article className="rounded-xl border border-zinc-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                    <h3 className="text-[15px] font-semibold text-zinc-900">
                        {offer.catalogItem ? (
                            <Link href={`/compare/${offer.catalogItem.slug}`} className="hover:underline">
                                {offer.name}
                            </Link>
                        ) : (
                            offer.name
                        )}
                    </h3>
                    <p className="mt-0.5 text-sm text-zinc-500">
                        {[offer.brand, offer.category?.name].filter(Boolean).join(" · ")}
                        {offer.shop.governorate ? ` · ${offer.shop.city}, ${offer.shop.governorate}` : ` · ${offer.shop.city}`}
                    </p>
                </div>
                <div className="text-right">
                    <p className="text-lg font-semibold text-zinc-900">{tnd(offer.cost.price)}</p>
                    <p className="text-xs text-zinc-500">per {unit}</p>
                </div>
            </div>

            <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
                <div className="rounded-lg bg-zinc-50 px-3 py-2">
                    <p className="text-xs font-medium text-zinc-500">Pickup at {offer.shop.name}</p>
                    <p className="mt-0.5 text-zinc-800">
                        {offer.shop.distanceKm != null ? (
                            <>
                                ~{km(offer.shop.distanceKm)} away · est. travel {tnd(offer.cost.travel)} →{" "}
                                <span className="font-medium">{tnd(offer.cost.pickupTotal)}</span> landed
                            </>
                        ) : (
                            <>Price only — set your governorate to see travel cost</>
                        )}
                    </p>
                </div>
                <div className="rounded-lg bg-zinc-50 px-3 py-2">
                    {offer.shop.offersDelivery ? (
                        <>
                            <p className="text-xs font-medium text-zinc-500">Delivery{offer.shop.deliveryFee != null && Number(offer.shop.deliveryFee) > 0 ? ` (+${tnd(Number(offer.shop.deliveryFee))})` : " (free)"}</p>
                            <p className="mt-0.5 text-zinc-800">
                                {offer.shop.deliversToGovernorate === false ? (
                                    <span className="text-amber-700">Does not deliver to your governorate</span>
                                ) : offer.cost.deliveryTotal != null ? (
                                    <>→ <span className="font-medium">{tnd(offer.cost.deliveryTotal)}</span> landed</>
                                ) : (
                                    "Set your governorate to check"
                                )}
                            </p>
                        </>
                    ) : (
                        <p className="text-xs font-medium text-zinc-500">Pickup only</p>
                    )}
                </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-zinc-500">
                    {out && <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-zinc-600">Out of stock</span>}
                    {review && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-700">Price being confirmed</span>}
                    {offer.minOrderQty != null && offer.minOrderQty > 1 && <span>Min. {offer.minOrderQty}</span>}
                </div>
                {canOrder ? (
                    <AddToCart productId={offer.publicProductId} />
                ) : (
                    <span className="text-xs text-zinc-400">{out ? "Not available" : "Unavailable until the price is confirmed"}</span>
                )}
            </div>
        </article>
    )
}

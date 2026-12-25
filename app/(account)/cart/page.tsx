// app/(account)/cart/page.tsx
import type { Metadata } from "next"
import CartView from "@/components/catalogue/CartView"
import { getAuthLocale } from "@/lib/i18n/server-locale"
import { accountT } from "@/lib/i18n/account"

export const metadata: Metadata = { title: "Cart" }

export default async function CartPage() {
    const lang = await getAuthLocale()
    const t = (key: string) => accountT(lang, key)
    return (
        <div className="mx-auto w-full max-w-[900px]">
            <h1 className="font-account-title text-[36px] font-extrabold leading-[1.05] tracking-[-0.03em] text-[#0A2A30]">{t("cart.title")}</h1>
            <p className="mb-[22px] mt-2.5 max-w-[60ch] text-base leading-[1.55] text-[#5B6D6B]">{t("cart.subtitle")}</p>
            <div className="mt-6">
                <CartView />
            </div>
        </div>
    )
}

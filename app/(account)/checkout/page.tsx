// app/(account)/checkout/page.tsx
import type { Metadata } from "next"
import CheckoutForm from "@/components/catalogue/CheckoutForm"
import { getAuthLocale } from "@/lib/i18n/server-locale"
import { accountT } from "@/lib/i18n/account"

export const metadata: Metadata = { title: "Checkout" }

export default async function CheckoutPage() {
    const lang = await getAuthLocale()
    const t = (key: string) => accountT(lang, key)
    return (
        <div className="max-w-3xl">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">{t("checkout.title")}</h1>
            <p className="mt-1 text-sm text-zinc-500">
                {t("checkout.subtitle")}
            </p>
            <div className="mt-6">
                <CheckoutForm />
            </div>
        </div>
    )
}

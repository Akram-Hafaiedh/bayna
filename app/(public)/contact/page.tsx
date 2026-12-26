import { Suspense } from "react"
import type { Metadata } from "next"
import { connection } from "next/server"
import { auth } from "@/auth"
import { SITE } from "@/lib/shared/site"
import ContactForm from "@/components/contact/ContactForm"
import RichText from "@/components/RichText"
import type { AuthLocale } from "@/lib/i18n/auth"
import { publicT } from "@/lib/i18n/public-pages"
import { getAuthLocale } from "@/lib/i18n/server-locale"
import { INVITE_TTL_DAYS } from "@/lib/access/invite-token"

export async function generateMetadata(): Promise<Metadata> {
    const lang = await getAuthLocale()
    return { title: publicT(lang, "contact.title"), description: publicT(lang, "contact.metaDescription") }
}

const NUMBERS = [1, 2, 3, 4, 5, 6]

async function FormWithDetails({ lang }: { lang: AuthLocale }) {
    await connection()
    const session = await auth()
    return <ContactForm lang={lang} defaultName={session?.user?.name ?? ""} defaultEmail={session?.user?.email ?? ""} />
}

export default async function ContactPage() {
    const lang = await getAuthLocale()
    const t = (key: string, vars?: Record<string, string | number>) => publicT(lang, key, vars)
    return (
        <div className="mx-auto max-w-5xl px-[18px] py-12 text-ink sm:px-6 sm:py-16">
            <header className="max-w-2xl">
                <h1 className="text-3xl font-account-title font-bold tracking-tight text-ink sm:text-4xl">{t("contact.title")}</h1>
                <p className="mt-4 text-base leading-relaxed text-muted">
                    {t("contact.intro")}
                </p>
            </header>

            <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_280px]">
                <Suspense fallback={<div className="h-[34rem] animate-pulse rounded-2xl bg-warm" />}>
                    <FormWithDetails lang={lang} />
                </Suspense>

                <aside className="space-y-4 text-sm text-muted">
                    <div className="rounded-2xl border border-line bg-card p-5">
                        <h2 className="text-sm font-semibold text-ink">{t("contact.before")}</h2>
                        <p className="mt-2 leading-relaxed">{t("contact.beforeText")}</p>
                    </div>
                    {SITE.contactEmail && (
                        <div className="rounded-2xl border border-line bg-card p-5">
                            <h2 className="text-sm font-semibold text-ink">{t("contact.preferEmail")}</h2>
                            <a href={`mailto:${SITE.contactEmail}`} className="mt-2 inline-block break-all font-medium text-ink underline underline-offset-2">{SITE.contactEmail}</a>
                        </div>
                    )}
                    {(SITE.companyName || SITE.companyAddress) && (
                        <p className="px-1 text-xs leading-relaxed text-muted">
                            {t("contact.runBy", { company: [SITE.companyName ?? t("contact.team"), SITE.companyAddress].filter(Boolean).join(", ") })}
                        </p>
                    )}
                </aside>
            </div>

            <section className="mt-10">
                <h2 className="text-xl font-account-title font-bold tracking-tight text-ink">{t("contact.common")}</h2>
                <div className="mt-5 divide-y divide-line rounded-2xl border border-line bg-card">
                    {NUMBERS.map((n) => (
                        <details key={n} className="group px-6 py-4">
                            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-medium text-ink">
                                {t(`contact.q${n}`)}
                                <span aria-hidden="true" className="text-xl leading-none text-muted transition group-open:rotate-45">+</span>
                            </summary>
                            <p className="mt-3 text-sm leading-relaxed text-muted"><RichText text={t(`contact.a${n}`, { days: INVITE_TTL_DAYS })} /></p>
                        </details>
                    ))}
                </div>
            </section>
        </div>
    )
}

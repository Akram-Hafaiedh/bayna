import { Suspense } from "react"
import Link from "next/link"
import { publicT } from "@/lib/i18n/public-pages"
import { getAuthLocale } from "@/lib/i18n/server-locale"
import { LEGAL_VERSION, SITE, formatLegalDate, missingSiteDetails } from "@/lib/shared/site"
import type { LegalSection } from "@/lib/shared/legal"

/** Legal texts are not translated until a lawyer has read the translation; readers in another language are told so. */
async function EnglishOnly() {
    const lang = await getAuthLocale()
    if (lang === "en") return null
    return (
        <p lang={lang} dir={lang === "ar" ? "rtl" : "ltr"} className="mb-8 rounded-2xl border border-line bg-card px-5 py-3.5 text-[15px] text-ink">
            {publicT(lang, "legal.englishOnly")}
        </p>
    )
}

// One legal document (Terms or Privacy): title, date, a contents list on wide screens, then the sections.
// Text colours are set on purpose: the app's default text turns light in dark mode and these cards are white.
export default function LegalDoc({
    title,
    intro,
    sections,
    other,
}: {
    title: string
    intro: string
    sections: LegalSection[]
    other: { href: string; label: string }
}) {
    // Only the team sees this, and only while building: a reminder of the company details still to fill in
    const missing = process.env.NODE_ENV !== "production" ? missingSiteDetails() : []

    return (
        <div lang="en" dir="ltr" className="mx-auto max-w-5xl px-[18px] py-12 sm:px-6 sm:py-16 text-ink">
            {missing.length > 0 && (
                <p className="mb-8 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                    Draft for the team: set {missing.join(", ")} before launch, and have a lawyer read this page. This note is not shown in production.
                </p>
            )}
            <Suspense fallback={null}>
                <EnglishOnly />
            </Suspense>
            <header className="max-w-2xl">
                <h1 className="text-3xl font-account-title font-bold tracking-tight text-ink sm:text-4xl">{title}</h1>
                <p className="mt-3 text-sm text-muted">Last updated {formatLegalDate(LEGAL_VERSION)}</p>
                <p className="mt-5 text-base leading-relaxed text-muted">{intro}</p>
            </header>

            <div className="mt-10 grid gap-10 lg:grid-cols-[14rem_1fr]">
                <nav aria-label="Contents" className="hidden lg:block">
                    <ol className="sticky top-24 space-y-2 text-sm">
                        {sections.map((s, i) => (
                            <li key={s.id}>
                                <a href={`#${s.id}`} className="text-muted transition hover:text-ink">
                                    <span className="mr-2 tabular-nums text-muted">{i + 1}.</span>
                                    {s.title}
                                </a>
                            </li>
                        ))}
                    </ol>
                </nav>

                <article className="space-y-10 rounded-2xl border border-line bg-card p-6 sm:p-9">
                    {sections.map((s, i) => (
                        <section key={s.id} id={s.id} className="scroll-mt-24">
                            <h2 className="text-xl font-account-title font-bold tracking-tight text-ink">
                                <span className="mr-2 tabular-nums text-muted">{i + 1}.</span>
                                {s.title}
                            </h2>
                            <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-muted">
                                {s.paragraphs?.map((p) => <p key={p}>{p}</p>)}
                                {s.list && (
                                    <ul className="list-disc space-y-2 pl-5 marker:text-muted">
                                        {s.list.map((item) => <li key={item}>{item}</li>)}
                                    </ul>
                                )}
                                {s.after?.map((p) => <p key={p}>{p}</p>)}
                            </div>
                        </section>
                    ))}
                    <p className="border-t border-line pt-6 text-sm text-muted">
                        Read also: <Link href={other.href} className="font-medium text-ink underline underline-offset-2">{other.label}</Link>.
                        {" "}Questions? <Link href="/contact" className="font-medium text-ink underline underline-offset-2">Contact {SITE.name}</Link>.
                    </p>
                </article>
            </div>
        </div>
    )
}

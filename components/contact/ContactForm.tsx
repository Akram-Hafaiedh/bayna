"use client"

// The form on the Contact page. A hidden field ("website") catches robots; people never see or fill it.
import { useState } from "react"
import RichText from "@/components/RichText"
import type { AuthLocale } from "@/lib/i18n/auth"
import { publicT } from "@/lib/i18n/public-pages"
import { CONTACT_TOPICS, MESSAGE_MAX, type ContactTopicValue } from "@/lib/contact"

const field =
    "w-full rounded-lg border border-[#B9B4A4] bg-card px-3.5 text-[15px] text-ink placeholder:text-muted focus:border-transparent focus:outline-none focus:ring-2 focus:ring-mint transition"

export default function ContactForm({ defaultName = "", defaultEmail = "", lang }: { defaultName?: string; defaultEmail?: string; lang: AuthLocale }) {
    const t = (key: string, vars?: Record<string, string>) => publicT(lang, key, vars)
    const [name, setName] = useState(defaultName)
    const [email, setEmail] = useState(defaultEmail)
    const [topic, setTopic] = useState<ContactTopicValue | "">("")
    const [message, setMessage] = useState("")
    const [website, setWebsite] = useState("") // the trap
    const [error, setError] = useState("") // the key of what went wrong, so it follows a language change
    const [sending, setSending] = useState(false)
    const [sentTo, setSentTo] = useState<string | null>(null)

    async function submit(e: React.FormEvent) {
        e.preventDefault()
        setError("")
        setSending(true)
        try {
            const res = await fetch("/api/contact", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name, email, topic, message, website }),
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) {
                setError(res.status === 429 ? "rate" : data.field ?? "other")
                return
            }
            setSentTo(email)
            setMessage("")
            setTopic("")
        } catch {
            setError("other")
        } finally {
            setSending(false)
        }
    }

    if (sentTo) {
        return (
            <div className="rounded-2xl border border-mint bg-focus-ring p-8 text-center">
                <div aria-hidden="true" className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-focus-ring text-2xl text-teal">&#10003;</div>
                <h2 className="mt-4 text-xl font-semibold text-teal">{t("contact.sent")}</h2>
                <p className="mt-2 text-sm leading-relaxed text-teal">
                    {t("contact.sentText", { email: sentTo })}
                </p>
                <button
                    type="button"
                    onClick={() => setSentTo(null)}
                    className="mt-6 inline-flex h-10 items-center rounded-lg border border-mint bg-card px-4 text-sm font-medium text-teal transition hover:bg-focus-ring"
                >
                    {t("contact.another")}
                </button>
            </div>
        )
    }

    return (
        <form onSubmit={submit} className="space-y-5 rounded-2xl border border-line bg-card p-6 text-ink sm:p-8" noValidate>
            <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-1.5">
                    <label htmlFor="c-name" className="block text-sm font-medium text-muted">{t("contact.name")}</label>
                    <input id="c-name" type="text" autoComplete="name" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className={`${field} h-11`} />
                </div>
                <div className="space-y-1.5">
                    <label htmlFor="c-email" className="block text-sm font-medium text-muted">{t("contact.email")}</label>
                    <input id="c-email" type="email" autoComplete="email" required placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className={`${field} h-11`} />
                </div>
            </div>

            <div className="space-y-1.5">
                <label htmlFor="c-topic" className="block text-sm font-medium text-muted">{t("contact.topic")}</label>
                <select id="c-topic" required value={topic} onChange={(e) => setTopic(e.target.value as ContactTopicValue)} className={`${field} h-11`}>
                    <option value="" disabled>{t("contact.chooseTopic")}</option>
                    {CONTACT_TOPICS.map(({ value }) => <option key={value} value={value}>{t(`contact.topic.${value}`)}</option>)}
                </select>
            </div>

            <div className="space-y-1.5">
                <label htmlFor="c-message" className="block text-sm font-medium text-muted">{t("contact.message")}</label>
                <textarea
                    id="c-message"
                    required
                    rows={7}
                    maxLength={MESSAGE_MAX}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={t("contact.messageHint")}
                    className={`${field} resize-y py-3 leading-relaxed`}
                />
                <p className="text-end text-xs tabular-nums text-muted">{message.length} / {MESSAGE_MAX}</p>
            </div>

            {/* The trap: off-screen, not tabbable, hidden from screen readers */}
            <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                <label htmlFor="c-website">Leave this empty</label>
                <input id="c-website" type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
            </div>

            {error && <div role="alert" className="rounded-lg border border-red-100 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{t(`contact.error.${error}`)}</div>}

            <button
                type="submit"
                disabled={sending}
                className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-ink px-5 text-[15px] font-medium text-white transition hover:bg-teal disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
                {t(sending ? "contact.sending" : "contact.send")}
            </button>
            <p className="text-xs leading-relaxed text-muted"><RichText text={t("contact.privacy")} /></p>
        </form>
    )
}

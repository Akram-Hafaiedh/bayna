// lib/shared/time-ago.ts
// "just now", "5 min ago", "3 h ago", "2 d ago", then the date. French and Arabic say the same in their own words.
const WORDS = {
    en: { now: "just now", ago: (n: number, u: "min" | "h" | "d") => `${n} ${u} ago` },
    fr: { now: "à l'instant", ago: (n: number, u: "min" | "h" | "d") => `il y a ${n} ${u === "d" ? "j" : u}` },
    ar: { now: "الآن", ago: (n: number, u: "min" | "h" | "d") => `قبل ${n} ${{ min: "د", h: "س", d: "ي" }[u]}` },
}

export function timeAgo(from: Date | string, now: Date = new Date(), lang: keyof typeof WORDS = "en"): string {
    const { now: justNow, ago } = WORDS[lang]
    const then = typeof from === "string" ? new Date(from) : from
    const seconds = Math.floor((now.getTime() - then.getTime()) / 1000)
    if (Number.isNaN(seconds) || seconds < 60) return justNow
    const minutes = Math.floor(seconds / 60)
    if (minutes < 60) return ago(minutes, "min")
    const hours = Math.floor(minutes / 60)
    if (hours < 24) return ago(hours, "h")
    const days = Math.floor(hours / 24)
    if (days < 7) return ago(days, "d")
    return then.toISOString().slice(0, 10)
}

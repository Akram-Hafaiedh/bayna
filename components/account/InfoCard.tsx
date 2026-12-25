// components/account/InfoCard.tsx
// The right-column cards of the account pages: white (or amber-tinted) card,
// 16px radius, h2 title, and InfoRow rows separated by hairlines.
import { ReactNode } from "react"

export function InfoCard({
    title,
    children,
    tone = "default",
    className = "",
}: {
    title: string
    children: ReactNode
    /** "amber" = the highlighted note card (#FFF8E8 / #EBD7A6) */
    tone?: "default" | "amber"
    className?: string
}) {
    return (
        <section
            className={`rounded-2xl border p-6 ${
                tone === "amber"
                    ? "border-[#EBD7A6] bg-[#FFF8E8]"
                    : "border-[#DAD4C6] bg-white"
            } ${className}`}
        >
            <h2 className="mb-2 text-[17px] font-bold text-[#0A2A30]">{title}</h2>
            {children}
        </section>
    )
}

/** label-left / value-right row used inside InfoCard */
export function InfoRow({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="flex items-baseline justify-between gap-3.5 border-t border-[#ECE7DA] py-[11px] text-[14.5px]">
            <span className="text-[#5B6D6B]">{label}</span>
            <strong className="text-right font-semibold text-[#0A2A30]">{children}</strong>
        </div>
    )
}

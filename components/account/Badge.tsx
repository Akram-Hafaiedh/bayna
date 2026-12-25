// components/account/Badge.tsx
// Status pills of the account design (.badge): ok / warn / mute / red.
import { ReactNode } from "react"

const tones = {
    ok: "bg-[#E1F4E8] text-[#0E5C34]",
    warn: "bg-[#FFF1D6] text-[#7A4A00]",
    mute: "bg-[#E8E4D8] text-[#5B6D6B]",
    red: "bg-[#FCE8E6] text-[#A3231B]",
} as const

export default function Badge({
    tone = "mute",
    children,
    className = "",
}: {
    tone?: keyof typeof tones
    children: ReactNode
    className?: string
}) {
    return (
        <span
            className={`inline-flex h-[26px] items-center gap-1.5 rounded-full px-[11px] text-[12.5px] font-bold ${tones[tone]} ${className}`}
        >
            {children}
        </span>
    )
}

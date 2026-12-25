// components/account/PickButton.tsx
// The pill buttons of the account design (.pick): 52px tall, fully round,
// 1.5px ink border. Variants: default outline, main (ink fill), amber, sm (40px).
import Link from "next/link"
import type { ButtonHTMLAttributes, AnchorHTMLAttributes } from "react"

type Variant = "default" | "main" | "amber" | "sm" | "danger"

const base =
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DCEBEA] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F1EEE5] disabled:cursor-not-allowed disabled:opacity-50"

const variants: Record<Variant, string> = {
    default: "h-[52px] border-[1.5px] border-[#0A2A30] bg-transparent px-[26px] text-[15.5px] text-[#0A2A30] hover:bg-[#F1EEE5]",
    main: "h-[52px] border-[1.5px] border-[#0A2A30] bg-[#0A2A30] px-[26px] text-[15.5px] text-white hover:bg-[#124047]",
    amber: "h-[52px] border-[1.5px] border-[#E9A23B] bg-[#E9A23B] px-[26px] text-[15.5px] text-[#0A2A30] hover:bg-[#D49233]",
    sm: "h-10 border-[1.5px] border-[#0A2A30] bg-transparent px-[18px] text-sm text-[#0A2A30] hover:bg-[#F1EEE5]",
    danger: "h-10 border-[1.5px] border-[#E3BDB8] bg-transparent px-[18px] text-sm text-[#A3231B] hover:bg-red-50",
}

export function pickClass(variant: Variant = "default", extra = ""): string {
    return `${base} ${variants[variant]} ${extra}`
}

export function PickButton({
    variant = "default",
    className = "",
    ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
    return <button type="button" className={pickClass(variant, className)} {...props} />
}

export function PickLink({
    variant = "default",
    className = "",
    ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; variant?: Variant }) {
    return <Link className={pickClass(variant, className)} {...props} />
}

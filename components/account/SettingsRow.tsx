// components/account/SettingsRow.tsx
// A settings row from the design (.srow): label + help on the left (280px),
// control on the right, rows separated by a 1px line. Stacks on narrow screens.
import { ReactNode } from "react"

export default function SettingsRow({
    label,
    hint,
    children,
    id,
    layout = "row",
}: {
    label: string
    hint?: string
    children: ReactNode
    id?: string
    /** "stack" puts the label above the control — for wide content like tables */
    layout?: "row" | "stack"
}) {
    if (layout === "stack") {
        return (
            <div className="border-t border-[#DAD4C6] py-6">
                <div className="mb-4">
                    <span className="block text-[15.5px] font-bold text-[#0A2A30]">{label}</span>
                    {hint && <p className="mt-1 text-[13.5px] leading-relaxed text-[#5B6D6B]">{hint}</p>}
                </div>
                <div className="min-w-0">{children}</div>
            </div>
        )
    }
    return (
        <div className="grid grid-cols-1 gap-3 border-t border-[#DAD4C6] py-6 min-[901px]:grid-cols-[280px_1fr] min-[901px]:gap-x-8">
            <div className="min-[901px]:flex min-[901px]:items-start min-[901px]:pt-3">
                <div>
                    <label htmlFor={id} className="block text-[15.5px] font-bold text-[#0A2A30]">
                        {label}
                    </label>
                    {hint && (
                        <p className="mt-1 text-[13.5px] leading-relaxed text-[#5B6D6B]">{hint}</p>
                    )}
                </div>
            </div>
            <div className="min-w-0">{children}</div>
        </div>
    )
}

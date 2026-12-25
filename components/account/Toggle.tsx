// components/account/Toggle.tsx
// The switch of the account design (.tg): 44×26 track, 20px white knob,
// teal when on, #CFC8B8 when off.
"use client"
export default function Toggle({
    checked,
    onChange,
    disabled = false,
    label,
    className = "",
}: {
    checked: boolean
    onChange?: (checked: boolean) => void
    disabled?: boolean
    label?: string
    className?: string
}) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={label}
            disabled={disabled}
            onClick={() => !disabled && onChange?.(!checked)}
            className={`relative inline-flex h-[26px] w-11 flex-none items-center rounded-full p-[3px] transition-colors ${
                checked ? "bg-[#0E4F57]" : "bg-[#CFC8B8]"
            } ${disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"} ${className}`}
        >
            <span
                className={`block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                    checked ? "translate-x-5" : "translate-x-0"
                }`}
            />
        </button>
    )
}

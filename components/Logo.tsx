type LogoProps = {
    /** "mark" = icon only, "lockup" = icon + wordmark */
    variant?: "mark" | "lockup"
    /** "light" for light backgrounds, "dark" for dark backgrounds (auth sidebar etc.) */
    tone?: "light" | "dark"
    className?: string
    /** Extra classes for the wordmark text in the lockup variant */
    wordmarkClassName?: string
}

const CLIP_ID = "bayna-overlap-clip"

// The I-overlap-b mark: a stem overlapped by a circle — the intersection is the brand's
// "between". Source vectors live in public/brand/ and brand/review/.
function Mark({ tone, className }: { tone: "light" | "dark"; className?: string }) {
    const stem = tone === "dark" ? "#FFFFFF" : "#0A2A30"
    const disc = tone === "dark" ? "#7CC6CC" : "#0E4F57"
    return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
            <defs>
                <clipPath id={CLIP_ID}>
                    <circle cx="35" cy="40" r="19" />
                </clipPath>
            </defs>
            <rect x="8" y="6" width="17" height="52" rx="8.5" fill={stem} />
            <circle cx="35" cy="40" r="19" fill={disc} />
            <rect x="8" y="6" width="17" height="52" rx="8.5" fill="#E9A23B" clipPath={`url(#${CLIP_ID})`} />
        </svg>
    )
}

export default function Logo({ variant = "lockup", tone = "light", className, wordmarkClassName }: LogoProps) {
    if (variant === "mark") {
        return <Mark tone={tone} className={className ?? "h-7 w-7"} />
    }
    return (
        <span className={`inline-flex items-center gap-2 ${className ?? ""}`}>
            <Mark tone={tone} className="h-7 w-7 shrink-0" />
            <span
                className={`font-semibold tracking-tight ${wordmarkClassName ?? "text-[15px]"} ${
                    tone === "dark" ? "text-white" : "text-zinc-900"
                }`}
            >
                Bayna
            </span>
        </span>
    )
}

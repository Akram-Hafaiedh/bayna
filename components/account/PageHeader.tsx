// components/account/PageHeader.tsx
// The page heading of the account design: Bricolage Grotesque display title
// (36px, tight tracking) + one muted subtitle line.
import { ReactNode } from "react"

export default function PageHeader({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
    return (
        <header className="mb-[22px]">
            <h1 className="font-account-title text-[36px] font-extrabold leading-[1.05] tracking-[-0.03em] text-[#0A2A30]">
                {title}
            </h1>
            {subtitle && (
                <p className="mt-2.5 max-w-[60ch] text-base leading-[1.55] text-[#5B6D6B]">{subtitle}</p>
            )}
        </header>
    )
}

// components/orders/BuyerStatusPill.tsx
// A status as the buyer reads it, for a whole order or for one shop's part. The shop's pages have their own wording.
import type { StatusTone } from "@/lib/shops/shop-status"

const TONE: Record<StatusTone, string> = {
    amber: "bg-badge-warn-bg text-badge-warn-text",
    green: "bg-badge-ok-bg text-badge-ok-text",
    zinc: "bg-badge-mute-bg text-muted",
    red: "bg-[#FCE8E6] text-danger",
}

export default function BuyerStatusPill({ tone, children }: { tone: StatusTone; children: React.ReactNode }) {
    return <span className={`inline-flex h-[26px] shrink-0 items-center whitespace-nowrap rounded-full px-3 text-[12.5px] font-bold ${TONE[tone]}`}>{children}</span>
}

// components/orders/ShopOrderStatusPill.tsx
// An order's status as the shop reads it. The buyer's pages keep their own wording ("Waiting for the shop").
import type { OrderShopStatusValue } from "@/lib/orders/order-status"

export const SHOP_ORDER_LABEL: Record<OrderShopStatusValue, string> = {
    REQUESTED: "Requested",
    ACCEPTED: "Accepted",
    PREPARING: "Preparing",
    READY: "Ready",
    COMPLETED: "Completed",
    CANCELLED: "Cancelled",
    DECLINED: "Declined",
    EXPIRED: "No answer",
    DISPUTED: "In dispute",
}

const PILL: Record<OrderShopStatusValue, string> = {
    REQUESTED: "bg-[#FFF1D6] text-[#7A4A00]",
    ACCEPTED: "bg-[#DCEBEA] text-[#0A3A41]",
    PREPARING: "bg-[#EEE9FA] text-[#4F34A0]",
    READY: "bg-[#E1F4E8] text-[#0E5C34]",
    COMPLETED: "bg-[#EFEADD] text-[#5B6D6B]",
    CANCELLED: "bg-[#EFEADD] text-[#5B6D6B]",
    DECLINED: "bg-[#FCE8E6] text-[#A3231B]",
    EXPIRED: "bg-[#EFEADD] text-[#5B6D6B]",
    DISPUTED: "bg-[#FCE8E6] text-[#A3231B]",
}

export default function ShopOrderStatusPill({ status, lapsed = false }: { status: OrderShopStatusValue; lapsed?: boolean }) {
    // A request nobody answered in time stays REQUESTED in the database until someone acts on it
    const shown = lapsed ? "EXPIRED" : status
    return (
        <span className={`inline-flex h-[22px] shrink-0 items-center whitespace-nowrap rounded-full px-2 text-xs font-semibold ${PILL[shown]}`}>
            {SHOP_ORDER_LABEL[shown]}
        </span>
    )
}

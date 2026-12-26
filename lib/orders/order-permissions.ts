// lib/orders/order-permissions.ts
// Which permission each shop action on an order needs. The API checks it; the screens use it to hide buttons.
import type { ShopPermission } from "@/lib/access/catalogue"

export const SHOP_ACTION_PERMISSION: Partial<Record<string, ShopPermission>> = {
    accept: "order.request.accept",
    decline: "order.request.reject",
    start: "order.request.update_status",
    ready: "order.request.update_status",
    complete: "order.request.update_status",
    cancel: "order.request.cancel",
}

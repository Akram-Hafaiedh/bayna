// The inventory module: stock, warehouses and movements are separate sidebar pages now,
// so each page carries its own header — the layout only provides the document title.
import type { Metadata } from "next"

export const metadata: Metadata = { title: "Inventory" }

export default function InventoryLayout({ children }: { children: React.ReactNode }) {
    return <>{children}</>
}

// app/(storefront)/checkout/page.tsx
// Checkout is part of the request page now; old links and bookmarks still work.
import { redirect } from "next/navigation"

export default function CheckoutPage() {
    redirect("/cart")
}

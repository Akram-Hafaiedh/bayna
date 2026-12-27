// components/storefront/photo-bits.tsx
// The small photo pieces shared by server and browser components, so nothing here may read the database.
import type { AuthLocale } from "@/lib/i18n/auth"
import { storefrontT } from "@/lib/i18n/storefront"
import type { PhotoTexts } from "@/components/photos/PhotoViewer"

/** Shown when neither the shop nor the catalogue has a photo: the overlap of the Bayna mark, drawn quietly. */
export function NoPhoto() {
    return (
        <svg viewBox="0 0 240 160" className="h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <rect width="240" height="160" fill="#E8E4D8" />
            <rect x="88" y="34" width="30" height="92" rx="15" fill="#D3CCBB" />
            <circle cx="132" cy="92" r="34" fill="#C9C2B0" />
        </svg>
    )
}

export const photoTexts = (lang: AuthLocale, name: string): PhotoTexts => ({
    open: storefrontT(lang, "photos.open", { name }),
    close: storefrontT(lang, "photos.close"),
    previous: storefrontT(lang, "photos.previous"),
    next: storefrontT(lang, "photos.next"),
})

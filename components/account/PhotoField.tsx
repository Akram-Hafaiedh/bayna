"use client"
// components/account/PhotoField.tsx
// The profile photo: choose a file, it is cut to a small square here in the browser and sent, or remove it.
// Saved at once, not with the page's Save bar.
import { useRef, useState } from "react"
import { useToast } from "@/components/ui/Toast"
import { pickClass } from "@/components/account/PickButton"
import { PHOTO_SIZE } from "@/lib/account/photo"
import { useAccountLocale } from "@/lib/i18n/use-account-locale"

/** The middle square of the picture, as a small JPEG. Throws when the file is not a picture the browser can read. */
async function smallSquare(file: File): Promise<Blob> {
    const picture = await createImageBitmap(file, { imageOrientation: "from-image" })
    try {
        const side = Math.min(picture.width, picture.height)
        const canvas = document.createElement("canvas")
        canvas.width = canvas.height = PHOTO_SIZE
        const pen = canvas.getContext("2d")!
        // A see-through PNG gets a white background: JPEG has no transparency
        pen.fillStyle = "#fff"
        pen.fillRect(0, 0, PHOTO_SIZE, PHOTO_SIZE)
        pen.imageSmoothingQuality = "high"
        pen.drawImage(picture, (picture.width - side) / 2, (picture.height - side) / 2, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE)
        return await new Promise((resolve, reject) =>
            canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("No picture"))), "image/jpeg", 0.86)
        )
    } finally {
        picture.close()
    }
}

export default function PhotoField({ image, initials, onChange }: { image: string | null; initials: string; onChange: (image: string | null) => void }) {
    const { t } = useAccountLocale()
    const toast = useToast()
    const input = useRef<HTMLInputElement>(null)
    const [busy, setBusy] = useState(false)

    async function send(init: RequestInit, done: string) {
        try {
            const res = await fetch("/api/profile/photo", init)
            if (!res.ok) throw new Error()
            onChange(((await res.json()) as { image: string | null }).image)
            toast.success(done)
        } catch {
            toast.error(t("profile.photoError"))
        }
    }

    async function choose(file: File | undefined) {
        if (!file) return
        setBusy(true)
        try {
            const body = await smallSquare(file).catch(() => null)
            if (!body) toast.error(t("profile.photoUnreadable"))
            else await send({ method: "POST", headers: { "Content-Type": "image/jpeg" }, body }, t("profile.photoSaved"))
        } finally {
            setBusy(false)
            if (input.current) input.current.value = "" // the same file can be chosen again
        }
    }

    async function remove() {
        setBusy(true)
        await send({ method: "DELETE" }, t("profile.photoRemoved"))
        setBusy(false)
    }

    return (
        <div className="flex flex-wrap items-center gap-5">
            {image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={image} alt={t("profile.photoAlt")} className="h-[84px] w-[84px] rounded-full object-cover" />
            ) : (
                <span className="flex h-[84px] w-[84px] items-center justify-center rounded-full bg-[#DCEBEA] font-account-title text-[30px] font-bold text-[#0A3A41]">{initials}</span>
            )}
            <div>
                <div className="flex flex-wrap gap-2.5">
                    <input ref={input} type="file" accept="image/*" className="hidden" aria-label={t("profile.uploadPhoto")} onChange={(e) => void choose(e.target.files?.[0])} />
                    <button type="button" disabled={busy} onClick={() => input.current?.click()} className={pickClass("sm")}>
                        {busy ? t("common.saving") : t(image ? "profile.changePhoto" : "profile.uploadPhoto")}
                    </button>
                    {image && (
                        <button type="button" disabled={busy} onClick={() => void remove()} className={pickClass("danger")}>
                            {t("profile.remove")}
                        </button>
                    )}
                </div>
                <p className="mt-2 text-[13px] text-[#5B6D6B]">{t("profile.photoRules")}</p>
            </div>
        </div>
    )
}

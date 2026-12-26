"use client"
// components/photos/PhotoViewer.tsx
// A product's photo that opens large, with the other photos of the product. Fills the box it is put in
// and never stretches it, whatever the photo's shape.
import { useRef, useState } from "react"
import type { Photo } from "@/lib/photos/photos"

export type PhotoTexts = { open: string; close: string; previous: string; next: string }

export default function PhotoViewer({ photos, name, texts, large = false, count = true }: {
    photos: Photo[]
    name: string
    texts: PhotoTexts
    /** The box is big: use the large file */
    large?: boolean
    /** Show how many photos there are */
    count?: boolean
}) {
    const box = useRef<HTMLDialogElement>(null)
    const [at, setAt] = useState(0)
    const [open, setOpen] = useState(false)
    const many = photos.length > 1
    const step = (by: number) => setAt((n) => (n + by + photos.length) % photos.length)
    const round = "flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-xl font-bold text-ink shadow hover:bg-white focus-visible:outline-2 focus-visible:outline-amber"

    return (
        <>
            <button
                type="button"
                aria-label={texts.open}
                onClick={() => {
                    setAt(0)
                    setOpen(true)
                    box.current?.showModal()
                }}
                className="relative block h-full w-full cursor-zoom-in focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-teal"
            >
                {/* eslint-disable-next-line @next/next/no-img-element -- already the right size */}
                <img src={photos[0][large ? "large" : "small"]} alt={large ? name : ""} loading={large ? "eager" : "lazy"} className="absolute inset-0 h-full w-full object-cover" />
                {many && count && (
                    <span aria-hidden="true" dir="ltr" className="font-account-mono absolute bottom-2.5 end-2.5 rounded-full bg-ink/85 px-2.5 py-1 text-xs font-medium text-white">1/{photos.length}</span>
                )}
            </button>
            <dialog
                ref={box}
                aria-label={name}
                onClose={() => setOpen(false)}
                onClick={(e) => e.target === e.currentTarget && box.current?.close()}
                onKeyDown={(e) => {
                    if (many && e.key === "ArrowRight") step(1)
                    if (many && e.key === "ArrowLeft") step(-1)
                }}
                className="m-auto max-h-none max-w-none bg-transparent p-0 backdrop:bg-[#0A2A30]/85"
            >
                {open && (
                    <div dir="ltr" className="relative">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={photos[at].large} alt={name} className="block max-h-[86vh] max-w-[94vw] rounded-2xl bg-white object-contain" />
                        <button type="button" autoFocus aria-label={texts.close} onClick={() => box.current?.close()} className={`${round} absolute right-3 top-3`}>&times;</button>
                        {many && (
                            <div className="absolute inset-x-0 bottom-3 flex items-center justify-center gap-3">
                                <button type="button" aria-label={texts.previous} onClick={() => step(-1)} className={round}>&lsaquo;</button>
                                <span aria-live="polite" className="font-account-mono rounded-full bg-ink/85 px-3 py-1.5 text-sm text-white">{at + 1}/{photos.length}</span>
                                <button type="button" aria-label={texts.next} onClick={() => step(1)} className={round}>&rsaquo;</button>
                            </div>
                        )}
                    </div>
                )}
            </dialog>
        </>
    )
}

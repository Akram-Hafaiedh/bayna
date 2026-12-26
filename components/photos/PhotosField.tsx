"use client"
// components/photos/PhotosField.tsx
// Up to five photos in a form: add (button or drop), put in order, remove. The first is the main one. New photos are
// made small here and sent only when the form is saved (sendPhotos), so leaving the form leaves nothing behind.
import { useEffect, useRef, useState } from "react"
import { MAX_PHOTOS, type PhotoSize } from "@/lib/photos/photo-rules"
import { makePhoto } from "@/lib/photos/resize"

export type PhotoDraft = {
    /** Set once the photo is on the server */
    key: string | null
    url: string
    files?: Record<PhotoSize, Blob>
}

/** Sends the new photos and returns the whole list with keys. Throws an Error with a message to show. */
export async function sendPhotos(photos: PhotoDraft[], endpoint: string, send: typeof fetch): Promise<(PhotoDraft & { key: string })[]> {
    return Promise.all(
        photos.map(async (p) => {
            if (p.key) return { ...p, key: p.key }
            const body = new FormData()
            body.set("small", p.files!.small)
            body.set("large", p.files!.large)
            const res = await send(endpoint, { method: "POST", body })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(data.error || "A photo could not be sent. Try again.")
            // Kept on the draft, so saving again after another error does not send it twice
            p.key = data.photo.key as string
            return { ...p, key: p.key }
        })
    )
}

const small = "inline-flex h-7 min-w-7 items-center justify-center rounded-md border border-zinc-200 bg-white px-1.5 text-xs font-medium text-zinc-700 hover:border-zinc-400 disabled:opacity-30"

export default function PhotosField({ photos, onChange, hint, disabled = false }: {
    photos: PhotoDraft[]
    onChange: (photos: PhotoDraft[]) => void
    hint?: string
    disabled?: boolean
}) {
    const input = useRef<HTMLInputElement>(null)
    const made = useRef<string[]>([])
    const [busy, setBusy] = useState(false)
    const [over, setOver] = useState(false)
    const [error, setError] = useState("")
    const room = MAX_PHOTOS - photos.length

    useEffect(() => {
        const urls = made.current
        return () => urls.forEach((u) => URL.revokeObjectURL(u))
    }, [])

    async function add(list: FileList | null) {
        const files = [...(list ?? [])]
        if (files.length === 0 || busy || disabled) return
        setBusy(true)
        setError("")
        const next: PhotoDraft[] = []
        const unread: string[] = []
        for (const file of files.slice(0, room)) {
            try {
                const made_ = await makePhoto(file)
                const url = URL.createObjectURL(made_.small)
                made.current.push(url)
                next.push({ key: null, url, files: made_ })
            } catch {
                unread.push(file.name)
            }
        }
        const problems = [
            unread.length > 0 && `Not a photo we can read: ${unread.join(", ")}. Try a JPG or PNG.`,
            files.length > room && `Only ${MAX_PHOTOS} photos per product, so ${files.length - room} ${files.length - room === 1 ? "was" : "were"} left out.`,
        ].filter(Boolean)
        setError(problems.join(" "))
        onChange([...photos, ...next])
        setBusy(false)
        if (input.current) input.current.value = "" // the same file can be chosen again
    }

    function move(from: number, to: number) {
        const next = [...photos]
        next.splice(to, 0, ...next.splice(from, 1))
        onChange(next)
    }

    return (
        <div
            onDragOver={(e) => {
                e.preventDefault()
                setOver(true)
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
                e.preventDefault()
                setOver(false)
                void add(e.dataTransfer.files)
            }}
        >
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-3">
                {photos.map((p, i) => (
                    <li key={p.url} className="space-y-1.5">
                        <div className="relative aspect-[3/2] overflow-hidden rounded-lg border border-zinc-200 bg-zinc-100">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={p.url} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
                            {i === 0 && <span className="absolute left-1.5 top-1.5 rounded-full bg-[#0A2A30] px-2 py-0.5 text-[11px] font-semibold text-white">Main</span>}
                        </div>
                        <div className="flex gap-1.5">
                            <button type="button" className={small} disabled={i === 0 || disabled} onClick={() => move(i, i - 1)} aria-label={`Move photo ${i + 1} earlier`}>&larr;</button>
                            <button type="button" className={small} disabled={i === photos.length - 1 || disabled} onClick={() => move(i, i + 1)} aria-label={`Move photo ${i + 1} later`}>&rarr;</button>
                            <button type="button" className={`${small} ml-auto text-red-600`} disabled={disabled} onClick={() => {
                                setError("")
                                onChange(photos.filter((x) => x !== p))
                            }} aria-label={`Remove photo ${i + 1}`}>Remove</button>
                        </div>
                    </li>
                ))}
                {room > 0 && (
                    <li>
                        <button
                            type="button"
                            disabled={busy || disabled}
                            onClick={() => input.current?.click()}
                            className={`flex aspect-[3/2] w-full flex-col items-center justify-center rounded-lg border-[1.5px] border-dashed text-sm font-medium text-zinc-700 transition disabled:opacity-50 ${over ? "border-[#0E4F57] bg-[#DCEBEA]" : "border-zinc-300 bg-zinc-50 hover:border-zinc-500"}`}
                        >
                            {busy ? "Preparing..." : photos.length === 0 ? "Add photos" : "Add more"}
                            <span className="mt-0.5 text-xs font-normal text-zinc-500">{photos.length} of {MAX_PHOTOS}</span>
                        </button>
                    </li>
                )}
            </ul>
            <input ref={input} type="file" accept="image/*" multiple className="hidden" aria-label="Choose photos" onChange={(e) => void add(e.target.files)} />
            {hint && <p className="mt-2 text-xs text-zinc-500">{hint}</p>}
            {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
        </div>
    )
}

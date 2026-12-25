"use client"
// components/account/SaveBar.tsx
// The sticky save bar of the account design (.savebar): shown only when the form is
// dirty. Ink pill, amber "Save changes", ghost "Discard". Confirm before discarding.
import { useState } from "react"
import { useConfirm } from "@/components/ui/ConfirmDialog"
import { useToast } from "@/components/ui/Toast"
import { pickClass } from "./PickButton"
import { useAccountLocale } from "@/lib/i18n/use-account-locale"

export default function SaveBar({
    dirty,
    saving = false,
    onSave,
    onDiscard,
}: {
    dirty: boolean
    saving?: boolean
    onSave: () => void | Promise<void>
    onDiscard: () => void
}) {
    const confirm = useConfirm()
    const toast = useToast()
    const { t } = useAccountLocale()
    const [busy, setBusy] = useState(false)

    if (!dirty) return null

    async function handleDiscard() {
        const ok = await confirm({
            title: t("savebar.discardTitle"),
            message: t("savebar.discardMessage"),
            confirmLabel: t("savebar.discard"),
            cancelLabel: t("savebar.keepEditing"),
        })
        if (ok) {
            onDiscard()
            toast.info(t("savebar.discarded"))
        }
    }

    async function handleSave() {
        setBusy(true)
        try {
            await onSave()
        } finally {
            setBusy(false)
        }
    }

    const disabled = busy || saving

    return (
        <div className="sticky bottom-[18px] z-30 mt-7 flex flex-wrap items-center gap-3 rounded-full bg-[#0A2A30] py-2.5 pl-[26px] pr-2.5 text-white shadow-[0_14px_40px_rgba(10,42,48,0.3)]">
            <span className="text-[15px] font-bold">{t("savebar.unsaved")}</span>
            <span className="flex-1" />
            <button
                type="button"
                onClick={() => void handleDiscard()}
                disabled={disabled}
                className="h-10 rounded-full border-[1.5px] border-[#4A6A6F] px-[18px] text-sm font-bold text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
            >
                {t("savebar.discard")}
            </button>
            <button
                type="button"
                onClick={() => void handleSave()}
                disabled={disabled}
                className={pickClass("amber", "disabled:cursor-not-allowed disabled:opacity-50")}
            >
                {disabled ? t("common.saving") : t("savebar.saveChanges")}
            </button>
        </div>
    )
}

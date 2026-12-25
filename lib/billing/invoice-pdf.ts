// lib/billing/invoice-pdf.ts
// Renders a BillingInvoice to a PDF with pdf-lib (standard fonts only — Latin-1).
// PENDING invoices get an "En attente / Awaiting payment" watermark so the same
// document works as a proforma; CONFIRMED gets "PAYÉ / PAID"; VOID is not served.
// Prices are treated as TTC (tax-inclusive): TVA 19% is backed out for the totals.
import { PDFDocument, PDFFont, degrees, rgb } from "pdf-lib"
import fontkit from "@pdf-lib/fontkit"
import { readFile } from "fs/promises"
import path from "path"

export const VAT_RATE = 0.19

export type InvoicePdfData = {
    number: string
    kind: string
    status: string
    period: string | null
    currency: string
    amount: number
    dueAt: Date | null
    confirmedAt: Date | null
    createdAt: Date
    note: string | null
    planName: string | null
    lines: { description: string; quantity: number; unitAmount: number; amount: number }[]
    buyer: {
        name: string | null
        legalName: string | null
        taxId: string | null
        billingEmail: string | null
        billingPhone: string | null
        billingAddress: string | null
    }
}

function seller() {
    return {
        name: process.env.BAYNA_LEGAL_NAME ?? "Bayna",
        taxId: process.env.BAYNA_TAX_ID ?? "",
        address: process.env.BAYNA_ADDRESS ?? "",
        email: process.env.BAYNA_BILLING_EMAIL ?? "",
        phone: process.env.BAYNA_PHONE ?? "",
        website: process.env.BAYNA_WEBSITE ?? "",
    }
}

// pdf-lib standard fonts are WinAnsi — accents (é, è…) are fine, but anything
// outside Latin-1 + common punctuation is replaced so drawText never throws.
const PUNCT: Record<string, string> = { "—": "-", "–": "-", "‘": "'", "’": "'", "“": '"', "”": '"', "•": "-", "…": "...", "×": "x" }
function latin1(s: string) {
    return s.replace(/[^\x20-\x7E\xA0-\xFF]/g, (ch) => PUNCT[ch] ?? "?")
}

const fmt = (n: number, currency: string) =>
    `${n.toLocaleString("fr-TN", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} ${currency}`

const fmtDate = (d: Date | null) =>
    d ? d.toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" }) : "—"

const KIND_LABEL: Record<string, string> = {
    PLAN_CHANGE: "Abonnement / Subscription",
    CANCELLATION: "Résiliation / Cancellation",
    ADD_ON: "Options / Add-ons",
}

export async function renderInvoicePdf(data: InvoicePdfData): Promise<Uint8Array> {
    const doc = await PDFDocument.create()
    doc.registerFontkit(fontkit)
    const fontDir = path.join(process.cwd(), "assets", "fonts")
    const font = await doc.embedFont(await readFile(path.join(fontDir, "Inter-400.ttf")), { subset: true })
    const bold = await doc.embedFont(await readFile(path.join(fontDir, "Inter-700.ttf")), { subset: true })
    const page = doc.addPage([595, 842]) // A4
    const W = page.getWidth()

    const ink = rgb(0.12, 0.15, 0.19)
    const muted = rgb(0.45, 0.5, 0.56)
    const faint = rgb(0.93, 0.95, 0.96)
    const line = rgb(0.82, 0.85, 0.88)
    const accent = rgb(0.05, 0.55, 0.55)

    const left = 50
    const right = W - 50
    let y = 800

    const text = (s: string, x: number, size = 10, f: PDFFont = font, color = ink) => {
        page.drawText(latin1(s), { x, y, size, font: f, color })
    }
    // Right-aligned text ending at x
    const textRight = (s: string, x: number, size = 10, f: PDFFont = font, color = ink) => {
        const clean = latin1(s)
        const w = f.widthOfTextAtSize(clean, size)
        page.drawText(clean, { x: x - w, y, size, font: f, color })
    }
    // Clip a string to fit maxW pixels (adds ellipsis)
    const clip = (s: string, maxW: number, size = 10, f: PDFFont = font) => {
        const clean = latin1(s)
        if (f.widthOfTextAtSize(clean, size) <= maxW) return clean
        let t = clean
        while (t.length > 1 && f.widthOfTextAtSize(t + "…", size) > maxW) t = t.slice(0, -1)
        return t.replace(/[\s.,;:!?-]+$/, "") + "…"
    }
    const hline = (yy: number, color = line, thickness = 0.7) => {
        page.drawLine({ start: { x: left, y: yy }, end: { x: right, y: yy }, thickness, color })
    }

    // ── Header: Bayna lockup logo + invoice title ─────────────────────────
    let logoImage: Awaited<ReturnType<typeof doc.embedPng>> | null = null
    let markImage: Awaited<ReturnType<typeof doc.embedPng>> | null = null
    try {
        const brandDir = path.join(process.cwd(), "public", "brand", "light-bg", "png")
        logoImage = await doc.embedPng(await readFile(path.join(brandDir, "bayna-lockup-160.png")))
        markImage = await doc.embedPng(await readFile(path.join(brandDir, "bayna-mark-512.png")))
        const logoW = 96
        const logoH = (logoImage.height / logoImage.width) * logoW
        page.drawImage(logoImage, { x: left, y: y - logoH + 14, width: logoW, height: logoH })
    } catch {
        text("BAYNA", left, 24, bold, accent) // logo missing → text fallback
    }

    textRight("FACTURE", right, 26, bold)
    y += 22
    textRight(`N° ${data.number}`, right, 10, font, muted)
    y -= 22

    y -= 16
    hline(y, accent, 2)
    y -= 22

    // ── Parties ───────────────────────────────────────────────────────────
    const colW = (right - left - 30) / 2
    const col2x = left + colW + 30

    // Both boxes share one height (tallest content wins) so they line up evenly.
    const PAD_X = 14
    const PAD_TOP = 12
    const TITLE_GAP = 18 // title baseline → first line baseline
    const LINE_H = 15
    const PAD_BOTTOM = 12

    const boxFor = (lineCount: number, yy: number) => {
        const boxTop = yy + PAD_TOP
        const boxBottom = yy - TITLE_GAP - (lineCount - 1) * LINE_H - PAD_BOTTOM
        return { boxTop, boxBottom }
    }

    const partyBlock = (
        title: string,
        lines: string[],
        x: number,
        yy: number,
        box: { boxTop: number; boxBottom: number }
    ) => {
        // pdf-lib rectangles are anchored at their BOTTOM edge.
        page.drawRectangle({ x, y: box.boxBottom, width: colW, height: box.boxTop - box.boxBottom, color: faint })
        page.drawRectangle({ x, y: box.boxBottom, width: colW, height: box.boxTop - box.boxBottom, borderColor: line, borderWidth: 0.7 })
        const oldY = y
        y = yy - 2
        text(title, x + PAD_X, 8, bold, muted)
        y -= TITLE_GAP - 2
        for (const l of lines) {
            page.drawText(clip(l, colW - PAD_X * 2, 9.5), { x: x + PAD_X, y, size: 9.5, font })
            y -= LINE_H
        }
        y = oldY
    }

    const s = seller()
    const buyerName = data.buyer.legalName ?? data.buyer.name ?? "—"
    const buyerLines = [
        buyerName,
        data.buyer.billingAddress ?? null,
        data.buyer.taxId ? `MF: ${data.buyer.taxId}` : null,
        data.buyer.billingEmail ?? null,
        data.buyer.billingPhone ? `Tél: ${data.buyer.billingPhone}` : null,
    ].filter((l): l is string => Boolean(l))
    // Contact details live in the page footer (classic invoice letterhead style);
    // the box keeps only identity + tax id.
    const sellerLines = [s.name, s.taxId ? `MF: ${s.taxId}` : null].filter((l): l is string => Boolean(l))

    const topY = y
    const maxLines = Math.max(sellerLines.length, buyerLines.length, 1)
    const sharedBox = boxFor(maxLines, topY)
    partyBlock("ÉMETTEUR / FROM", sellerLines, left, topY, sharedBox)
    partyBlock("FACTURÉ À / BILL TO", buyerLines, col2x, topY, sharedBox)
    y = sharedBox.boxBottom - 20

    // ── Meta ──────────────────────────────────────────────────────────────
    const meta: [string, string][] = [
        ["Date d'émission", fmtDate(data.createdAt)],
        ["Échéance", fmtDate(data.dueAt)],
        ["Objet", KIND_LABEL[data.kind] ?? data.kind],
        ["Période", data.period === "yearly" ? "Annuelle" : data.period === "monthly" ? "Mensuelle" : "—"],
    ]
    const statusLabel =
        data.status === "CONFIRMED" ? "Payée" : data.status === "PENDING" ? "Proforma" : "Annulée"
    const statusColor =
        data.status === "CONFIRMED" ? rgb(0.05, 0.5, 0.35) : data.status === "PENDING" ? rgb(0.7, 0.45, 0.05) : muted

    // meta as a compact 2x2 grid
    for (let i = 0; i < meta.length; i++) {
        const [k, v] = meta[i]
        const mx = left + (i % 2) * (colW + 30)
        const my = y - Math.floor(i / 2) * 26
        page.drawText(latin1(k), { x: mx, y: my, size: 8, font: bold, color: muted })
        page.drawText(latin1(v), { x: mx, y: my - 12, size: 10, font })
    }
    // status pill, top-right of meta area
    const pillW = 130
    const pillX = right - pillW
    const pillY = y - 20
    page.drawRectangle({ x: pillX, y: pillY, width: pillW, height: 18, color: statusColor })
    const statusClean = latin1(statusLabel)
    page.drawText(statusClean, {
        x: pillX + (pillW - bold.widthOfTextAtSize(statusClean, 8)) / 2,
        y: pillY + 5,
        size: 8,
        font: bold,
        color: rgb(1, 1, 1),
    })
    y -= 26 * Math.ceil(meta.length / 2) + 14

    // ── Lines table ───────────────────────────────────────────────────────
    hline(y)
    y -= 14
    const descX = left
    const qtyX = left + colW + 90
    const puX = qtyX + 45
    const amtX = right

    page.drawText("DÉSIGNATION", { x: descX, y, size: 8, font: bold, color: muted })
    page.drawText("QTÉ", { x: qtyX, y, size: 8, font: bold, color: muted })
    page.drawText("P.U. TTC", { x: puX, y, size: 8, font: bold, color: muted })
    const amtLabel = "MONTANT TTC"
    page.drawText(amtLabel, { x: amtX - bold.widthOfTextAtSize(amtLabel, 8), y, size: 8, font: bold, color: muted })
    y -= 6
    hline(y, line, 0.5)
    y -= 16

    const lines =
        data.lines.length > 0
            ? data.lines
            : [
                  {
                      description: data.planName
                          ? `Abonnement Bayna — ${data.planName}${data.period ? ` (${data.period === "yearly" ? "annuel" : "mensuel"})` : ""}`
                          : `Abonnement Bayna${data.note ? ` — ${data.note}` : ""}`,
                      quantity: 1,
                      unitAmount: data.amount,
                      amount: data.amount,
                  },
              ]

    for (const l of lines) {
        // wrap long descriptions to a second line if needed
        page.drawText(clip(l.description, qtyX - descX - 12, 10), { x: descX, y, size: 10, font })
        page.drawText(String(l.quantity), { x: qtyX, y, size: 10, font })
        page.drawText(fmt(l.unitAmount, data.currency), { x: puX, y, size: 10, font })
        const amt = fmt(l.amount, data.currency)
        page.drawText(amt, { x: amtX - font.widthOfTextAtSize(amt, 10), y, size: 10, font })
        y -= 16
    }
    y -= 6
    hline(y, line, 0.5)
    y -= 18

    // ── Totals ────────────────────────────────────────────────────────────
    const total = data.amount
    const ht = total / (1 + VAT_RATE)
    const tva = total - ht
    const totalsX = right - 220

    const tRow = (label: string, value: string, strong = false) => {
        const f = strong ? bold : font
        const c = strong ? ink : muted
        page.drawText(latin1(label), { x: totalsX, y, size: strong ? 11 : 10, font: f, color: c })
        const clean = latin1(value)
        page.drawText(clean, { x: right - f.widthOfTextAtSize(clean, strong ? 11 : 10), y, size: strong ? 11 : 10, font: f, color: c })
        y -= strong ? 20 : 16
    }
    tRow("Total HT", fmt(ht, data.currency))
    tRow(`TVA (${VAT_RATE * 100}%)`, fmt(tva, data.currency))
    hline(y + 8, line, 0.5)
    y -= 4
    tRow("Total TTC", fmt(total, data.currency), true)
    y -= 6
    text(`Arrêtée la présente facture à la somme de ${fmt(total, data.currency)}.`, left, 9, font, muted)
    y -= 14

    if (data.confirmedAt) {
        y -= 2
        page.drawText("Réglée le", { x: totalsX, y, size: 9, font, color: muted })
        const pv = fmtDate(data.confirmedAt)
        page.drawText(latin1(pv), { x: right - font.widthOfTextAtSize(latin1(pv), 9), y, size: 9, font })
        y -= 14
    }

    if (data.note) {
        y -= 6
        text(`Note : ${data.note}`, left, 9, font, muted)
    }

    // ── Payment instructions — only while the invoice is unpaid ───────────
    if (data.status === "PENDING") {
        const bank = {
            name: process.env.BAYNA_BANK_NAME ?? "",
            rib: process.env.BAYNA_RIB ?? "",
            holder: process.env.BAYNA_BANK_ACCOUNT_NAME ?? "",
            branch: process.env.BAYNA_BANK_BRANCH ?? "",
        }
        if (bank.name || bank.rib || bank.holder) {
            const payLines = [
                bank.name ? `Banque : ${bank.name}` : null,
                bank.branch ? `Agence : ${bank.branch}` : null,
                bank.rib ? `RIB : ${bank.rib}` : null,
                bank.holder ? `Titulaire : ${bank.holder}` : null,
                `Référence : ${data.number}`,
            ].filter((l): l is string => Boolean(l))
            y -= 16
            const boxH = payLines.length * 13 + 30
            const boxTop = y
            page.drawRectangle({ x: left, y: y - boxH, width: right - left, height: boxH, color: faint })
            page.drawRectangle({ x: left, y: y - boxH, width: right - left, height: boxH, borderColor: line, borderWidth: 0.7 })
            page.drawText("RÈGLEMENT / PAYMENT", { x: left + 12, y: boxTop - 16, size: 8, font: bold, color: muted })
            payLines.forEach((l, i) => {
                page.drawText(clip(l, right - left - 24, 9.5), { x: left + 12, y: boxTop - 32 - i * 13, size: 9.5, font })
            })
            y -= boxH + 8
        }
    }

    // ── Watermark ─────────────────────────────────────────────────────────
    // PENDING → large faded Bayna logo; CONFIRMED → subtle "PAYÉE" stamp.
    if (data.status === "PENDING" && markImage) {
        const wmW = 340
        const wmH = (markImage.height / markImage.width) * wmW
        const theta = degrees(-30)
        const rad = (-30 * Math.PI) / 180
        const cx = W / 2
        const cy = 430
        // pdf-lib rotates around the image's bottom-left corner — offset so the
        // rotated center lands on (cx, cy).
        const dx = (wmW / 2) * Math.cos(rad) - (wmH / 2) * Math.sin(rad)
        const dy = (wmW / 2) * Math.sin(rad) + (wmH / 2) * Math.cos(rad)
        page.drawImage(markImage, {
            x: cx - dx,
            y: cy - dy,
            width: wmW,
            height: wmH,
            opacity: 0.1,
            rotate: theta,
        })
    } else if (data.status === "CONFIRMED") {
        page.drawText("PAYÉE", {
            x: 240, y: 400, size: 44, font: bold,
            color: rgb(0.05, 0.55, 0.35), opacity: 0.12, rotate: degrees(-30),
        })
    }

    // ── Footer (fixed position at the page bottom — `y` is mid-page here) ──
    const centerText = (str: string, yy: number, size = 8, f: PDFFont = font, color = muted) => {
        const clean = latin1(str)
        page.drawText(clean, { x: (W - f.widthOfTextAtSize(clean, size)) / 2, y: yy, size, font: f, color })
    }

    // Thank-you + provenance lines sit just above the separator…
    centerText("Merci de votre confiance.", 96, 9, font, muted)
    centerText("Facture générée par Bayna — valable comme justificatif une fois payée.", 82, 8)
    // …the separator, then the seller contact block at the very bottom.
    page.drawLine({ start: { x: left, y: 68 }, end: { x: right, y: 68 }, thickness: 0.5, color: line })
    const contact = [
        [s.name, s.address].filter(Boolean).join(" — "),
        [s.phone ? `Tél: ${s.phone}` : null, s.email || null, s.website || null].filter(Boolean).join("  ·  "),
    ].filter((l) => l.length > 0)
    let cy = 38
    for (const l of contact) {
        centerText(l, cy, 8)
        cy -= 11
    }

    return doc.save()
}

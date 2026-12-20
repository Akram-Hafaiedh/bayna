# Bayna — Product Direction

> Source of truth for what Bayna is becoming. Read this before designing or building.
> Task-level tracking lives in `TODO.md`; this file is the *why* and the *what*.

## What Bayna is

A commerce platform for Tunisia: a marketplace where businesses sell, plus the
business suite that runs behind the sale. The long-term ambition is a
**business operating system for Tunisian companies** — not limited to building
materials. Construction materials is the beachhead market, not the ceiling.

Tagline direction: *"The clear space between every Tunisian buyer and seller."*
(Bayna / بين — "between" and "clear".)

## Who it serves

- **Shops & companies** (paying customers): run storefront, orders, stock, team,
  documents, money — one system instead of Excel + WhatsApp + paper.
- **Buyers**: individuals and professionals (contractors, resellers) who find,
  compare and order from Tunisian shops.
- **Platform admin**: Bayna staff tooling.

## The closed loop — the product in one picture

```
SELL SIDE                MONEY                 BUY SIDE
─────────                ─────                 ────────
Storefront ──► Order ──► Document ──► Client owes you
                          (devis/                  │
                           facture/BL/             ▼
                           reçu)            Payment received
                                                │
BUY SIDE                 STOCK                 │
────────                 ─────                 ▼
Provider ──► Purchase ──► Stock-in ──► Cost price ──► Margin
   ▲                                          │
   └──────── Expense / payment ───────────────┘

Everything feeds Reports: revenue, margin, receivables, payables, profit.
```

## Module map

### 1. Storefront & discovery (the wedge — distribution)
- Public shop storefronts, product catalog, search, compare.
- Buyer accounts, cart, checkout, order tracking.
- *Status: partially built — storefront and buyer dashboard are next.*

### 2. Orders & fulfilment
- Order inbox, accept/decline, fulfilment types (pickup/delivery), order detail.
- *Status: built for shops; needs the dashboard "work queue" treatment.*

### 3. Documents engine (paperwork — first suite module)
- Document types: **devis** (quote), **facture** (invoice), **bon de livraison**,
  **reçu** (receipt), credit notes/avoirs.
- Issued from orders or standalone; convertible (devis → facture).
- **Customizable**: per-business templates, logo, legal footer, numbering
  sequences (sequential per document type — legally required for factures).
- B2B vs B2C: document type is chosen per transaction; customer legal details
  (matricule fiscal etc.) captured only when a formal facture is needed.
- PDF generation; documents stored against order + customer, re-printable.

### 4. Parties — Clients & Providers
- Two directories (may merge into one "parties" model later — open question):
  - **Clients**: individuals + companies, order history, total spent,
    outstanding balance (receivables), payment terms.
  - **Providers**: suppliers, purchase history, what they supply,
    outstanding balance (payables), payment terms (30-day credit is the norm).
- Balances update automatically from orders, documents and purchases.

### 5. Purchases → stock
- Purchase orders / goods received per provider.
- Receiving posts **stock-in movements** to warehouses (movement ledger exists).
- Captures **cost price** per line → feeds margin calculations.

### 6. Expenses
- Simple categorized ledger: rent, wages, fuel, utilities, taxes, misc.
- Shop-level or business-level; receipt/reference per entry.
- Deliberately *not* double-entry — a clean log the accountant can consume.

### 7. Money movement
- **Payment types** — customizable per business: cash, bank transfer, cheque,
  Flouci/Konnect/PayMee mobile payment, credit (pay later), custom. Applied to
  both sales collections and purchases/payments.
- **Banks & accounts** — business bank accounts, cash registers (caisses);
  balances tracked per account.
- **Bank reconciliation** — match statements/transactions to recorded payments.
  *(Heavy module — phase it; start with account balances + manual matching.)*

### 8. Taxes
- **Multiple tax types** per business (TVA rates, timbre fiscal, etc.).
- Applied **per product** (default rate) or **overridden per document/line**.
- Tax totals shown on documents and reports.

### 9. Accounting-lite → operational journals
- Documents, payments, purchases and expenses **auto-generate journal entries**
  against an operational chart of accounts — *sales journal, purchases journal,
  treasury journal*.
- Entries link back to their source document/item (traceability).
- **Scope boundary**: operational bookkeeping that powers reports and keeps
  books clean for the accountant's export — NOT statutory accounting. VAT
  declarations, fiscal-year closing, legal journals formats, El Fatoora
  e-invoicing remain out of scope (accountant's territory / future integration).

### 10. Reports & exports
- This week/month: orders, revenue, margin, top products, dead stock.
- Receivables aging (who owes you, how overdue), payables aging.
- Profit = sales − cost of goods − expenses.
- **CSV/PDF export** for the accountant.

### 11. Plan gating
- Tiers exist (FREE / PRO / BUSINESS) with defined limits — enforcement and
  feature flags get wired as modules ship. Upgrade prompts at the moment of
  need (e.g., hitting the product limit).

## Explicitly out of scope (for now)

- Payroll/HR, timesheets, project billing.
- VAT declarations, statutory legal journals, fiscal year closing.
- El Fatoora / DigiGo e-invoicing integration (future partnership, not a build).
- Full double-entry general ledger with manual journal entries UI — journals
  are *generated* from operations, not hand-keyed.

## Design implications for the redesign

The back-office is becoming a **document- and data-dense ERP**, not a card
wall. The redesign must anticipate:

- **~10+ nav sections** per business (Today, Orders, Documents, Clients,
  Providers, Purchases, Stock, Expenses, Money, Reports, Team, Settings).
  The sidebar shell needs to scale — grouping/collapsing will matter.
- **Document-centric patterns**: lists of devis/factures with status
  (draft/issued/paid/overdue), sequential numbers, PDF preview, conversion
  actions (devis → facture → BL). Status pills with real semantics.
- **Ledger/table density**: entries, movements, balances — tight rows,
  inline amounts in TND, running balances, aging views.
- **Party profiles**: a client or provider page = identity + terms + balance
  + full transaction history in one place.
- **Money UI**: payment-type badges, account pickers, reconciliation
  match/unmatch states.
- **Tax UI**: rate pickers, per-line vs per-document application, totals
  breakdown (HT / TVA / TTC).
- **Brand**: mark = the "overlap-b" logo (teal `#0A2A30`/`#0E4F57` + amber
  `#E9A23B` intersection). Palette direction: deep teal ink + warm amber
  accent on light warm-neutral surfaces. Bilingual-ready (FR/AR), TND currency.
- **Buyer-facing side stays light and simple** — the density lives in the
  business suite; storefront/buyer dashboard remain clean and fast.

## Suggested build order

1. **Storefront + buyer dashboard** — distribution wedge (design first).
2. **Documents engine** — devis/facture/BL/reçu + numbering + PDF.
3. **Clients & Providers** with balances.
4. **Purchases → stock + cost price**.
5. **Expenses + payment types + banks/accounts**.
6. **Taxes + margin/P&L reports + exports**.
7. **Journals (auto-generated) + reconciliation** — the deep end, phased.
8. **Plan enforcement** woven in as each module lands.

## Open questions

- One "parties" model vs separate Clients/Providers lists.
- Document numbering scope: per shop vs per business.
- Which document types are per-shop vs business-level.
- Journal depth: how close to the accountant's expectations before export
  is "good enough" — needs validation with a real Tunisian accountant.

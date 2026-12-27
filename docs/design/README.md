# Bayna design mockups

Exported from the Claude design project on 26 Dec 2026. Reference only: the app never imports them.

**Keep this folder flat.** The mockups link to each other by file name and load `./_runtime`, so moving one into a subfolder breaks it. File prefixes and the tables below do the grouping.

## Viewing

From the project root:

```
node docs/design/serve.mjs
```

Then open <http://127.0.0.1:4100/>. Opening a file directly may not work, because some browsers block its scripts. `canvas.json` holds the original canvas positions and section titles.

## Which mockups match the website

These were remade from the finished pages on 26 Dec 2026, so they show exactly what the site shows, with sample names. They share `site.css`, the site's own styles, and also fit a phone when the window is narrow:

- **Public:** `Home`, `Search`, `Plans`, `Contact`, `Loader`
- **Storefront:** `Storefront-B`, `Storefront-Product-B`, `Storefront-Request-B`, `Phone-Store`, `Phone-Product`, `Phone-Request`
- **Account:** every `Account-` mockup except `Account-Menu`, plus `Phone-Account`
- **Sign-in:** `Auth-Verify`

`Loader` is the logo loader (`components/LogoLoader.tsx`): the first load of a section, and right after signing in. A Google or Facebook sign-in can use it too, once those exist.

All other mockups are the original export: a plan for pages that may differ or not exist yet. `Shop-Product-Edit`, `Shop-Warehouses` and `Shop-Taxes` were corrected on 27 Dec 2026 to say what the company shares and what each shop decides. The original versions of the remade ones are in the git history.

## Read first

| Mockup | What it settles |
|---|---|
| `Nav-Map` | Where every page goes in the new navigation, and why |
| `Main` | The shared shell, shown on the shop overview |
| `Switcher` | Moving between company and shops |

## Screens and routes

"Route" is the existing page for the same job. It does not mean the page matches the mockup yet. A dash means no page was found. All file names end in `.dc.html`.

### Shop: daily work (`/shop/[publicShopId]/...`)

| Mockup | Route |
|---|---|
| `Main`, `Shop-Overview-Empty` | `dashboard` |
| `Shop-Orders`, `Shop-Orders-Empty` | `orders` |
| `Shop-Products`, `Shop-Products-Empty` | `products` |
| `Shop-Product-Edit` | `products/new`, `products/[publicProductId]/edit` |
| `Shop-Inventory` | `inventory` |
| `Shop-Movements` | `inventory/history` |
| `Shop-Warehouses`, `Shop-Warehouse-Edit` | `inventory/warehouses` |
| `Shop-Taxes` | `taxes` |
| `Shop-Profile` | `profile` |
| `Shop-Team` | `team` |
| `Shop-Roles` | `roles` |
| `Shop-Activity` | `activity` |

### Shop: business suite (no routes yet)

| Area | Mockups |
|---|---|
| Sales documents, lists | `Shop-Quotes`, `Shop-Invoices`, `Shop-DeliveryNotes`, `Shop-CreditNotes`, `Shop-Receipts`, `Shop-Documents-Empty` |
| Sales documents, editors | `Shop-Quote-Edit`, `Shop-Invoice`, `Shop-DeliveryNote-Edit`, `Shop-CreditNote-Edit`, `Shop-Receipt-Edit` |
| Purchases, lists | `Shop-Purchases`, `Shop-GoodsReceipts`, `Shop-ProviderInvoices`, `Shop-ProviderCreditNotes`, `Shop-PaymentsMade` |
| Purchases, editors | `Shop-Purchase-Edit`, `Shop-Receiving` (goods receipt), `Shop-ProviderInvoice-Edit`, `Shop-ProviderCreditNote-Edit`, `Shop-PaymentMade-Edit` |
| Clients and providers | `Shop-Clients`, `Shop-Clients-Empty`, `Shop-Providers` |
| Money | `Shop-Payments`, `Shop-Expenses`, `Shop-Banks`, `Shop-Bank-Edit`, `Shop-Reports` |
| Accounting | `Shop-Accounting` (default accounts), `Shop-ChartOfAccounts`, `Shop-Journals` |
| Document settings | `Shop-DocDesign`, `Shop-Numbering` |

### Company (`/companies/[publicCompanyId]/...`)

| Mockup | Route |
|---|---|
| `Company-Overview` | the company root page |
| `Company-Shops` | `shops` |
| `Company-Team` | `team` |
| `Company-Roles` | `roles` |
| `Company-Profile` | `profile` |
| `Company-Activity` | `activity` |

### Account

| Mockup | Route |
|---|---|
| `Account-Profile` | `/profile` |
| `Account-Security` | `/profile/security` |
| `Account-Notifications` | `/profile/notifications` |
| `Account-Companies` | `/profile/companies` |
| `Account-Subscription` | `/profile/subscription` |
| `Account-Orders` | `/orders` |
| `Account-Order` | `/orders/[publicOrderId]` |
| `Account-Cart` | `/cart` with nothing in it (the filled page is `Storefront-Request-B`) |
| `Account-BecomeShop` | `/become-shop` |
| `Phone-Account` | `/orders` on a phone |
| `Account-Bell` | the notifications panel, open |
| `Account-Menu` | the avatar menu, now only in the back office |

### Sign-in and onboarding

| Mockup | Route |
|---|---|
| `Auth-Signin` | `/login` |
| `Auth-Signup` | `/register` |
| `Auth-Forgot` | `/forgot-password` |
| `Auth-Onboarding-Company` | `/onboarding/company` |
| `Auth-Onboarding-Type` | `/onboarding` |
| `Auth-Invite` | `/invite/[token]` |
| `Auth-Verify` | `/login`, second step (code from the authenticator app) |

### Storefront

Three versions exist. **Direction B with the side cart was chosen (December 2026).**

| Page | First version | Direction B |
|---|---|---|
| Shop page | `Storefront` | `Storefront-B` (side cart), `Storefront-B2` (no side cart) |
| Product and compare | `Storefront-Product` | `Storefront-Product-B` |
| Send request | `Storefront-Request` | `Storefront-Request-B` |

Built from Direction B: `/stores/[publicShopId]` (shop page, side cart) and `/compare/[slug]` (product and compare). `/cart` is the send request page; `/checkout` leads to it.

### Help

`Help-Center`, `Help-Article`, `Help-Contact`, `Help-Sent`, `Help-Ticket`. Only `/contact` exists today.

### Phone

| Area | Mockups |
|---|---|
| Back-office | `Mobile-Overview`, `Mobile-Menu`, `Phone-Orders`, `Phone-Order`, `Phone-Products`, `Phone-Stock`, `Phone-Quote`, `Phone-Company` |
| Storefront | `Phone-Store`, `Phone-Product`, `Phone-Request` |

## Not covered

There are no mockups for the platform admin pages (`/admin/...`).

The terms, privacy and "page not found" pages have no mockups either. They share the storefront's header and footer (`components/storefront/StoreFrame.tsx`).

// lib/money.ts
// Money formatter for the account area: amounts are DT decimals (the DB stores
// millimes as 3-decimal DT values, e.g. 1284.5), rendered fr-TN style — space as
// thousands separator, comma as decimal, always 3 decimals, always labelled HT/TTC.
// Example: formatMoney(1284.5) → "1 284,500 DT TTC"
export function formatMoney(amountDt: number, taxIncluded: boolean = true): string {
  return `${formatAmount(amountDt)} DT ${taxIncluded ? "TTC" : "HT"}`
}

// The number alone, for table columns whose heading already says HT or TTC: "1 284,500"
export function formatAmount(amountDt: number): string {
  const formatted = new Intl.NumberFormat("fr-TN", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  }).format(amountDt)

  // fr-TN already uses a narrow no-break space for grouping and a comma for decimals;
  // normalize the grouping to a regular space for consistency across browsers.
  return formatted.replace(/[\u00A0\u202F]/g, " ")
}

// Example pair for UI hints (the profile "Prices" row shows one of these)
export function formatMoneyExample(): { ttc: string; ht: string } {
  return {
    ttc: formatMoney(1284.5, true), // "1 284,500 DT TTC"
    ht: formatMoney(1284.5 / 1.19, false), // the same price before TVA 19%: "1 079,412 DT HT"
  }
}

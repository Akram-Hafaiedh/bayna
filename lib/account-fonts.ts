// lib/account-fonts.ts
// Font loaders for the account area only: Manrope (body), IBM Plex Mono (figures),
// Bricolage Grotesque (page titles), IBM Plex Sans Arabic (Arabic text).
// Scoped via CSS variables so they don't affect the rest of the app.
import { Manrope, IBM_Plex_Mono, Bricolage_Grotesque, IBM_Plex_Sans_Arabic } from "next/font/google"

export const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-account-manrope",
  display: "swap",
})

export const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-account-plex-mono",
  display: "swap",
})

export const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-account-bricolage",
  display: "swap",
})

export const plexArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-account-plex-arabic",
  display: "swap",
})

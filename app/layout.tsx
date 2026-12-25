import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Providers from "@/components/Providers";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "Bayna", template: "%s · Bayna" },
  description: "Compare construction material and auto part prices across shops in Tunisia.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // suppressHydrationWarning on <html>: the auth locale script sets lang/dir
  // from the bayna_locale cookie before hydration (same pattern as next-themes).
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        {/* Locale boot: applies lang/dir from the bayna_locale cookie before first
            paint on every route — the account area is localized and the user menu's
            language switcher can be used from any signed-in page. Lives in the root
            layout so it is never re-rendered — and never warned about — on
            client-side navigations. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var m=document.cookie.match(/(?:^|; )bayna_locale=(en|fr|ar)/);var l=m?m[1]:"";if(l){document.documentElement.lang=l;document.documentElement.dir=l==="ar"?"rtl":"ltr";}}catch(e){}`,
          }}
        />
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}

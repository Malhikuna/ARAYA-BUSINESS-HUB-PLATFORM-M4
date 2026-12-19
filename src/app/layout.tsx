import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Source_Sans_3 } from "next/font/google";
import { M3_PARTNER_GUARD_SCRIPT_URL } from "@/lib/auth/auth-session";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta-sans",
  subsets: ["latin"],
});

const sourceSans3 = Source_Sans_3({
  variable: "--font-source-sans-3",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Araya Business Hub — Penawaran & Tagihan",
  description:
    "Araya Business Hub: pengelolaan katalog produk & jasa, pelanggan, penawaran, dan tagihan penjualan.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${plusJakartaSans.variable} ${sourceSans3.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        {children}
        {/* Guard penangguhan partner M3: dimuat dengan defer agar fail-open bila server M3 belum tersedia */}
        <script src={M3_PARTNER_GUARD_SCRIPT_URL} defer />
      </body>
    </html>
  );
}

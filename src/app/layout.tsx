import type { Metadata } from "next";
import { Atkinson_Hyperlegible_Next } from "next/font/google";
import "./globals.css";

// Atkinson Hyperlegible keeps names, 1/l/I and 0/O distinct: the page is mostly names and day counts.
const atkinson = Atkinson_Hyperlegible_Next({
  variable: "--font-atkinson",
  subsets: ["latin", "latin-ext"],
  // Next.js has no size-matched fallback for this family yet; skip it instead of warning on every build.
  adjustFontFallback: false,
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
});

export const metadata: Metadata = {
  title: "Stuck candidates",
  description:
    "Turn this week's Discovered export into one ready-to-send email per hiring manager, listing every stuck candidate. Your file stays on your computer.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${atkinson.variable} h-full antialiased`}>
      <body className="min-h-full font-sans text-base text-ink">{children}</body>
    </html>
  );
}

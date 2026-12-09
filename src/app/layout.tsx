import type { Metadata } from "next";
import { IBM_Plex_Sans } from "next/font/google";
import "./globals.css";

// The page is mostly names and day counts. IBM Plex Sans keeps them apart: its zero is plain (no slash)
// but narrower than O, and its capital I has serifs, so 1, l and I differ.
const plex = IBM_Plex_Sans({
  variable: "--font-plex",
  subsets: ["latin", "latin-ext"],
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
});

export const metadata: Metadata = {
  title: "Stuck candidates",
  description:
    "Turn this week's Discovered export into one ready-to-send email per hiring manager, listing every stuck candidate. Your file stays on your computer.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${plex.variable} h-full antialiased`}>
      <body className="min-h-full font-sans text-base text-ink">{children}</body>
    </html>
  );
}

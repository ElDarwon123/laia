import type { Metadata, Viewport } from "next";
import { Bowlby_One, Geist_Mono, Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-aeonik-pro",
  subsets: ["latin"],
  weight: ["500", "700"],
});

const bowlby = Bowlby_One({
  variable: "--font-lateral",
  subsets: ["latin"],
  weight: "400",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Laia — Apuntes Jerárquicos y Dashcards",
  description:
    "Toma apuntes en outliner estilo RemNote y genera flashcards con repetición espaciada automáticamente.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${inter.variable} ${bowlby.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-[100dvh] flex flex-col bg-[#dceeff] text-black">
        {children}
      </body>
    </html>
  );
}

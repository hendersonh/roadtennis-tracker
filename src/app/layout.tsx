import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Road Tennis Tracker - Barbados Tournament Standings & ELO Rankings",
  description: "Manage Barbados Road Tennis tournaments, view real-time brackets, and track player standings with custom ELO calculations and walkover protection.",
  keywords: ["Road Tennis", "Barbados", "ELO Rankings", "Tournament Bracket Tracker", "Sports Analytics"],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable}`}
    >
      <body>
        {children}
      </body>
    </html>
  );
}

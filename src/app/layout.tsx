import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Header } from "@/components/header";
import { SITE } from "@/lib/config";
import Link from "next/link";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: `${SITE.name} — matchs et tournois compétitifs`, template: `%s · ${SITE.name}` },
  description: "Affronte d'autres joueurs en 1v1 et en tournois sur Fortnite et Clash Royale.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <Header />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
        <footer className="border-t border-line py-6 text-center text-xs text-muted">
          <p>
            {SITE.name} · Réservé aux personnes majeures (18+) · Jeu d&apos;adresse : joue de manière responsable.
          </p>
          <p className="mt-1 space-x-3">
            <Link href="/terms" className="hover:text-white">Conditions</Link>
            <Link href="/responsible" className="hover:text-white">Jeu responsable</Link>
          </p>
          <p className="mt-2 opacity-70">
            Fortnite et Clash Royale sont des marques de leurs propriétaires respectifs. Ce site n&apos;est ni affilié ni approuvé par Epic Games ou Supercell.
          </p>
        </footer>
      </body>
    </html>
  );
}

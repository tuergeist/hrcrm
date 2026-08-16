import type { Metadata } from "next";
import Link from "next/link";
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
  title: "HR CRM",
  description: "Outbound CRM für people done right GmbH",
};

const NAV_LINKS = [
  { href: "/today", label: "Heute" },
  { href: "/pipeline", label: "Pipeline" },
  { href: "/companies/new", label: "Neue Firma" },
  { href: "/follow-ups", label: "Follow-ups" },
  { href: "/scraper", label: "Scraper" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/companies/closed", label: "Archiv" },
];

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="de"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <header className="border-b bg-background">
          <nav className="mx-auto flex max-w-6xl items-center gap-6 px-6 py-3">
            <span className="font-semibold">HR CRM</span>
            <ul className="flex min-w-0 flex-nowrap gap-4 overflow-x-auto text-sm">
              {NAV_LINKS.map((link) => (
                <li key={link.href} className="shrink-0">
                  <Link
                    href={link.href}
                    className="whitespace-nowrap text-muted-foreground hover:text-foreground"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-6">
          {children}
        </main>
      </body>
    </html>
  );
}

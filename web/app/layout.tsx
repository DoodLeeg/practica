import type { Metadata } from "next";
import Link from "next/link";

import "./globals.css";

export const metadata: Metadata = {
  title: "Командировки — ассистент",
  description:
    "Учебный веб-ассистент по учёту командировок: заявки, согласование, расходы и авансовый отчёт.",
};

const navigation = [
  { href: "/", label: "Обзор" },
  { href: "/trips", label: "Командировки" },
  { href: "/reference", label: "Справочники" },
  { href: "/chat", label: "Чат с ассистентом" },
];

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ru" className="h-full">
      <body className="flex min-h-full flex-col bg-slate-50 text-slate-900">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
            <Link href="/" className="text-base font-semibold tracking-tight">
              Командировки
            </Link>
            <nav aria-label="Основная навигация" className="flex flex-wrap gap-1">
              {navigation.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="rounded-lg px-3 py-1.5 text-sm text-slate-700 transition hover:bg-slate-100 hover:text-slate-950"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>

        <footer className="border-t border-slate-200 bg-white">
          <p className="mx-auto max-w-5xl px-4 py-3 text-xs text-slate-500">
            Учебный проект. Данные и курсы валют — демонстрационные.
          </p>
        </footer>
      </body>
    </html>
  );
}

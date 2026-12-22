import type { Metadata, Viewport } from "next";
import { PwaInstallProvider } from "@/components/pwa-install";
import "./caderno-2026-10.css";

export const metadata: Metadata = {
  title: "Caderno PMBA",
  description: "Seu edital da PMBA organizado para estudar, resumir e revisar.",
  other: {
    "codex-preview": "development",
  },
  applicationName: "Caderno PMBA",
  appleWebApp: { capable: true, title: "Caderno PMBA", statusBarStyle: "default" },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
    apple: "/pwa/icon-180.png",
  },
};

export const viewport: Viewport = { themeColor: "#f5f9ff" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="antialiased"><PwaInstallProvider>{children}</PwaInstallProvider></body>
    </html>
  );
}

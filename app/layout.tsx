import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { SettingsApplier } from "@/components/SettingsApplier";
import { siteConfig } from "@/lib/config";

export const metadata: Metadata = {
  title: { default: siteConfig.name, template: `%s · ${siteConfig.name}` },
  description: siteConfig.description,
  appleWebApp: { capable: true, title: siteConfig.name, statusBarStyle: "black-translucent" },
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#08080c", viewportFit: "cover", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="hr">
      <body className="min-h-screen antialiased">
        <SettingsApplier />
        <Navbar />
        <main className="pb-[calc(env(safe-area-inset-bottom)+6.5rem)] md:pb-10 md:pl-[84px] lg:pl-[232px]">{children}</main>
      </body>
    </html>
  );
}

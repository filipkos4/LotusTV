"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "./Logo";
import { siteConfig } from "@/lib/config";

export function Navbar() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-colors ${
        scrolled || open ? "bg-bg/95 backdrop-blur border-b border-border" : "bg-gradient-to-b from-black/80 to-transparent"
      }`}
    >
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 md:px-8">
        <div className="flex items-center gap-8">
          <Logo />
          <ul className="hidden gap-6 md:flex">
            {siteConfig.nav.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={`text-sm transition-colors hover:text-fg ${pathname === item.href ? "text-fg font-semibold" : "text-muted"}`}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-center gap-3">
          <Link href="/search" aria-label="Pretraga" className="rounded-full p-2 text-muted hover:bg-surface-2 hover:text-fg">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          </Link>
          <button className="hidden rounded-md bg-accent px-4 py-1.5 text-sm font-semibold hover:bg-accent/90 md:block">
            Prijava
          </button>
          <button
            className="rounded-md p-2 text-muted hover:text-fg md:hidden"
            aria-label="Izbornik"
            onClick={() => setOpen((v) => !v)}
          >
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2">
              {open ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </nav>

      {open && (
        <ul className="space-y-1 border-t border-border px-4 pb-4 pt-2 md:hidden">
          {siteConfig.nav.map((item) => (
            <li key={item.href}>
              <Link href={item.href} onClick={() => setOpen(false)} className="block rounded-md px-3 py-2 hover:bg-surface-2">
                {item.label}
              </Link>
            </li>
          ))}
          <li><button className="mt-2 w-full rounded-md bg-accent px-3 py-2 font-semibold">Prijava</button></li>
        </ul>
      )}
    </header>
  );
}

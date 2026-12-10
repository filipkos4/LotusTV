"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "./Logo";

const NAV = [
  { href: "/", label: "Početna", icon: "M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" },
  { href: "/search", label: "Pretraga", icon: "M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm9 16-4-4" },
  { href: "/my-list", label: "Moja lista", icon: "M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z" },
  { href: "/settings", label: "Postavke", icon: "M4 7h10M4 17h6m4 0h6M18 7h2M14 4v6m-4 4v6" },
];

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));
// rute s kosom crtom na kraju (statični izvoz)
const to = (href: string) => (href === "/" ? "/" : href + "/");

export function Navbar() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 30);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-50 pt-[env(safe-area-inset-top)] transition-all duration-300 ${
          scrolled ? "bg-bg/75 shadow-lg shadow-black/30 backdrop-blur-xl" : "bg-gradient-to-b from-black/70 to-transparent"
        }`}
      >
        <nav className="mx-auto flex h-14 max-w-[1600px] items-center justify-between px-4 md:h-16 md:px-10">
          <div className="flex items-center gap-10">
            <Logo />
            <ul className="hidden gap-1 md:flex">
              {NAV.map((n) => (
                <li key={n.href}>
                  <Link
                    href={to(n.href)}
                    className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
                      isActive(pathname, n.href) ? "bg-white/10 text-fg" : "text-muted hover:text-fg"
                    }`}
                  >
                    {n.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <Link href="/search/" aria-label="Pretraga" className="rounded-full p-2 text-fg/80 hover:bg-white/10 md:hidden">
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d={NAV[1].icon} /></svg>
          </Link>
        </nav>
      </header>

      {/* Donja traka na mobitelu (kao u iOS aplikacijama) */}
      <nav className="fixed inset-x-0 bottom-0 z-50 border-t border-white/5 bg-bg/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
        <ul className="grid grid-cols-4">
          {NAV.map((n) => {
            const active = isActive(pathname, n.href);
            return (
              <li key={n.href}>
                <Link href={to(n.href)} className={`flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium ${active ? "text-accent" : "text-muted"}`}>
                  <svg viewBox="0 0 24 24" className="h-6 w-6" fill={active && n.href !== "/search" && n.href !== "/settings" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d={n.icon} />
                  </svg>
                  {n.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}

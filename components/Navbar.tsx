"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Logo } from "./Logo";
import { selection } from "@/lib/haptics";
import { hasNativeTabBar, setTabBarDesktop, TabBar } from "@/lib/tabbar";

const NAV = [
  { href: "/", label: "Početna", symbol: "house", activeSymbol: "house.fill", icon: "M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" },
  { href: "/search", label: "Pretraga", symbol: "magnifyingglass", activeSymbol: "magnifyingglass", icon: "M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm9 16-4-4" },
  { href: "/my-list", label: "Biblioteka", symbol: "books.vertical", activeSymbol: "books.vertical.fill", icon: "M5 7h14M7 4h10M4 10h16v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" },
  { href: "/settings", label: "Profil", symbol: "person.crop.circle", activeSymbol: "person.crop.circle.fill", icon: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9a7 7 0 0 1 14 0" },
];

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));
// rute s kosom crtom na kraju (statični izvoz)
const to = (href: string) => (href === "/" ? "/" : href + "/");

export function Navbar() {
  const pathname = usePathname();
  const activeIndex = NAV.findIndex((n) => isActive(pathname, n.href));
  const [scrolled, setScrolled] = useState(false);
  const router = useRouter();

  // iOS aplikacija: prava (nativna) Liquid Glass traka umjesto web trake
  const [native, setNative] = useState(false);
  const indexRef = useRef(activeIndex);
  indexRef.current = activeIndex;
  useEffect(() => {
    if (!hasNativeTabBar()) return;
    setNative(true);
    TabBar.configure({
      items: NAV.map((n) => ({ label: n.label, symbol: n.symbol, activeSymbol: n.activeSymbol })),
      selected: indexRef.current,
    }).catch(() => setNative(false));
    const h = TabBar.addListener("select", ({ index }) => {
      const href = to(NAV[index].href);
      // dodir na karticu na kojoj već jesi: na vrh stranice
      if (window.location.pathname === href && !window.location.search) window.scrollTo({ top: 0, behavior: "smooth" });
      else router.push(href);
    });
    const mq = window.matchMedia("(min-width: 768px)");
    const f = () => setTabBarDesktop(mq.matches);
    f();
    mq.addEventListener("change", f);
    return () => {
      h.then((x) => x.remove()).catch(() => {});
      mq.removeEventListener("change", f);
    };
  }, [router]);
  useEffect(() => {
    if (native) TabBar.select({ index: activeIndex }).catch(() => {});
  }, [native, activeIndex]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 30);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-50 hidden pt-[env(safe-area-inset-top)] transition-all duration-300 md:block ${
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

      {/* Plutajuća "Liquid Glass" traka na mobitelu: staklena leća klizi do odabrane kartice */}
      {!native && <nav className="pointer-events-none fixed inset-x-0 bottom-0 z-50 px-4 pb-[calc(env(safe-area-inset-bottom)+0.4rem)] md:hidden">
        <div className="glass glass-shine pointer-events-auto relative mx-auto max-w-md rounded-[2rem] p-1.5">
          {activeIndex >= 0 && (
            <span
              aria-hidden
              className="glass-lens absolute bottom-1.5 top-1.5 rounded-[1.6rem] transition-all duration-500 ease-[cubic-bezier(.3,1.4,.5,1)]"
              style={{ left: `calc(0.375rem + ${activeIndex} * (100% - 0.75rem) / 4)`, width: "calc((100% - 0.75rem) / 4)" }}
            />
          )}
          <ul className="relative grid grid-cols-4">
            {NAV.map((n) => {
              const active = isActive(pathname, n.href);
              return (
                <li key={n.href}>
                  <Link
                    href={to(n.href)}
                    onClick={() => selection()}
                    className={`flex flex-col items-center gap-0.5 rounded-[1.6rem] py-2 text-[11px] font-semibold transition active:scale-90 ${active ? "text-fg" : "text-fg/65"}`}
                  >
                    <svg viewBox="0 0 24 24" className={`h-[26px] w-[26px] transition-transform duration-300 ${active ? "scale-110" : ""}`} fill={active && n.href !== "/search" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d={n.icon} />
                    </svg>
                    {n.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </nav>}
    </>
  );
}

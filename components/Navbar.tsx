"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Logo, LotusIcon } from "./Logo";
import { selection } from "@/lib/haptics";
import { hasNativeTabBar, setTabBarDesktop, TabBar } from "@/lib/tabbar";

const NAV = [
  { href: "/", label: "Početna", symbol: "house", activeSymbol: "house.fill", icon: "M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" },
  { href: "/search", label: "Pretraga", symbol: "magnifyingglass", activeSymbol: "magnifyingglass", icon: "M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm9 16-4-4" },
  { href: "/my-list", label: "Biblioteka", symbol: "books.vertical", activeSymbol: "books.vertical.fill", icon: "M5 7h14M7 4h10M4 10h16v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" },
  { href: "/settings", label: "Profil", symbol: "person.crop.circle", activeSymbol: "person.crop.circle.fill", icon: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9a7 7 0 0 1 14 0" },
];

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href) || (href === "/settings" && path.startsWith("/stats")));
// rute s kosom crtom na kraju (statični izvoz)
const to = (href: string) => (href === "/" ? "/" : href + "/");

export function Navbar() {
  const pathname = usePathname();
  const activeIndex = NAV.findIndex((n) => isActive(pathname, n.href));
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

  return (
    <>
      {/* iPad / Mac: bočna traka (uska s ikonama, šira s nazivima na velikom ekranu) */}
      <aside className="fixed inset-y-0 left-0 z-50 hidden w-[84px] flex-col border-r border-white/[.06] bg-[#0b0b0d]/90 pb-6 pt-[calc(env(safe-area-inset-top)+1.25rem)] backdrop-blur-2xl md:flex lg:w-[232px]">
        <div className="mb-8 flex justify-center px-4 lg:justify-start lg:px-6">
          <span className="lg:hidden"><Link href="/" aria-label="Početna"><LotusIcon className="h-9 w-9" /></Link></span>
          <span className="hidden lg:block"><Logo /></span>
        </div>
        <ul className="flex flex-col gap-1.5 px-3">
          {NAV.map((n) => {
            const active = isActive(pathname, n.href);
            return (
              <li key={n.href}>
                <Link
                  href={to(n.href)}
                  onClick={() => selection()}
                  title={n.label}
                  className={`group flex flex-col items-center gap-1 rounded-2xl px-2 py-2.5 text-[11px] font-semibold transition lg:flex-row lg:gap-3.5 lg:px-3.5 lg:text-[15px] ${
                    active ? "bg-white/[.1] text-fg" : "text-fg/55 hover:bg-white/[.06] hover:text-fg"
                  }`}
                >
                  <svg viewBox="0 0 24 24" className="h-[26px] w-[26px] shrink-0 lg:h-6 lg:w-6" fill={active && n.href !== "/search" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d={n.icon} />
                  </svg>
                  {n.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </aside>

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

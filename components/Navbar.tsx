"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { hasNativeTabBar, TabBar } from "@/lib/tabbar";

const NAV = [
  { href: "/", label: "Početna", symbol: "house", activeSymbol: "house.fill" },
  { href: "/search", label: "Pretraga", symbol: "magnifyingglass", activeSymbol: "magnifyingglass" },
  { href: "/my-list", label: "Biblioteka", symbol: "books.vertical", activeSymbol: "books.vertical.fill" },
  { href: "/settings", label: "Profil", symbol: "person.crop.circle", activeSymbol: "person.crop.circle.fill" },
];

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href) || (href === "/settings" && path.startsWith("/stats")));
// rute s kosom crtom na kraju (statični izvoz)
const to = (href: string) => (href === "/" ? "/" : href + "/");

/** Povezuje nativnu donju traku s adresama stranica */
export function Navbar() {
  const pathname = usePathname();
  const activeIndex = NAV.findIndex((n) => isActive(pathname, n.href));
  const router = useRouter();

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
    return () => {
      h.then((x) => x.remove()).catch(() => {});
    };
  }, [router]);
  useEffect(() => {
    if (native) TabBar.select({ index: activeIndex }).catch(() => {});
  }, [native, activeIndex]);

  return null;
}

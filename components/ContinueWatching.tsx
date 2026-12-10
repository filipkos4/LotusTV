"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useHideTabBar } from "@/lib/tabbar";
import { continueWatching, markWatched, onProgressChange, removeProgress, removeSeries, type ContinueItem } from "@/lib/progress";
import { useSettings } from "@/lib/settings";
import { titleHref, watchHref } from "@/lib/mappers";
import { Rail } from "./Rail";
import { tap } from "@/lib/haptics";
import { FadeImg } from "./FadeImg";

const mins = (s: number) => Math.max(1, Math.round(s / 60));

export function ContinueWatching() {
  const [settings] = useSettings();
  const [items, setItems] = useState<ContinueItem[]>([]);
  const [menu, setMenu] = useState<ContinueItem | null>(null);

  useEffect(() => {
    const load = () => setItems(continueWatching());
    load();
    return onProgressChange(load);
  }, [settings.cwWatchedAt, settings.cwMax, settings.cwShowNext]);

  if (!settings.cwShow || items.length === 0) return null;

  return (
    <>
      <Rail title="Nastavi gledati">
        {items.map((e) => {
          const pct = e.duration > 0 ? Math.min(100, (e.time / e.duration) * 100) : 0;
          return (
            <div key={e.metaId} className="relative w-[80vw] max-w-[360px] shrink-0 snap-start sm:w-80">
              <Link href={watchHref(e.type, e.metaId, e.videoId, true)} onClick={() => tap("medium")} className="group block transition active:scale-[0.98]">
                <div className="relative aspect-[16/9.4] overflow-hidden rounded-[1.4rem] bg-surface-2 shadow-xl shadow-black/50 ring-1 ring-white/10 transition group-hover:ring-accent/70">
                  {e.poster && (
                    <FadeImg src={e.poster} alt="" className="h-full w-full object-cover duration-500 group-hover:scale-105" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/35 via-50% to-transparent" />
                  <span className={`absolute right-3 top-3 rounded-xl px-2.5 py-1 text-[12px] font-bold tracking-wide ${e.isNext ? "bg-accent shadow-lg" : "glass-lite"}`}>
                    {e.isNext ? "Sljedeća" : pct >= 1 ? `${Math.round(pct)}% pogledano` : "Započeto"}
                  </span>
                  <div className="absolute inset-x-4 bottom-3">
                    <p className="text-[12px] font-extrabold tracking-wide text-fg/90">{e.label}</p>
                    <p className="line-clamp-1 text-lg font-extrabold leading-tight">{e.name}</p>
                    <p className="line-clamp-1 text-[13px] font-semibold text-fg/60">
                      {e.episodeTitle ?? (e.duration > 0 && e.time > 0 ? `još ${mins(e.duration - e.time)} min` : "Nova epizoda")}
                    </p>
                    <div className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-white/15">
                      <div className="h-full rounded-full bg-fg" style={{ width: `${Math.max(pct, e.isNext ? 0 : 3)}%` }} />
                    </div>
                  </div>
                </div>
              </Link>
              <button
                onClick={() => setMenu(e)}
                className="glass-lite absolute left-3 top-3 flex h-8 w-8 items-center justify-center rounded-full text-base leading-none active:scale-90 transition"
                aria-label="Više opcija"
              >
                ⋯
              </button>
            </div>
          );
        })}
      </Rail>

      {menu && (
        <ActionSheet title={menu.name} subtitle={menu.label} onClose={() => setMenu(null)}>
          <SheetLink href={watchHref(menu.type, menu.metaId, menu.videoId, true)}>▶ {menu.time > 0 ? "Nastavi gledati" : "Pusti"}</SheetLink>
          <SheetLink href={titleHref(menu.type, menu.metaId)}>Otvori seriju</SheetLink>
          {!menu.isNext && (
            <SheetButton onClick={() => { markWatched(menu.videoId); setMenu(null); }}>
              Označi kao pogledano{menu.next ? ` (pa ${menu.next.label})` : ""}
            </SheetButton>
          )}
          {menu.time > 0 && (
            <SheetButton onClick={() => { removeProgress(menu.videoId); setMenu(null); }}>Počni epizodu ispočetka</SheetButton>
          )}
          <SheetButton danger onClick={() => { removeSeries(menu.metaId); setMenu(null); }}>Ukloni iz „Nastavi gledati”</SheetButton>
        </ActionSheet>
      )}
    </>
  );
}

export function ActionSheet({ title, subtitle, onClose, children }: { title: string; subtitle?: string; onClose: () => void; children: React.ReactNode }) {
  useHideTabBar();
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  // portal: iznad donje trake (inače je zarobljen ispod nje)
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md animate-fadeup rounded-t-3xl bg-surface p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] ring-1 ring-white/10 sm:rounded-3xl"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20 sm:hidden" />
        <div className="px-3 pb-3">
          <p className="font-bold">{title}</p>
          {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
        </div>
        <div className="overflow-hidden rounded-2xl bg-surface-2">{children}</div>
        <button onClick={onClose} className="mt-2 w-full rounded-2xl bg-surface-2 py-3.5 font-semibold">Odustani</button>
      </div>
    </div>,
    document.body,
  );
}

const sheetRow = "block w-full border-b border-white/5 px-4 py-3.5 text-left last:border-0 active:bg-white/5 hover:bg-white/5";
function SheetLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className={sheetRow}>{children}</Link>;
}
function SheetButton({ onClick, danger, children }: { onClick: () => void; danger?: boolean; children: React.ReactNode }) {
  return <button onClick={onClick} className={`${sheetRow} ${danger ? "text-accent-soft" : ""}`}>{children}</button>;
}

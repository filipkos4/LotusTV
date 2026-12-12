"use client";

import Link from "next/link";
import { FadeImg } from "./FadeImg";
import type { ScheduleItem } from "@/lib/notify";

const DAYS = ["Ned", "Pon", "Uto", "Sri", "Čet", "Pet", "Sub"];

/** "Danas", "Sutra", "Jučer" ili "Pet 12.12." */
export function whenText(date: string) {
  const d = new Date(`${date}T12:00:00`);
  const today = new Date(); today.setHours(12, 0, 0, 0);
  const diff = Math.round((d.getTime() - today.getTime()) / 864e5);
  if (diff === 0) return "Danas";
  if (diff === 1) return "Sutra";
  if (diff === -1) return "Jučer";
  return `${DAYS[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}.`;
}

/** Kartica epizode iz rasporeda (nova ili nadolazeća) */
export function ScheduleCard({ x, fresh }: { x: ScheduleItem; fresh?: boolean }) {
  return (
    <Link href={x.href} className="group relative block w-[64vw] max-w-[300px] shrink-0 snap-start active:scale-[0.98] transition sm:w-72">
      <div className="shimmer relative aspect-video overflow-hidden rounded-[1.3rem] ring-1 ring-white/10">
        {(x.backdrop ?? x.poster) && <FadeImg src={x.backdrop ?? x.poster} alt="" loading="lazy" className="h-full w-full object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/20 to-transparent" />
        <span className={`absolute left-3 top-3 rounded-xl px-2.5 py-1 text-[12px] font-bold ${fresh ? "bg-accent" : "glass-lite"}`}>
          {fresh ? `Novo · ${whenText(x.date)}` : whenText(x.date)}
        </span>
        <div className="absolute inset-x-3 bottom-2.5">
          <p className="text-[12px] font-extrabold text-fg/85">S{x.season} E{x.episode}{x.title && !/^Episode \d+$/i.test(x.title) ? ` · ${x.title}` : ""}</p>
          <p className="line-clamp-1 font-extrabold">{x.name}</p>
        </div>
      </div>
    </Link>
  );
}

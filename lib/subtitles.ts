import { gunzipSync } from "zlib";

/** Dekodira titlove: UTF-8, a ako nije ispravan UTF-8 onda windows-1250 (hrvatski/srpski titlovi) */
export function decodeSubtitle(buf: Buffer): string {
  if (buf[0] === 0x1f && buf[1] === 0x8b) buf = gunzipSync(buf);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf).replace(/^﻿/, "");
  } catch {
    return new TextDecoder("windows-1250").decode(buf);
  }
}

/** SRT → WebVTT (preglednik razumije samo VTT) */
export function toVtt(text: string): string {
  const t = text.replace(/\r\n?/g, "\n").trim();
  if (t.startsWith("WEBVTT")) return t;
  const body = t
    // 00:01:02,345 → 00:01:02.345
    .replace(/(\d{1,2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2")
    // ukloni redne brojeve ispred vremena
    .replace(/^\d+\n(?=\d{1,2}:\d{2}:\d{2}\.\d{3} -->)/gm, "")
    // {\an8} i slične ASS oznake
    .replace(/\{\\[^}]*\}/g, "");
  return "WEBVTT\n\n" + body + "\n";
}

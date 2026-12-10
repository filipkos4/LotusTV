import { getBytes } from "./http";

async function gunzip(bytes: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream("gzip");
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Dekodira titlove: UTF-8, a ako nije ispravan UTF-8 onda windows-1250 (hrvatski/srpski titlovi) */
export async function decodeSubtitle(bytes: Uint8Array): Promise<string> {
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = await gunzip(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^﻿/, "");
  } catch {
    return new TextDecoder("windows-1250").decode(bytes);
  }
}

/** SRT → WebVTT (preglednik razumije samo VTT) */
export function toVtt(text: string): string {
  const t = text.replace(/\r\n?/g, "\n").trim();
  if (t.startsWith("WEBVTT")) return t;
  const body = t
    .replace(/(\d{1,2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2")
    .replace(/^\d+\n(?=\d{1,2}:\d{2}:\d{2}\.\d{3} -->)/gm, "")
    .replace(/\{\\[^}]*\}/g, "");
  return "WEBVTT\n\n" + body + "\n";
}

/** Preuzmi titl s addona i vrati lokalni URL (blob) koji <track> može učitati */
export async function subtitleBlobUrl(url: string): Promise<string> {
  const text = await decodeSubtitle(await getBytes(url));
  return URL.createObjectURL(new Blob([toVtt(text)], { type: "text/vtt" }));
}

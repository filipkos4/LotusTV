"use client";

// Sigurnosna kopija svih podataka aplikacije (lotus:* u localStorage).

/** Kopija kao JSON (bez stanja sinkronizacije, koje vrijedi samo za ovaj uređaj) */
export function exportData(): string {
  const out: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    if (k.startsWith("lotus:") && k !== "lotus:syncBase") out[k] = localStorage.getItem(k)!;
  }
  return JSON.stringify({ app: "LotusTV", version: 1, date: new Date().toISOString(), data: out }, null, 1);
}

export const backupFileName = () => `lotustv-kopija-${new Date().toISOString().slice(0, 10)}.json`;

/** Provjeri kopiju; vraća podatke ili null ako to nije LotusTV kopija */
export function parseBackup(json: string): Record<string, string> | null {
  try {
    const parsed = JSON.parse(json);
    if (parsed?.app !== "LotusTV" || typeof parsed.data !== "object" || !parsed.data) return null;
    return parsed.data as Record<string, string>;
  } catch {
    return null;
  }
}

/** Upiši kopiju (zamjenjuje postojeće vrijednosti); nakon toga treba ponovno učitati aplikaciju */
export function applyBackup(data: Record<string, string>) {
  for (const [k, v] of Object.entries(data)) if (k.startsWith("lotus:") && typeof v === "string") localStorage.setItem(k, v);
}

/** Obriši zadane ključeve ili sve podatke aplikacije */
export function wipeData(keys: string[] | "all") {
  if (keys === "all") Object.keys(localStorage).filter((k) => k.startsWith("lotus:")).forEach((k) => localStorage.removeItem(k));
  else keys.forEach((k) => localStorage.removeItem(k));
}

/**
 * Ponovno pokreni aplikaciju od početne. Na iOS-u Capacitor za svaku adresu bez
 * nastavka (npr. /settings/) poslužuje početnu index.html, pa bi reload na drugoj
 * stranici učitao krivu stranicu i aplikacija bi stala.
 */
export function restartApp() {
  location.replace("/");
}

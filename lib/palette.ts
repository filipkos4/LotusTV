"use client";

// Boja prema seriji: iz slike se izračuna dominantna, zasićena boja (kao Apple Music / TV).
// Slika se crta u mali canvas; TMDB slike dopuštaju CORS. Ako ne uspije, vraća null.

const cache = new Map<string, string | null>();

function toHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

/** Vrati "h s% l%" boju pogodnu za tamnu pozadinu, ili null */
export function imageTint(src: string | undefined): Promise<string | null> {
  if (!src || typeof window === "undefined") return Promise.resolve(null);
  if (cache.has(src)) return Promise.resolve(cache.get(src)!);
  return new Promise((resolve) => {
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.decoding = "async";
    const done = (v: string | null) => { cache.set(src, v); resolve(v); };
    im.onerror = () => done(null);
    im.onload = () => {
      try {
        const W = 32, H = 18;
        const c = document.createElement("canvas");
        c.width = W; c.height = H;
        const ctx = c.getContext("2d", { willReadFrequently: true })!;
        ctx.drawImage(im, 0, 0, W, H);
        const px = ctx.getImageData(0, 0, W, H).data;
        // histogram po nijansi (12 košarica), težina = zasićenost × "živost"
        const bins = Array.from({ length: 12 }, () => ({ w: 0, h: 0, s: 0 }));
        for (let i = 0; i < px.length; i += 4) {
          const [h, s, l] = toHsl(px[i], px[i + 1], px[i + 2]);
          if (l < 0.08 || l > 0.92) continue;
          const w = s * (1 - Math.abs(l - 0.5) * 1.4);
          const b = bins[Math.floor(h / 30) % 12];
          b.w += w; b.h += h * w; b.s += s * w;
        }
        const best = bins.reduce((a, b) => (b.w > a.w ? b : a));
        if (best.w < 1.5) return done(null);
        const h = Math.round(best.h / best.w), s = Math.min(70, Math.round((best.s / best.w) * 100));
        done(`${h} ${Math.max(28, s)}% 22%`);
      } catch {
        done(null);
      }
    };
    im.src = src;
  });
}

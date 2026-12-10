"use client";

import { useState } from "react";

/** Slika koja se pojavi postupno (dok se učitava, ispod je svjetlucava podloga) */
export function FadeImg({ className = "", ...props }: React.ImgHTMLAttributes<HTMLImageElement>) {
  const [loaded, setLoaded] = useState(false);
  return (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img
      decoding="async"
      {...props}
      ref={(el) => { if (el?.complete && el.naturalWidth && !loaded) setLoaded(true); }}
      onLoad={(e) => { setLoaded(true); props.onLoad?.(e); }}
      className={`fade-img ${loaded ? "loaded" : ""} ${className}`}
    />
  );
}

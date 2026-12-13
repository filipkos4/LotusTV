import Link from "next/link";
import { siteConfig } from "@/lib/config";

export function LotusIcon({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M16 5c3 4 4 8 0 15-4-7-3-11 0-15Z" fill="#e11d48" />
      <path d="M16 20C12 14 8 12 3 12c1 6 6 9 13 8Z" fill="#fb7185" />
      <path d="M16 20c4-6 8-8 13-8-1 6-6 9-13 8Z" fill="#fb7185" />
      <path d="M5 23c4 2 18 2 22 0" stroke="#f5c56b" strokeWidth="2" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2 font-serif font-bold text-xl tracking-tight">
      <LotusIcon />
      <span>
        {siteConfig.name.replace("TV", "")}
        <span className="text-gold">TV</span>
      </span>
    </Link>
  );
}

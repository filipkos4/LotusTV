import Link from "next/link";

export function NoTmdb() {
  return (
    <div className="mx-4 mt-[calc(env(safe-area-inset-top)+6rem)] max-w-2xl rounded-2xl border border-gold/30 bg-gold/5 p-6 text-sm md:mx-auto">
      <p className="text-lg font-bold text-gold">Dodaj TMDB ključ</p>
      <p className="mt-2 text-fg/80">Za postere, opise, glumce s fotografijama i slike epizoda treba besplatan TMDB ključ.</p>
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-fg/80">
        <li>Registriraj se na themoviedb.org, zatim Settings → API.</li>
        <li>Kopiraj <b>API Read Access Token</b>.</li>
        <li>Zalijepi ga u <b>Postavke</b>.</li>
      </ol>
      <Link href="/settings/" className="mt-4 inline-block rounded-full bg-fg px-5 py-2 font-bold text-bg">Otvori Postavke</Link>
    </div>
  );
}

export function NoTmdb() {
  return (
    <div className="mx-auto mt-28 max-w-2xl rounded-2xl border border-gold/30 bg-gold/5 p-6 text-sm">
      <p className="text-lg font-bold text-gold">Dodaj TMDB ključ</p>
      <p className="mt-2 text-fg/80">
        Za postere, opise, glumce s fotografijama i slike epizoda treba besplatan TMDB ključ.
      </p>
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-fg/80">
        <li>Registriraj se na themoviedb.org, zatim Settings → API.</li>
        <li>Kopiraj <b>API Read Access Token</b>.</li>
        <li>U mapi projekta napravi datoteku <code>.env.local</code> s retkom <code>TMDB_API_KEY=tvoj_token</code>.</li>
        <li>Ponovno pokreni aplikaciju.</li>
      </ol>
    </div>
  );
}

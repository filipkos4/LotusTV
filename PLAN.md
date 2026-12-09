# C-Drama Streaming aplikacija: plan izrade

## 0. Važno: odakle dolaze video zapisi

Aplikacija neće skidati ni prikazivati piratske kopije, jer bi bila ilegalna i brzo ugašena. Gledanje u dobroj kvaliteti ide preko **legalnih izvora**:

| Izvor | Što daje | Cijena |
|---|---|---|
| **Službeni YouTube kanali** (Youku, iQIYI, Tencent Video/WeTV, Mango TV, Croton Media, Huace…) | Mnoge drame dostupne su **cijele i besplatno**, u 1080p (ponekad 4K), s engleskim titlovima | Besplatno, ugrađeni player (embed) |
| **TMDB API** | Naslovi, opisi, posteri, glumci, ocjene, žanrovi, svi C-drama naslovi | Besplatni API ključ |
| **TMDB „Watch Providers“** (podaci od JustWatcha) | Za svaku dramu prikazuje gdje se službeno gleda u Hrvatskoj (Netflix, Viki, iQIYI, WeTV, Prime…) | Besplatno |
| **Viki / iQIYI / WeTV** | Duboke poveznice koje otvaraju njihovu aplikaciju ili stranicu | Korisnikova pretplata |

Što to znači u praksi: drame koje imaju službeni YouTube upload gledaju se **unutar naše aplikacije**. Za sve ostale aplikacija pokazuje gdje se službeno gleda i otvara tu platformu jednim klikom.

---

## 1. Tehnologije (stack)

- **Frontend (web + mobitel):** Next.js 15 (React, TypeScript) + Tailwind CSS. Radi kao PWA, pa se može „instalirati“ na mobitel.
- **Kasnije mobilna aplikacija:** React Native (Expo), s istim API-jem.
- **Backend:** Next.js API rute + **PostgreSQL** (Supabase ili Neon, imaju besplatni paket).
- **Prijava korisnika:** Supabase Auth ili NextAuth (e-mail, Google).
- **Player:** YouTube IFrame Player API, s vlastitim kontrolama, praćenjem napretka i automatskom sljedećom epizodom.
- **Hosting:** Vercel (besplatno za početak).

---

## 2. Faze izrade (korak po korak)

### Faza 1: Temelj (1. dan)
1. Postavljanje projekta (Next.js, TypeScript, Tailwind, ESLint)
2. Struktura mapa, tamna tema, logo, navigacija
3. Dobivanje TMDB API ključa (to radiš ti, upute dolje)

### Faza 2: Katalog (2. i 3. dan)
4. Povezivanje s TMDB-om: sve kineske serije (`with_origin_country=CN`)
5. Početna stranica: Trending, Najbolje ocijenjene, Nove, po žanrovima (Romantika, Wuxia/Xianxia, Povijesne, Krimi…)
6. Stranica drame: poster, opis, glumci, epizode, ocjena, slične drame
7. Pretraga i filteri (godina, žanr, ocjena)

### Faza 3: Gledanje (4. i 5. dan)
8. Baza „izvora“: drama → epizoda → službeni YouTube video ili playlista
9. Admin panel za dodavanje i provjeru izvora (zalijepiš link na službenu playlistu i epizode se same uvezu preko YouTube Data API-ja)
10. Player stranica: odabir epizode, automatska sljedeća epizoda, izbor kvalitete, titlovi
11. Gumb „Gdje gledati“ s logotipima službenih platformi

### Faza 4: Korisnici (6. i 7. dan)
12. Registracija i prijava
13. Moja lista (watchlist), favoriti
14. „Nastavi gledati“: pamti epizodu i sekundu
15. Ocjenjivanje i komentari

### Faza 5: Dorada i objava (8. do 10. dan)
16. PWA (ikona na mobitelu, rad preko cijelog zaslona)
17. Brzina (keširanje TMDB odgovora, optimizirane slike), SEO
18. Višejezičnost (hrvatski i engleski)
19. Objava na Vercel uz vlastitu domenu

### Faza 6 (opcionalno): mobilna aplikacija
20. Expo / React Native aplikacija za Android i iOS koja koristi isti backend

---

## 3. Struktura projekta

```
cdrama-app/
├── app/
│   ├── page.tsx              # početna
│   ├── drama/[id]/page.tsx   # detalji drame
│   ├── watch/[id]/[ep]/      # player
│   ├── search/               # pretraga
│   ├── my-list/              # moja lista
│   ├── admin/                # upravljanje izvorima
│   └── api/                  # backend rute
├── components/               # DramaCard, Carousel, Player, Navbar…
├── lib/                      # tmdb.ts, youtube.ts, db.ts
├── prisma/schema.prisma      # baza
└── public/
```

## 4. Baza podataka (pojednostavljeno)

- `User` (id, email, ime)
- `Drama` (tmdbId, naslov, status izvora)
- `Episode` (dramaId, broj, youtubeVideoId, trajanje)
- `WatchProgress` (userId, episodeId, sekunda)
- `Watchlist` (userId, dramaId)

---

## 5. Što trebam od tebe

1. **TMDB API ključ:** besplatan, na themoviedb.org → Settings → API
2. **YouTube Data API ključ:** besplatan, na Google Cloud Console
3. Odluka: **web aplikacija prvo** (preporuka) ili odmah mobilna?
4. Ime aplikacije i boje (ako ih nemaš, predložit ću ih)

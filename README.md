# LotusTV

Osobni media centar za kineske drame (C-drama) s podrškom za **Stremio addone**: AIOStreams, OpenSubtitles, Cinemeta i druge.
Aplikacija je za lokalnu upotrebu i ne objavljuje se na internetu.

Plan izrade je u [PLAN.md](PLAN.md).

## Pokretanje

```bash
npm install
cp .env.example .env.local   # upiši TMDB token (za postere, opise i glumce)
npm run build && npm start   # http://localhost:3000
```

**iPhone/iPad:** vidi [docs/IOS.md](docs/IOS.md).

Zatim otvori **Addoni** i zalijepi manifest URL svog AIOStreams addona.
Addoni se spremaju u `data/addons.json`, koji se ne šalje na GitHub.

## Kako radi

| Dio | Opis |
|---|---|
| TMDB | Posteri, pozadine, sinopsis (hr ako postoji), glumci s fotografijama, slike epizoda, slične drame |
| Glumci | Klik na glumca otvara njegovu stranicu sa svim njegovim kineskim dramama (ili svim serijama) |
| Addoni | Bilo koji Stremio addon: izvori (`stream`), titlovi (`subtitles`), katalozi i podaci (`catalog`, `meta`) |
| Player | MP4/WebM/HLS u pregledniku, a za MKV/HEVC/DTS gumb za VLC ili mpv |
| Titlovi | Sami se uključuju (hr → bs → sr → en), SRT se pretvara u VTT, podešavaju se pomak i veličina |
| Binge | Sljedeća epizoda automatski koristi isti izvor (`bingeGroup`) |
| Nastavi gledati | Pamti gdje si stao (lokalno u pregledniku) |

## Napredak

- [x] Faza 1: temelj (tema, navigacija, početna, stranica drame)
- [x] Stremio addoni (AIOStreams, OpenSubtitles), player, titlovi, nastavi gledati
- [x] Katalog C-drama s TMDB-a, glumci, novo sučelje, Moja lista
- [x] iPhone: instalacija na početni zaslon, VLC/Infuse
- [ ] Prava iOS aplikacija (Capacitor)
- [ ] Faza 3: gledanje (player, izvori, „Gdje gledati”)
- [ ] Faza 4: korisnici (prijava, moja lista, nastavi gledati)
- [ ] Faza 5: PWA, brzina, objava

![Početna](docs/screenshots/v2-pocetna.png)
![Drama](docs/screenshots/v2-drama.png)

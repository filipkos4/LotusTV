# LotusTV

Osobni media centar za kineske drame (C-drama) s podrškom za **Stremio addone**: AIOStreams, OpenSubtitles, Cinemeta i druge.
Aplikacija je za lokalnu upotrebu i ne objavljuje se na internetu.

Plan izrade je u [PLAN.md](PLAN.md).

## Pokretanje

```bash
npm install
npm run build && npm start   # http://localhost:3000
```

Zatim otvori **Addoni** i zalijepi manifest URL svog AIOStreams addona.
Addoni se spremaju u `data/addons.json`, koji se ne šalje na GitHub.

## Kako radi

| Dio | Opis |
|---|---|
| Addoni | Bilo koji Stremio addon: izvori (`stream`), titlovi (`subtitles`), katalozi i podaci (`catalog`, `meta`) |
| Player | MP4/WebM/HLS u pregledniku, a za MKV/HEVC/DTS gumb za VLC ili mpv |
| Titlovi | Sami se uključuju (hr → bs → sr → en), SRT se pretvara u VTT, podešavaju se pomak i veličina |
| Binge | Sljedeća epizoda automatski koristi isti izvor (`bingeGroup`) |
| Nastavi gledati | Pamti gdje si stao (lokalno u pregledniku) |

## Napredak

- [x] Faza 1: temelj (tema, navigacija, početna, stranica drame)
- [x] Stremio addoni (AIOStreams, OpenSubtitles), player, titlovi, nastavi gledati
- [ ] Faza 2: katalog C-drama s TMDB-a
- [ ] Faza 3: gledanje (player, izvori, „Gdje gledati”)
- [ ] Faza 4: korisnici (prijava, moja lista, nastavi gledati)
- [ ] Faza 5: PWA, brzina, objava

![Player](docs/screenshots/player.png)
![Addoni](docs/screenshots/addoni.png)

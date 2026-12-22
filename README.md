# LotusTV

Osobni media centar za kineske drame (C-drama) s podrškom za **Stremio addone**: AIOStreams, OpenSubtitles, Cinemeta i druge.

**Samostalna iOS aplikacija**: radi sama na iPhoneu, bez servera. Upute za instalaciju su u [docs/IOS.md](docs/IOS.md). Nepotpisani IPA za Feather: [Releases → latest](https://github.com/filipkos4/LotusTV/releases/download/latest/LotusTV.ipa).

Plan izrade je u [PLAN.md](PLAN.md).

## Pokretanje

`npm run ios` otvara Xcode (vidi [docs/IOS.md](docs/IOS.md)). LotusTV radi samo kao iOS aplikacija (iPhone, iPad i Mac s Apple čipom): sučelje su nativni SwiftUI ekrani, pa se u pregledniku na računalu ne može koristiti.

U aplikaciji otvori **Profil**: zalijepi TMDB token i manifest URL svog AIOStreamsa.
Sve se sprema samo na uređaju.

## Kako radi

| Dio | Opis |
|---|---|
| TMDB | Posteri, pozadine, sinopsis (hr ako postoji), glumci s fotografijama, slike epizoda, slične drame |
| Glumci | Klik na glumca otvara njegovu stranicu sa svim njegovim kineskim dramama (ili svim serijama) |
| Addoni | Bilo koji Stremio addon: izvori (`stream`), titlovi (`subtitles`), katalozi i podaci (`catalog`, `meta`) |
| Player | Ugrađeni VLC player (VLCKit) za sve formate; po želji Infuse ili sustavni player |
| Titlovi | Sami se uključuju (hr → bs → sr → en), SRT se pretvara u VTT, podešavaju se pomak i veličina |
| Binge | Sljedeća epizoda automatski koristi isti izvor (`bingeGroup`) |
| Nastavi gledati | Pamti gdje si stao (na uređaju) |

## Napredak

- [x] Faza 1: temelj (tema, navigacija, početna, stranica drame)
- [x] Stremio addoni (AIOStreams, OpenSubtitles), player, titlovi, nastavi gledati
- [x] Katalog C-drama s TMDB-a, glumci, novo sučelje, Moja lista
- [x] iPhone: instalacija na početni zaslon, VLC/Infuse
- [x] Samostalna iOS aplikacija (Capacitor): radi bez servera
- [x] Ugrađeni VLCKit player: MKV, DTS, ugrađeni titlovi i izbor zvuka
- [x] Postavke po kategorijama (reprodukcija, titlovi, zvuk, izgled, povijest, kopija podataka)
- [x] Biblioteka (Gledam / Želim gledati / Pogledano) i Otkrij s filtrima
- [ ] Faza 3: gledanje (player, izvori, „Gdje gledati”)
- [ ] Faza 4: korisnici (prijava, moja lista, nastavi gledati)
- [ ] Faza 5: PWA, brzina, objava

![Početna](docs/screenshots/v2-pocetna.png)

<p><img src="docs/screenshots/v3-pocetna.png" width="200"> <img src="docs/screenshots/v3-nastavi.png" width="200"> <img src="docs/screenshots/v3-pretraga.png" width="200"> <img src="docs/screenshots/v3-biblioteka.png" width="200"> <img src="docs/screenshots/v3-postavke.png" width="200"> <img src="docs/screenshots/v3-titlovi.png" width="200"></p>

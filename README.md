# LotusTV

Aplikacija za gledanje kineskih drama (C-drama) iz **legalnih izvora**: službenih YouTube kanala studija i licenciranih platformi. Podaci o dramama dolaze s TMDB-a.

Plan izrade je u [PLAN.md](PLAN.md).

## Pokretanje

```bash
npm install
cp .env.example .env.local   # upiši ključeve (od faze 2)
npm run dev                  # http://localhost:3000
```

## Napredak

- [x] Faza 1: temelj (tema, navigacija, početna, stranica drame)
- [ ] Faza 2: katalog s TMDB-a
- [ ] Faza 3: gledanje (player, izvori, „Gdje gledati”)
- [ ] Faza 4: korisnici (prijava, moja lista, nastavi gledati)
- [ ] Faza 5: PWA, brzina, objava

![Početna](docs/screenshots/faza1-pocetna.png)

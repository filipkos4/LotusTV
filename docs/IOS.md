# LotusTV za iPhone / iPad

LotusTV je **samostalna iOS aplikacija**: ne treba nikakav server ni računalo.
iPhone sam dohvaća TMDB (posteri, glumci), addone (AIOStreams…) i titlove (OpenSubtitles).

## Instalacija na iPhone (jednom, s Maca)

### Što treba
- Mac s instaliranim **Xcodeom** (besplatan, App Store)
- **Node.js** 20 ili noviji (nodejs.org)
- Besplatni Apple ID
- iPhone i USB kabel

### Koraci
1. Preuzmi projekt i instaliraj pakete:
   ```bash
   git clone https://github.com/filipkos4/LotusTV.git
   cd LotusTV
   npm install
   cd ios-app && npm install && cd ..
   ```
2. Izgradi aplikaciju i otvori je u Xcodeu:
   ```bash
   npm run ios
   ```
3. U Xcodeu:
   1. Lijevo klikni **App** (plava ikona), zatim **Signing & Capabilities**.
   2. **Team**: odaberi svoj Apple ID (ako ga nema: *Add an Account…*).
   3. Ako javi grešku za Bundle Identifier, promijeni `hr.lotustv.app` u nešto jedinstveno, npr. `hr.tvojeime.lotustv`.
4. Spoji iPhone kabelom i odaberi ga gore u traci uređaja, pa pritisni ▶ (**Run**).
5. Prvi put na iPhoneu: **Postavke → Općenito → VPN i upravljanje uređajem** → tvoj Apple ID → **Vjeruj**.
   Na iOS 16+ uključi i **Postavke → Privatnost i sigurnost → Način za razvojne programere**.

Aplikacija se sada nalazi na početnom zaslonu.

### Prvo pokretanje
U aplikaciji otvori **Postavke**:
1. Zalijepi **TMDB token** (themoviedb.org → Settings → API → „API Read Access Token”).
2. Zalijepi **manifest URL svog AIOStreamsa**. OpenSubtitles i Cinemeta su već dodani.

> Ključevi i addoni spremaju se samo na iPhoneu.

## Važno: 7 dana
S **besplatnim** Apple ID-om aplikacija radi **7 dana**. Nakon toga spoji iPhone i ponovno pritisni ▶ u Xcodeu (podaci ostaju).
S plaćenim Apple Developer računom (99 $ godišnje) radi godinu dana.

## Nakon promjena u kodu
```bash
git pull
npm run ios
```
Zatim u Xcodeu pritisni ▶.

## Video formati
iOS pušta MP4, MOV i HLS (H.264 / HEVC). **MKV** i DTS zvuk ne može. Za takve izvore player nudi gumbe:
- **VLC** (besplatan) i **Infuse**. Jedan dodir otvara epizodu u toj aplikaciji.
  Ako aplikacija nije instalirana, otvara se App Store.

Savjet: u AIOStreamsu stavi prednost na MP4/WEB-DL izvore, pa će većina epizoda raditi izravno u LotusTV-u.

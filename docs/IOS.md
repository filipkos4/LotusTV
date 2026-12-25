# LotusTV za iPhone / iPad

LotusTV je **samostalna iOS aplikacija**: ne treba nikakav server ni računalo.
iPhone sam dohvaća TMDB (posteri, glumci), addone (AIOStreams…) i titlove (OpenSubtitles).

## Instalacija preko Feathera (bez Maca) ⭐
GitHub sam gradi **nepotpisani `LotusTV.ipa`** nakon svake promjene koda (Actions → „iOS IPA”).

1. Na iPhoneu otvori **Feather** → **Library** → **+** → **Import from URL** i zalijepi:
   ```
   https://github.com/filipkos4/LotusTV/releases/download/latest/LotusTV.ipa
   ```
   (ili preuzmi datoteku u Safariju i otvori je u Featheru).
2. Odaberi LotusTV → **Sign** svojim certifikatom → **Install**.
3. Za novu verziju ponovi isto. Podaci (TMDB ključ, addoni, napredak) ostaju ako je bundle ID isti (`hr.lotustv.app`).

Ručna izrada nove verzije: GitHub → **Actions** → **iOS IPA** → **Run workflow** (oko 3–5 minuta).

## Mac aplikacija
1. Preuzmi [LotusTV-Mac.zip](https://github.com/filipkos4/LotusTV/releases/download/latest/LotusTV-Mac.zip), raspakiraj i prebaci **LotusTV** u Applications.
2. Prvo otvaranje macOS zaustavi jer aplikacija nije iz App Storea: **System Settings → Privacy & Security → Open Anyway**.
3. Upiši TMDB ključ i addone kao na iPhoneu. Povijest i liste stižu ako uključiš sinkronizaciju.

Video se pušta u **Infuseu** (mora biti instaliran), jer VLCKit nema izvedbu za ovakve Mac aplikacije. Izrada lokalno: `ios-app/mac/build.sh <mapa>`.

## Instalacija s Maca (Xcode)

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
   4. Prvi build traje duže: Xcode sam preuzima **VLCKit** (oko 100 MB, ugrađeni player za MKV).
      Ako javi grešku vezanu za pakete: **File → Packages → Reset Package Caches**, pa ponovno ▶.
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
LotusTV ima **ugrađeni VLC player** (VLCKit), pa sve radi unutar aplikacije:
- **MP4 / HLS / WebM**: pušta se u običnom playeru. Gumb **▶ VLC player** prebacuje istu epizodu u VLC player.
- **MKV, AVI, DTS, AC3, TrueHD…**: automatski se otvara ugrađeni VLC player (izvor je označen zeleno s „▶ VLC player”).

U VLC playeru (dodir na ekran prikazuje/sakriva kontrole):
- **Titlovi**: ugrađeni u video i svi iz addona (OpenSubtitles…). Hrvatski se bira automatski. Pomak titla je ±0,5 s.
- **Audio**: izbor zvučnog zapisa (npr. mandarinski ili kantonski).
- −10 s / +10 s, dupli dodir lijevo ili desno, i klizač.
- **Sljedeća epizoda**: kad epizoda završi, odbrojava pa pokreće iduću (Profil → Reprodukcija).
- **Lokot**: zaključa ekran da slučajno ne dodirneš kontrole.
- **Popuni / prilagodi** sliku (gumb gore ili štipanje s dva prsta) i **brzina** 0,5×–2×.
- Izgled titla (veličina, boja, pozadina) i željeni zvuk mijenjaju se u **Profil**.
- Napredak se sprema u **Nastavi gledati**.

Infuse (ako ga imaš) i dalje se nudi kao vanjska opcija.

## Pametne stvari
- **Pusti jednim dodirom**: „▶ Pusti” na početnoj, u seriji i u „Nastavi gledati” odmah pokreće najbolji izvor. Bira isti addon i kvalitetu kao zadnji put za tu seriju, bez popisa izvora. Izvori sljedeće epizode traže se unaprijed, pa iduća epizoda krene odmah.
- **Preskoči uvod**: ako video ima poglavlje „Intro/Opening”, uvod se sam preskače. Inače dodirni „Preskoči uvod”. Aplikacija zapamti gdje je uvod za tu seriju i ubuduće ga preskače sama. Ručno ga označiš u VLC playeru preko ⋯ → „Uvod počinje / završava ovdje”.
- **Pamćenje po seriji**: jezik titla, pomak titla, zvučni zapis, addon i kvaliteta pamte se posebno za svaku seriju.
- **Obavijesti**: „Nova epizoda” za serije koje gledaš ili su u Mojoj listi. Obavijest za epizodu koja tek izlazi zakazuje se unaprijed. Raspored je u Biblioteci („Nove epizode”, „Uskoro izlazi”). Uključuje se u Profil → Obavijesti.
- **Izgled**: staklena (Liquid Glass) traka s karticama, trailer u pozadini naslovne (YouTube, bez zvuka), haptika i povuci-za-osvježi na početnoj.

## Praćenje i Simkl
- Na stranici serije **„Dodaj u listu”** otvara status: Gledam, Pogledano, Želim gledati, Na čekanju i Odustao, pogledane epizode i ocjena 1–10.
- **Biblioteka** ima statistiku, kartice po statusu i popis/rešetku. Gledanje se bilježi samo od sebe.
- **Simkl** (Profil → Simkl): na simkl.com/settings/developer napravi svoju aplikaciju (Redirect URI npr. `https://localhost`), u aplikaciju upiši njezin **Client ID** i dodirni „Prijava”. Dobiješ kratki kod koji potvrdiš na simkl.com, a aplikacija sama nastavi. Client ID i token ostaju samo na uređaju.
- Na Simkl se šalju pogledane epizode, ručno odabran status i ocjena (oko 15 s nakon promjene i kad zatvoriš aplikaciju). Sa Simkla dolaze statusi, ocjene i broj pogledanih epizoda (pri otvaranju i povratku u aplikaciju, samo ako se nešto promijenilo). Brisanje se nikad ne šalje. Ako nema interneta, promjene čekaju i pošalju se kasnije.
- Stanje je na vrhu Biblioteke („Simkl · …”, dodir sinkronizira odmah), a „Otvori na Simklu” je u prozoru serije.
- **Sljedeća epizoda**: gumb se pojavi tek na odjavnoj špici (poglavlje „Ending/Credits” ili zadnje 2 minute). Točno mjesto označiš preko ⋯ → „Odjavna špica počinje ovdje”.

## Sinkronizacija između uređaja

Profil → Sinkronizacija. Upiši GitHub token (fine-grained s dozvolom „Gists: Read and write”, ili classic s ovlasti `gist`) na svakom uređaju. Povijest, Moja lista, statusi/ocjene i postavke po seriji spremaju se u tajni Gist `lotustv-sync.json`. TMDB ključ i addoni se ne šalju. Sinkronizira se pri otvaranju aplikacije, povratku u nju, ~8 s nakon promjene i svake 3 min.

## Zaključani ekran i slika u slici

- VLC player prikazuje naslov, sliku i kontrole na zaključanom ekranu i u Kontrolnom centru; zvuk ide dalje kad zaključaš ekran.
- Slika u slici: VLCKit 3 je nema. Za MP4/HLS izvore VLC ima gumb ⧉ koji nastavlja u sistemskom playeru (PiP, AirPlay, automatski PiP kad izađeš na početni zaslon). MKV i vanjski titlovi tamo ne rade.

## VLC player: kontrole

- Naslov, traka vremena i gumbi dolje (Epizode, Titlovi, Zvuk, Brzina, pomak titla kad je titl uključen); na iOS-u 26 stakleni gumbi.
- Povlačenje: vodoravno premotavanje (cijela širina = 3 min), lijevo gore/dolje svjetlina, desno gore/dolje glasnoća (do 200 %).
- „Nastavljeno od … · Ispočetka” pri nastavku epizode.
- Odjavna špica: ako je njen početak poznat (MKV poglavlje ili ⋯ → „Odjavna špica počinje ovdje”), sljedeća kreće sama uz odbrojavanje; „Gledaj špicu” to prekida. Postavka: Reprodukcija → Preskoči odjavnu špicu.
- Tipkovnica: razmak pauza, ←/→ premotavanje, ↑/↓ glasnoća, Esc zatvori, F popuni, N sljedeća, I preskoči uvod, E epizode.

## Statistika i rad bez interneta

- **Profil → Statistika i godišnji pregled**: sati, epizode, serije, najduži niz dana, gledanje po mjesecima i danima u tjednu, najgledanije serije, omiljeni žanrovi i glumci (iz TMDB-a). Računa se iz povijesti gledanja na uređaju (i sa sinkroniziranih uređaja).
- Odgovori TMDB-a spremaju se na uređaj (IndexedDB, do 14 dana). Aplikacija se otvara odmah s podacima od prošli put i osvježava ih u pozadini; bez interneta i dalje prikazuje sve što je već bilo učitano. „Povuci za osvježavanje” na početnoj uvijek traži nove podatke.

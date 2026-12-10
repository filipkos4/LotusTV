# LotusTV na iPhoneu / iPadu

## 1. Odmah: aplikacija na početnom zaslonu (PWA)

LotusTV radi na tvom računalu, a iPhone se na njega spaja preko Wi-Fi mreže.

1. Na računalu pokreni aplikaciju: `npm run build && npm start`.
2. Saznaj IP adresu računala:
   - Windows: `ipconfig`, redak „IPv4 Address”, npr. `192.168.1.20`
   - Mac: Postavke sustava → Wi-Fi → Detalji
3. Na iPhoneu (na istoj Wi-Fi mreži) otvori **Safari** i upiši `http://192.168.1.20:3000`.
4. Dodirni **Dijeli** (kvadrat sa strelicom), zatim **Dodaj na početni zaslon**.

LotusTV se sada otvara preko cijelog zaslona, s vlastitom ikonom i donjom navigacijom, kao prava aplikacija.

**Izvan kuće:** instaliraj besplatni [Tailscale](https://tailscale.com) na računalo i na iPhone,
pa umjesto lokalne IP adrese koristi Tailscale adresu računala.

## 2. Formati koje Safari ne podržava (MKV, DTS…)

Safari pušta MP4 i HLS. Za MKV datoteke player na iPhoneu nudi gumbe:
- **VLC** (besplatan, App Store)
- **Infuse** (podržava sve formate i titlove)

Jedan dodir otvara epizodu u odabranoj aplikaciji.

## 3. Prava iOS aplikacija (.ipa): sljedeći korak

LotusTV se može zapakirati kao prava iOS aplikacija (Capacitor) koja se spaja na tvoj LotusTV server.
Za izradu i instalaciju postoje dva načina:

| Način | Što treba | Napomena |
|---|---|---|
| Mac + Xcode | Mac računalo, besplatni Apple ID | Aplikacija istječe nakon 7 dana, pa je treba ponovno instalirati iz Xcodea |
| GitHub Actions + Sideloadly/AltStore | Windows računalo, besplatni Apple ID | GitHub gradi .ipa, a ti ga instaliraš kabelom. Isto vrijedi ograničenje od 7 dana |
| Apple Developer račun | 99 $ godišnje | Aplikacija vrijedi godinu dana, može i preko TestFlighta |

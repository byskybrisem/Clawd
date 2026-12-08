# Clawd

Dinamik Ada / kilit ekranı Live Activity ile Claude'un durumunu gösteren iOS uygulaması (Expo).

Durumlar: **Çalışıyor**, **Özledi**, **Soru var**, **Bekliyor**. Limit yenilenme saati girilirse
Live Activity'de geri sayım gösterilir.

## Yapı
- `App.tsx` – tek ekran: Başlat / Durdur, durum butonları, limit saati
- `src/` – `liveActivity.ts`, `storage.ts`, `states.ts`
- `plugins/withClawdWidget.js` – widget extension config plugin (`react-native-widget-extension` üzerinden)
- `widget/` – SwiftUI: `Attributes.swift`, `Module.swift` (native köprü), `ClawdLiveActivity.swift`, `Info.plist`
- `.github/workflows/ios.yml` – macOS runner, TestFlight yükleme

## Çalıştırma
Live Activity Expo Go'da çalışmaz; development build gerekir (Mac + Xcode, iOS 16.4+ cihaz).

```sh
npm install
npx expo install --fix     # sürümleri SDK'ya hizala
npx expo prebuild --platform ios --clean
npx expo run:ios --device
```

## TestFlight (GitHub Actions)
Workflow'u `workflow_dispatch` ile veya `v*` etiketiyle çalıştır. Gerekli secret'lar:

| Secret | Açıklama |
|---|---|
| `APPLE_TEAM_ID` | Takım ID |
| `IOS_DIST_CERT_P12_BASE64`, `IOS_DIST_CERT_PASSWORD` | Apple Distribution sertifikası (.p12) |
| `IOS_APP_PROFILE_BASE64` | `com.byskybrisem.clawd` App Store profili |
| `IOS_WIDGET_PROFILE_BASE64` | `com.byskybrisem.clawd.ClawdWidgets` App Store profili |
| `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8_BASE64` | App Store Connect API anahtarı |

Apple Developer'da iki App ID (uygulama + widget) ve App Store Connect'te uygulama kaydı önceden oluşturulmalı.

## Notlar
- Bundle id `app.json` içinde `com.byskybrisem.clawd`; kendininkiyle değiştir (workflow `env`'i de).
- Bu ortamda (Linux) derleme/test yapılamadı; Swift ve workflow ilk Mac/CI çalıştırmasında doğrulanmalı.

# Clawd

Claude Code'un ne yaptığını Dinamik Ada ve kilit ekranında gösteren canlı evcil hayvan (iOS, Expo SDK 58).
Durum elle seçilmez: Claude Code hook'ları → relay (Cloudflare Worker) → APNs → Live Activity.

| Durum | Ne zaman |
|---|---|
| **Çalışıyor** | istem gönderildi / araç çalışıyor (zıplama döngüsü) |
| **Bekliyor** | iş bitti ya da tek bir araç 90 sn'den uzun sürüyor (uyuklama) |
| **Uyuyor** | iş bittikten sonra 30 dk boşta |
| **Özledi** | 18 saattir hiç etkinlik yok |
| **Bir sorun var** | `StopFailure` (API hatası, limit vb.); en fazla 2 sa kalır |
| **Soru var** | izin isteği (`PermissionRequest`, `permission_prompt`) ya da `elicitation_dialog` |

## Limitler ve gösterim
- **5 saatlik pencere**: yalnızca Claude Code'daki ilk etkinlikle (hook → relay) başlar, 5 saat sayar; süresi dolduktan
  sonraki ilk etkinlik yenisini açar. Uygulamadan elle başlatılamaz.
- **Haftalık limit**: bitiş tarih-saati girilir (GG.AA.YYYY SS:DD) ve sayaç tam bu ana kadar sayar; değer değiştirilmez.
  Tarih geçince uygulama uyarır, yeni bitişi girersin. 5 saatlikten bağımsızdır.
- **Gösterim modu**: Otomatik (önerilen) / Sadece 5 sa / Sadece haftalık. Otomatikte 5 saatlik aktifken gösterilir;
  haftalık yalnızca kalan süre eşiğin (varsayılan 24 sa, ayarlanabilir) altındayken görünür. İkisi de gerekiyorsa
  5 saatlik compact'ta, haftalık expanded'da.
- Tüm ayarlar tek ekranda, uygulama yeniden açılınca korunur.

## Yapı
- `App.tsx`, `src/` – tek ekran: durum, ayarlar; `limits.ts` (sayaç seçimi), `relay.ts`, `liveActivity.ts`, `frames.ts` (üretilir)
- `widget/` – SwiftUI Live Activity + native modül (token'ları relay'e kendisi bildirir)
- `blender/clawd_pet.py` – Clawd modeli ve 6 durum (headless Cycles)
- `art/masters/` – kayıpsız 1080 px 16 bit master kareler (Git LFS), `art/blend/clawd.blend` (LFS)
- `scripts/build_assets.py` – master'lardan uygulama (540 px) ve widget (240 / 96 px) kopyaları
- `relay/` – Cloudflare Worker (Durable Object durum makinesi + APNs)
- `hooks/` – Claude Code hook betiği ve kurulum aracı

## Kareleri yeniden üretmek
```sh
blender -b -P blender/clawd_pet.py -- --out art/masters --blend art/blend/clawd.blend --size 1080 --samples 512 --noise 0.004
python3 scripts/build_assets.py      # pngquant + optipng varsa kullanılır
```

## Relay kurulumu (bir kez)
1. GitHub Secrets: `CLOUDFLARE_API_TOKEN` (Workers düzenleme izni), `CLOUDFLARE_ACCOUNT_ID`,
   `CLAWD_HOOK_KEY` ve `CLAWD_APP_KEY` (her biri için `openssl rand -hex 32`).
2. **Relay** workflow'unu çalıştır (Actions → Relay → Run workflow). Worker adresi:
   `https://clawd-relay.<hesap-alt-alanı>.workers.dev` → bunu `CLAWD_RELAY_URL` secret'ı olarak ekle.
3. iOS workflow'unu yeniden çalıştır (uygulama relay adresini ve anahtarını derlemede alır).

### Uygulama kapalıyken güncelleme (APNs)
Apple tarafında senin yapman gerekenler (ben Apple hesabında bir şey oluşturmadım):
1. developer.apple.com → Identifiers → `com.byskybrisem.clawd` → **Push Notifications**'ı aç.
2. Uygulama provisioning profile'ını yeniden üret, `IOS_APP_PROFILE_BASE64` secret'ını güncelle
   (workflow profilde push görünce `aps-environment` yetkisini kendisi ekler).
3. Keys → APNs anahtarı (.p8) oluştur. Secrets: `APNS_KEY_P8` (dosyanın içeriği), `APNS_KEY_ID`.
   `APPLE_TEAM_ID` zaten var. Sonra Relay workflow'unu tekrar çalıştır.

Bunlar olmadan uygulama yine çalışır: relay durumu uygulama açıkken (15 sn'de bir) okunur ve ada güncellenir.

## Claude Code hook'ları (Mac'inde)
```sh
python3 hooks/install.py --url https://clawd-relay.<hesap>.workers.dev
# CLAWD_HOOK_KEY sorulur (ekrana yazılmaz), ~/.config/clawd/relay.json'a 0600 izinle kaydedilir
python3 hooks/install.py --uninstall   # kaldırmak için
```
Hook'lar `async` çalışır, Claude Code'u bekletmez. Relay'e yalnızca olay adı ve bildirim/hata türü gider;
istem metni, dosya yolları ya da komutlar gönderilmez.

## TestFlight (GitHub Actions)
`iOS → TestFlight` workflow'unu `workflow_dispatch` ile ya da `v*` etiketiyle çalıştır.

| Secret | Açıklama |
|---|---|
| `APPLE_TEAM_ID` | Takım ID |
| `IOS_DIST_CERT_P12_BASE64`, `IOS_DIST_CERT_PASSWORD` | Apple Distribution sertifikası (.p12) |
| `IOS_APP_PROFILE_BASE64` | `com.byskybrisem.clawd` App Store profili |
| `IOS_WIDGET_PROFILE_BASE64` | `com.byskybrisem.clawd.ClawdWidgets` App Store profili |
| `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8_BASE64` | App Store Connect API anahtarı |
| `CLAWD_RELAY_URL`, `CLAWD_APP_KEY` | relay (isteğe bağlı) |

## Bilinen sınırlar
- Dinamik ada kare döngüsü oynatamaz (iOS kısıtı): adada her durumun tek karesi görünür; animasyon uygulama içinde.
- iOS bir Live Activity'yi en fazla 8 saat canlı tutar; relay sonra push-to-start ile yenisini açar (iOS 17.2+).
- Push-to-start sonrası yeni aktivitenin token'ı, iOS uygulamayı arka planda uyandırdığında relay'e gider;
  uyandırmazsa uygulama bir kez açılınca gider.

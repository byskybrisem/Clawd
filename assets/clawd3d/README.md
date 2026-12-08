# Clawd 3D kareleri (Faz 2)

Blender 4.0.2 (headless), Cycles CPU, 256 örnek, 480x480 px (160 pt @3x), 1:1.
Üretim: `blender -b -P blender/clawd_render.py -- --out renders --blend blender-files/clawd.blend --size 480 --samples 256 --frames 10`
(.blend ve ham render çıktıları repoda yok: `blender-files/`, `renders/` gitignore'da.)

Sıkıştırma: pngquant (kalite 90-100, Floyd dithering) + optipng. Ham 2506 KB -> 1200 KB.

| Kare | Render süresi | Ham boyut |
|---|---|---|
| clawd_sleeping.png | 29.2 s | 187 KB |
| clawd_working_00.png | 28.4 s | 175 KB |
| clawd_working_01.png | 30.5 s | 176 KB |
| clawd_working_02.png | 26.9 s | 177 KB |
| clawd_working_03.png | 27.4 s | 176 KB |
| clawd_working_04.png | 28.2 s | 175 KB |
| clawd_working_05.png | 31.2 s | 175 KB |
| clawd_working_06.png | 29.2 s | 176 KB |
| clawd_working_07.png | 28.1 s | 175 KB |
| clawd_working_08.png | 29.0 s | 174 KB |
| clawd_working_09.png | 32.2 s | 175 KB |
| clawd_question.png | 31.4 s | 185 KB |
| clawd_missed.png | 34.8 s | 191 KB |
| clawd_waiting.png | 31.6 s | 188 KB |
| **Toplam** | **418 s** (duvar saati ~7 dk) | 2506 KB |

Durumlar: `sleeping` (kapalı göz + zz), `working-00..09` (10 kareli döngü), `question` (büyük gözler + ünlem balonu),
`missed` (eğik baş + kalp balonu), `waiting` (saat). Hepsi aynı kamera ve ışıkla.

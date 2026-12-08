"""Dinamik ada compact için yürüme animasyonu: 10 kareli renkli (sbix) yazı tipi.

Live Activity sürekli animasyon oynatamaz ama Text(timerInterval:) sistem tarafından saniyede bir yenilenir.
Burada rakam glifleri Clawd'ın yürüme kareleridir; sayaç metninin son hanesi (saniyenin birler basamağı)
widget'ta tek glif genişliğine kırpılır => 1 kare/sn, 10 karelik döngü.
Kaynak: widget/Assets.xcassets/clawd-working-mini (tasarım değişmez, yalnız konum/eğim/yansıma).
Kullanım: python3 scripts/build_walk_font.py   (fonttools + Pillow gerekir)  -> widget/ClawdWalk.ttf
"""
import io, math, os
from PIL import Image
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import newTable
from fontTools.ttLib.tables.sbixGlyph import Glyph as SbixGlyph
from fontTools.ttLib.tables.sbixStrike import Strike as SbixStrike

SRC = "widget/Assets.xcassets/clawd-working-mini.imageset/clawd-working-mini@3x.png"
OUT = "widget/ClawdWalk.ttf"
PPEM = 96            # strike: 1 em = 96 px
W, H = 120, 96       # glif görüntüsü (px) => 1.25 em x 1 em
SCALE = 0.62         # Clawd bu oranda küçülür, kenar boyunca yürüyecek yer kalır
N = 10

src = Image.open(SRC).convert("RGBA")
src = src.crop(src.getbbox())
sw, sh = round(src.width * SCALE), round(src.height * SCALE)
src = src.resize((sw, sh), Image.LANCZOS)


def frame(i):
    # 0-4: sağa, 5-9: sola (yansıtılmış); her karede adım sekmesi + yürüme yönüne eğim
    right = i < 5
    t = (i if right else 9 - i) / 4.0                       # 0..1
    x = -22 + 44 * t
    bob = 0 if i % 2 == 0 else 4
    tilt = (-6 if right else 6) + (3 if i % 2 else -3)
    spr = src if right else src.transpose(Image.FLIP_LEFT_RIGHT)
    spr = spr.rotate(tilt, resample=Image.BICUBIC, expand=True)
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    px = round(W / 2 + x - spr.width / 2)
    py = H - spr.height - 4 - bob
    im.alpha_composite(spr, (px, py))
    return im


order = [".notdef", "space", "colon"] + [f"d{i}" for i in range(N)]
fb = FontBuilder(1000, isTTF=True)
fb.setupGlyphOrder(order)
fb.setupCharacterMap({0x20: "space", 0x3A: "colon", **{0x30 + i: f"d{i}" for i in range(N)}})
empty = TTGlyphPen(None).glyph()
fb.setupGlyf({g: empty for g in order})
adv = round(W / PPEM * 1000)
fb.setupHorizontalMetrics({g: ((0 if g == "colon" else adv if g.startswith("d") else 250), 0) for g in order})
fb.setupHorizontalHeader(ascent=800, descent=-200)
fb.setupNameTable({"familyName": "ClawdWalk", "styleName": "Regular"})
fb.setupOS2(sTypoAscender=800, sTypoDescender=-200, usWinAscent=800, usWinDescent=200)
fb.setupPost()
font = fb.font

sbix = newTable("sbix")
sbix.version = 1
sbix.flags = 1
strike = SbixStrike(ppem=PPEM, resolution=72)
for i in range(N):
    buf = io.BytesIO()
    frame(i).save(buf, "PNG")
    strike.glyphs[f"d{i}"] = SbixGlyph(glyphName=f"d{i}", graphicType="png ", imageData=buf.getvalue(),
                                       originOffsetX=0, originOffsetY=-round(PPEM * 0.2))
for g in (".notdef", "space", "colon"):
    strike.glyphs[g] = SbixGlyph(glyphName=g, graphicType="png ", imageData=b"", originOffsetX=0, originOffsetY=0)
sbix.strikes[PPEM] = strike
font["sbix"] = sbix
font.save(OUT)
print("yazıldı", OUT, os.path.getsize(OUT), "bayt")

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
SCALE = 0.58         # Clawd bu oranda küçülür, kenar boyunca yürüyecek yer kalır
N = 10

src = Image.open(SRC).convert("RGBA")
src = src.crop(src.getbbox())
sw, sh = round(src.width * SCALE), round(src.height * SCALE)
src = src.resize((sw, sh), Image.LANCZOS)


ROAD_Y = H - 9       # yol çizgisinin üst kenarı
PERIOD, SHIFT = 50, 10  # yol çizgisi: 50 px'lik şerit, her karede 10 px kayar (5 karede başa döner)


def frame(i):
    # Clawd yolun ortasında yürür (adım sekmesi + öne eğim); yolun kesikli çizgisi geriye kayar => ileri gidiyormuş hissi.
    # 10 kare = yolun 2 tam döngüsü, başa sararken sıçrama olmaz.
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    from PIL import ImageDraw
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((2, ROAD_Y, W - 3, ROAD_Y + 4), radius=2, fill=(70, 70, 76, 255))
    off = -(i * SHIFT) % PERIOD
    for x0 in range(off - PERIOD, W + PERIOD, PERIOD):
        a0, a1 = max(x0, 4), min(x0 + 26, W - 4)
        if a1 > a0:
            d.rounded_rectangle((a0, ROAD_Y + 1, a1, ROAD_Y + 3), radius=1, fill=(150, 150, 158, 255))
    step = i % 2
    spr = src.rotate(-6 + (3 if step else -3), resample=Image.BICUBIC, expand=True)
    px = round(W / 2 - spr.width / 2)
    py = ROAD_Y - spr.height + 8 - (4 if step else 0)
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

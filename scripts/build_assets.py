"""Kayıpsız master karelerden uygulama ve widget için optimize kopyalar üretir.

Masters (art/masters/clawd-<durum>-NN.png, 1080 px, 16 bit RGBA) değişmez; buradan:
  assets/clawd/clawd-<durum>-NN.png         uygulama içi animasyon (540 px, 8 bit, pngquant)
  widget/Assets.xcassets/clawd-<durum>.imageset       kilit ekranı / expanded (240 px @3x)
  widget/Assets.xcassets/clawd-<durum>-mini.imageset  compact / minimal: yalnız Clawd kırpımı (96 px @3x)
  src/frames.ts                              require tablosu
Kullanım: python3 scripts/build_assets.py [--masters art/masters]
"""
import argparse, glob, json, os, re, shutil, subprocess, sys
from PIL import Image
import numpy as np

ap = argparse.ArgumentParser()
ap.add_argument("--masters", default="art/masters")
ap.add_argument("--app-size", type=int, default=540)
ap.add_argument("--widget-size", type=int, default=240)
ap.add_argument("--mini-size", type=int, default=96)
a = ap.parse_args()

STATES = ["working", "waiting", "sleeping", "missed", "sad", "question"]
FRAME_MS = {"working": 80, "waiting": 220, "sleeping": 1000, "missed": 1000, "sad": 1000, "question": 1000}
PNGQUANT = shutil.which("pngquant")
OPTIPNG = shutil.which("optipng")


def load(p):
    im = Image.open(p)
    if im.mode not in ("RGBA", "RGB"):
        # 16 bit PNG: Pillow 'I;16' ya da 'RGBA' (16->8 dönüşümü kayıpsız ölçekleme)
        im = im.convert("RGBA")
    return im.convert("RGBA")


def save_opt(im, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path, optimize=True)
    if PNGQUANT:
        subprocess.run([PNGQUANT, "--quality", "88-100", "--speed", "1", "--strip", "--force", "--skip-if-larger",
                        "--output", path, path], check=False)
    if OPTIPNG:
        subprocess.run([OPTIPNG, "-quiet", "-o4", path], check=False)


def bbox(m):
    # dağınık pikselleri ele: yalnızca yeterince dolu satır/sütunlar
    rows, cols = m.sum(axis=1), m.sum(axis=0)
    ys, xs = np.nonzero(rows >= 3)[0], np.nonzero(cols >= 3)[0]
    return xs.min(), ys.min(), xs.max(), ys.max()


def _unused(m):
    ys, xs = np.nonzero(m)
    return xs.min(), ys.min(), xs.max(), ys.max()


def clawd_mask(im):
    """Clawd'ın turuncu gövdesi (balon/zz/kalp/gölge hariç)."""
    arr = np.asarray(im).astype(int)
    r, g, b, al = arr[..., 0], arr[..., 1], arr[..., 2], arr[..., 3]
    # Clawd turuncusu: g/r ~0.5-0.65, b/r ~0.35-0.5 (kırmızı yazı ve kehribar ! dışarıda kalır)
    rr = np.maximum(r, 1)
    return (al > 200) & (r > 90) & (g > 0.42 * rr) & (g < 0.72 * rr) & (b > 0.26 * rr) & (b < 0.6 * rr)


def content_mask(im):
    """Clawd + balon/simge (yumuşak gölge hariç)."""
    return np.asarray(im)[..., 3] > 160


def only_clawd(im):
    """Balon / zz gibi başın üstündeki her şeyi sil (compact/minimal için yalnız Clawd)."""
    # Gövde, turuncu içeren en uzun kesintisiz satır dizisidir (yazı/kalp kenarları kısa diziler).
    on = clawd_mask(im).sum(axis=1) >= im.size[0] * 0.03
    best, start, top = 0, None, 0
    for y, v in enumerate(list(on) + [False]):
        if v and start is None:
            start = y
        elif not v and start is not None:
            if y - start > best:
                best, top = y - start, start
            start = None
    cut = max(0, top - int(im.size[1] * 0.012))
    arr = np.array(im)
    arr[:cut, :, 3] = 0
    return Image.fromarray(arr, "RGBA")


def union_square(boxes, im_size, pad):
    x0 = min(b[0] for b in boxes); y0 = min(b[1] for b in boxes)
    x1 = max(b[2] for b in boxes); y1 = max(b[3] for b in boxes)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    half = min(max(x1 - x0, y1 - y0) / 2 * pad, im_size / 2)
    cx = min(max(cx, half), im_size - half); cy = min(max(cy, half), im_size - half)
    return int(round(cx - half)), int(round(cy - half)), int(round(cx + half)), int(round(cy + half))


masters = sorted(glob.glob(os.path.join(a.masters, "clawd-*-??.png")))
if not masters:
    sys.exit("master kare yok: " + a.masters)
by_state = {}
for p in masters:
    m = re.match(r"clawd-(\w+)-(\d\d)\.png$", os.path.basename(p))
    if m and m.group(1) in STATES:
        by_state.setdefault(m.group(1), []).append(p)
missing = [s for s in STATES if s not in by_state]
if missing:
    sys.exit("eksik durum: %s" % missing)

shutil.rmtree("assets/clawd", ignore_errors=True)
# Ada kırpımları: tüm durumlarda aynı kutu, böylece Clawd durum değişince büyüyüp küçülmez.
firsts = {s: load(by_state[s][0]) for s in STATES}
W = firsts[STATES[0]].size[0]
FULL_BOX = union_square([bbox(content_mask(im)) for im in firsts.values()], W, 1.06)
MINI_BOX = union_square([bbox(clawd_mask(only_clawd(im))) for im in firsts.values()], W, 1.08)
total = 0
for s in STATES:
    for p in by_state[s]:
        im = load(p)
        out = os.path.join("assets/clawd", os.path.basename(p))
        save_opt(im.resize((a.app_size, a.app_size), Image.LANCZOS), out)
        total += os.path.getsize(out)
    first = firsts[s]
    for suffix, img, size in (
        ("", first.crop(FULL_BOX), a.widget_size),
        ("-mini", only_clawd(first).crop(MINI_BOX), a.mini_size),
    ):
        d = "widget/Assets.xcassets/clawd-%s%s.imageset" % (s, suffix)
        shutil.rmtree(d, ignore_errors=True)
        fn = "clawd-%s%s@3x.png" % (s, suffix)
        save_opt(img.resize((size, size), Image.LANCZOS), os.path.join(d, fn))
        total += os.path.getsize(os.path.join(d, fn))
        json.dump({"images": [{"idiom": "universal", "scale": "1x"}, {"idiom": "universal", "scale": "2x"},
                              {"idiom": "universal", "filename": fn, "scale": "3x"}],
                   "info": {"author": "xcode", "version": 1}}, open(os.path.join(d, "Contents.json"), "w"), indent=1)

lines = ["// scripts/build_assets.py tarafından üretildi; elle düzenleme.",
         "import { ImageSourcePropType } from 'react-native';",
         "import { ClawdState } from './states';", "",
         "export const FRAMES: Record<ClawdState, ImageSourcePropType[]> = {"]
for s in STATES:
    lines.append("  %s: [" % s)
    for p in by_state[s]:
        lines.append("    require('../assets/clawd/%s')," % os.path.basename(p))
    lines.append("  ],")
lines += ["};", "", "export const FRAME_MS: Record<ClawdState, number> = %s;" % json.dumps(FRAME_MS).replace('"', ""), ""]
open("src/frames.ts", "w").write("\n".join(lines))
print("app+widget toplam: %.0f KB" % (total / 1024))

"""Clawd canlı evcil hayvan kareleri — headless Blender (Cycles) betiği.

Hareket referansı: kullanıcının gönderdiği piksel gif. Hareket (zıplama, ezilme/uzama, kolları
kaldırma) gif'ten alındı; gif'teki alt pencere/panel bilinçli olarak yok.

Kullanım (Blender 4.5 LTS resmi paketi önerilir, OpenImageDenoise içerir):
  blender -b -P blender/clawd_pet.py -- --out art/masters --blend art/blend/clawd.blend \
      [--states working,waiting,sleeping,missed,sad,question] [--size 1080] [--samples 512] \
      [--noise 0.004] [--only working:3]

Çıktı: RGBA, 16 bit, kayıpsız PNG (şeffaf arka plan, yumuşak temas gölgesi).
"""
import argparse
import json
import math
import os
import sys
import time

import bmesh
import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--out", default="art/masters")
ap.add_argument("--blend", default="")
ap.add_argument("--states", default="working,waiting,sleeping,missed,sad,question")
ap.add_argument("--size", type=int, default=1080)
ap.add_argument("--samples", type=int, default=512)
ap.add_argument("--noise", type=float, default=0.004, help="adaptif örnekleme eşiği")
ap.add_argument("--only", default="", help="durum:kare (tek kare deneme)")
ap.add_argument("--font", default="/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf")
args = ap.parse_args(argv)

U = 0.04  # 1 birim = 4 cm (Clawd ~ 55 cm boyunda; ışık enerjileri makul)

FRAMES = {"working": 10, "waiting": 8, "sleeping": 1, "missed": 1, "sad": 1, "question": 1}


def lin(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c) + (1.0,)


ORANGE = "#d97757"  # uygulamadaki Clawd turuncusu

# ------------------------------------------------------------------ malzemeler
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def principled(name, color, rough=0.4, coat=0.0, coat_rough=0.1, sss=0.0, emit=0.0, transmission=0.0, ior=1.45,
               spec=0.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    i = b.inputs
    i["Base Color"].default_value = lin(color)
    i["Roughness"].default_value = rough
    i["IOR"].default_value = ior
    i["Specular IOR Level"].default_value = spec
    i["Coat Weight"].default_value = coat
    i["Coat Roughness"].default_value = coat_rough
    if sss:
        i["Subsurface Weight"].default_value = sss
        i["Subsurface Radius"].default_value = (1.0, 0.35, 0.2)
        i["Subsurface Scale"].default_value = 0.6 * U
    if emit:
        i["Emission Color"].default_value = lin(color)
        i["Emission Strength"].default_value = emit
    if transmission:
        i["Transmission Weight"].default_value = transmission
    return m


M_BODY = principled("clawd", ORANGE, rough=0.42, coat=0.3, coat_rough=0.18, sss=0.04)
M_EYE = principled("eye", "#141417", rough=0.12, coat=1.0, coat_rough=0.03)
M_TEAR = principled("tear", "#cfe9ff", rough=0.02, transmission=1.0, ior=1.33)
M_BUBBLE = principled("bubble", "#f4f1ec", rough=0.38, coat=0.25, sss=0.05)
M_AMBER = principled("amber", "#f2a516", rough=0.3, coat=0.4)
M_PINK = principled("pink", "#ff5c9d", rough=0.28, coat=0.5)
M_ZZ = principled("zz", "#a9d6ff", rough=0.3, coat=0.3, emit=0.25)
M_INK = principled("ink", "#26262c", rough=0.4)
M_RED = principled("red", "#d9473a", rough=0.35, coat=0.3)


# ------------------------------------------------------------------ yardımcılar
def link(o, parent=None):
    scene.collection.objects.link(o)
    if parent is not None:
        o.parent = parent  # konumlar ebeveyne göre yerel
    return o


def smooth(o):
    for p in o.data.polygons:
        p.use_smooth = True


def empty(name, pos=(0, 0, 0), parent=None):
    o = bpy.data.objects.new(name, None)
    o.location = Vector(pos) * U
    return link(o, parent)


def rbox(name, w, d, h, pos, mat, bevel, parent=None, rot=(0, 0, 0), subsurf=2, seg=3):
    """Yuvarlak köşeli kutu: bevel + subdivision -> yumuşak squircle."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= w * U
        v.co.y *= d * U
        v.co.z *= h * U
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    o.location = Vector(pos) * U
    o.rotation_euler = rot
    link(o, parent)
    o.data.materials.append(mat)
    smooth(o)
    if bevel:
        b = o.modifiers.new("bevel", "BEVEL")
        b.width = bevel * U
        b.segments = seg
        b.limit_method = "NONE"
    if subsurf:
        s = o.modifiers.new("sub", "SUBSURF")
        s.levels = 1
        s.render_levels = subsurf
    return o


def sphere(name, r, pos, mat, parent=None, scale=(1, 1, 1)):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=64, v_segments=32, radius=r * U)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    o.location = Vector(pos) * U
    o.scale = scale
    link(o, parent)
    o.data.materials.append(mat)
    smooth(o)
    return o


def text(name, body, size, pos, mat, parent=None, depth=0.35):
    cu = bpy.data.curves.new(name, "FONT")
    cu.body = body
    cu.font = bpy.data.fonts.load(args.font, check_existing=True)
    cu.size = size * U
    cu.extrude = depth * U
    cu.bevel_depth = 0.08 * U
    cu.bevel_resolution = 3
    cu.align_x = "CENTER"
    cu.align_y = "CENTER"
    o = bpy.data.objects.new(name, cu)
    o.location = Vector(pos) * U
    o.rotation_euler = (math.radians(90), 0, 0)  # kameraya (-Y) baksın
    link(o, parent)
    o.data.materials.append(mat)
    return o


def heart(name, size, pos, mat, parent=None, puff=0.24):
    """Şişkin kalp: parametrik kontur + kürevari kalınlık profili."""
    n, rings = 96, 18
    k = size / 32.0

    def outline(t):
        x = 16 * math.sin(t) ** 3
        z = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        return x, z + 2.5

    pts = [outline(2 * math.pi * i / n) for i in range(n)]
    cz, depth = 0.5, puff * size
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()

    def ring(sc, sign):
        y = sign * depth * math.sqrt(max(0.0, 1 - sc * sc))
        return [bm.verts.new((px * sc * k * U, y * U, (cz + (pz - cz) * sc) * k * U)) for px, pz in pts]

    front = [ring(i / rings, -1) for i in range(rings, 0, -1)]
    back = [ring(i / rings, 1) for i in range(rings, 0, -1)]
    cf = bm.verts.new((0, -depth * U, cz * k * U))
    cb = bm.verts.new((0, depth * U, cz * k * U))
    for rs, flip, c in ((front, False, cf), (back, True, cb)):
        for r in range(len(rs) - 1):
            for i in range(n):
                j = (i + 1) % n
                f = [rs[r][i], rs[r][j], rs[r + 1][j], rs[r + 1][i]]
                bm.faces.new(f[::-1] if flip else f)
        for i in range(n):
            f = [rs[-1][i], rs[-1][(i + 1) % n], c]
            bm.faces.new(f[::-1] if flip else f)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6 * U)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    o.location = Vector(pos) * U
    link(o, parent)
    o.data.materials.append(mat)
    smooth(o)
    s = o.modifiers.new("sub", "SUBSURF")
    s.levels = 1
    s.render_levels = 1
    return o


def zglyph(name, s, pos, parent=None):
    t = 0.24 * s
    root = empty(name, pos, parent)
    rbox(name + "t", s, t, t, (0, 0, s / 2), M_ZZ, t * 0.45, root, subsurf=1)
    rbox(name + "b", s, t, t, (0, 0, -s / 2), M_ZZ, t * 0.45, root, subsurf=1)
    rbox(name + "d", math.hypot(s, s) * 0.96, t, t, (0, 0, 0), M_ZZ, t * 0.45, root,
         rot=(0, math.radians(-45), 0), subsurf=1)
    return root


def bubble(name, w, h, pos, tail_x=-0.3):
    """Konuşma balonu: yumuşak kutu + aşağıyı gösteren kuyruk."""
    root = empty(name, pos)
    rbox(name + "_b", w, 2.2, h, (0, 0, 0), M_BUBBLE, min(w, h) * 0.36, root)
    rbox(name + "_t", 2.4, 1.8, 2.4, (tail_x * w, 0, -h / 2 + 0.2), M_BUBBLE, 0.5, root,
         rot=(0, math.radians(45), 0))
    return root


# ------------------------------------------------------------------ Clawd
# Gif oranları (piksel sanatından): gövde 13 x 10, kollar yanlarda ortada, 4 ince bacak,
# gözler üst köşelere yakın küçük noktalar.
BODY_W, BODY_H, BODY_D = 13.0, 10.0, 8.5
LEG_L = 3.6


class Clawd:
    def __init__(self):
        self.root = empty("clawd")                               # zemindeki merkez
        self.body = empty("bodypiv", (0, 0, LEG_L), self.root)  # gövde altı: ezilme/eğilme pivotu
        rbox("body", BODY_W, BODY_D, BODY_H, (0, 0, BODY_H / 2), M_BODY, 2.6, self.body)
        self.arms = {}
        for side, sx in (("L", -1), ("R", 1)):
            piv = empty("arm" + side, (sx * (BODY_W / 2 - 0.4), 0, BODY_H * 0.48), self.body)
            rbox("arm" + side + "m", 3.4, 3.0, 2.9, (sx * 1.5, 0, 0), M_BODY, 1.2, piv)
            self.arms[side] = piv
        self.legs = []
        for i, x in enumerate((-4.6, -1.7, 1.7, 4.6)):
            piv = empty("leg%d" % i, (x, 0, LEG_L + 0.6), self.root)
            rbox("leg%dm" % i, 1.7, 2.0, LEG_L + 1.4, (0, 0, -(LEG_L + 1.4) / 2), M_BODY, 0.75, piv)
            self.legs.append(piv)
        self.face = empty("face", (0, -BODY_D / 2, 0), self.body)   # ön yüz düzlemi
        self.eyes = []

    def eyes_open(self, r=0.72, x=3.9, z=7.0, look=(0, 0)):
        for sx in (-1, 1):
            e = sphere("eye", r, (sx * x + look[0], -0.05, z + look[1]), M_EYE, self.face, scale=(1, 0.55, 1))
            self.eyes.append(e)

    def eyes_half(self, x=3.9, z=6.8):
        """Yarı kapalı: gövde renginde üst göz kapağı gözün üst yarısını örter."""
        for sx in (-1, 1):
            sphere("eye", 0.8, (sx * x, -0.05, z), M_EYE, self.face, scale=(1.1, 0.55, 1))
            rbox("lid", 2.2, 1.0, 1.0, (sx * x, -0.25, z + 0.45), M_BODY, 0.45, self.face, subsurf=2)

    def eyes_closed(self, x=3.9, z=6.6):
        """Kapalı göz: hafif aşağı kıvrık ince çizgi (uyku)."""
        for sx in (-1, 1):
            for k, dx in enumerate((-0.55, 0.0, 0.55)):
                rbox("lash", 0.8, 0.5, 0.32, (sx * x + dx, -0.1, z - (0.18 if k == 1 else 0.0)), M_EYE, 0.14,
                     self.face, subsurf=1)

    def eyes_wet(self, x=3.9, z=7.0):
        """Nemli gözler: biraz daha iri, parlak, altta yaş damlası."""
        self.eyes_open(r=0.9, x=x, z=z, look=(0, -0.2))
        for sx in (-1, 1):
            sphere("tear", 0.42, (sx * x + sx * 0.25, -0.35, z - 1.25), M_TEAR, self.face, scale=(0.9, 0.6, 1.3))
            sphere("glint", 0.2, (sx * x - 0.25, -0.6, z + 0.25), M_BUBBLE, self.face)

    # ---------------------------------------------------------- poz
    def pose(self, lift=0.0, squash=1.0, lean=0.0, tilt=0.0, arms=0.0, crouch=0.0, legs_tuck=0.0):
        """lift: zıplama yüksekliği; squash <1 ezilme, >1 uzama (hacim korunur);
        lean: öne/arkaya (X ekseni) derece; tilt: yana (Y ekseni) derece; arms: kol kaldırma derecesi;
        crouch: gövdeyi bacaklara doğru indirme (birim)."""
        self.root.location.z = lift * U
        self.body.location.z = (LEG_L - crouch) * U
        s = squash
        self.body.scale = (1 / math.sqrt(s), 1 / math.sqrt(s), s)
        self.body.rotation_euler = (math.radians(lean), math.radians(tilt), 0)
        self.arms["L"].rotation_euler = (0, math.radians(arms), 0)
        self.arms["R"].rotation_euler = (0, math.radians(-arms), 0)
        for i, leg in enumerate(self.legs):
            leg.scale = (1, 1, max(0.25, 1 - legs_tuck))


# ------------------------------------------------------------------ sahne
def stage():
    # Zemin yok (kullanıcı isteği: gif'teki alt pencere alınmaz). Görünmez gölge yakalayıcı
    # yalnızca ayakların altına yumuşak temas gölgesi bırakır; arka plan şeffaf.
    bpy.ops.mesh.primitive_plane_add(size=400 * U, location=(0, 0, 0))
    fl = bpy.context.active_object
    fl.name = "floor"
    fl.is_shadow_catcher = True

    w = bpy.data.worlds.new("w")
    scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = lin("#14141a")
    bg.inputs["Strength"].default_value = 0.35

    global target
    target = empty("target", (1.8, 0, 12.5))

    def area(name, loc, energy, size, color, shape="DISK"):
        d = bpy.data.lights.new(name, "AREA")
        d.energy, d.size, d.color, d.shape = energy, size, color, shape
        o = bpy.data.objects.new(name, d)
        o.location = Vector(loc) * U
        scene.collection.objects.link(o)
        c = o.constraints.new("TRACK_TO")
        c.target = target
        c.track_axis = "TRACK_NEGATIVE_Z"
        c.up_axis = "UP_Y"

    area("key", (-38, -52, 46), 420, 2.6, (1.0, 0.95, 0.88))      # yumuşak sıcak ana ışık
    area("fill", (46, -40, 14), 130, 2.4, (0.82, 0.9, 1.0))       # serin dolgu
    area("rim", (22, 42, 38), 360, 1.4, (1.0, 0.98, 0.95))        # kontur
    area("top", (0, -8, 70), 90, 3.0, (1.0, 1.0, 1.0))            # tepe yumuşatıcı

    cam = bpy.data.cameras.new("cam")
    cam.lens = 85
    cam.sensor_width = 36
    co = bpy.data.objects.new("cam", cam)
    az, el, dist = math.radians(-12), math.radians(9), 80
    off = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))) * dist
    co.location = target.location + off * U
    scene.collection.objects.link(co)
    c = co.constraints.new("TRACK_TO")
    c.target = target
    c.track_axis = "TRACK_NEGATIVE_Z"
    c.up_axis = "UP_Y"
    scene.camera = co


def configure():
    r = scene.render
    r.engine = "CYCLES"
    r.resolution_x = r.resolution_y = args.size
    r.resolution_percentage = 100
    r.film_transparent = True
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGBA"
    r.image_settings.color_depth = "16"
    r.image_settings.compression = 90
    # Standard: turuncu, uygulamadaki #d97757 tonundan sapmasın (AgX doygunluğu düşürüyordu)
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = -2.2
    c = scene.cycles
    c.device = "CPU"
    c.samples = args.samples
    c.use_adaptive_sampling = True
    c.adaptive_threshold = args.noise
    c.use_denoising = True
    c.denoiser = "OPENIMAGEDENOISE"
    c.denoising_input_passes = "RGB_ALBEDO_NORMAL"
    c.denoising_prefilter = "ACCURATE"
    c.max_bounces = 12
    c.diffuse_bounces = 4
    c.glossy_bounces = 6
    c.transmission_bounces = 8
    c.filter_width = 1.5
    r.use_persistent_data = True


# ------------------------------------------------------------------ durumlar
KEEP = {"floor", "target", "key", "fill", "rim", "top", "cam"}


def clear():
    for o in list(scene.objects):
        if o.name not in KEEP:
            bpy.data.objects.remove(o, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.curves):
        for d in list(coll):
            if d.users == 0:
                coll.remove(d)


PROP = (7.5, -1.0, 21.0)   # balonların yeri: başın sağ üstü


def build(state, i, n):
    clear()
    cl = Clawd()
    ph = 2 * math.pi * i / n
    if state == "working":
        # gif'teki zıplama: hazırlan (ezil) -> fırla (uza) -> tepe (kollar yukarı) -> in -> konma ezilmesi
        keys = [  # lift, squash, arms, legs_tuck, lean
            (0.0, 1.00, 0, 0.0, 0),
            (0.0, 0.86, -10, 0.0, 6),
            (0.0, 0.78, -14, 0.0, 9),
            (1.8, 1.14, 25, 0.0, 0),
            (4.2, 1.06, 70, 0.15, -3),
            (4.8, 1.00, 85, 0.25, -4),
            (3.6, 1.04, 55, 0.1, -2),
            (1.0, 1.12, 15, 0.0, 0),
            (0.0, 0.84, -12, 0.0, 6),
            (0.0, 0.96, -4, 0.0, 2),
        ]
        lift, sq, arms, tuck, lean = keys[i % len(keys)]
        cl.eyes_open(look=(0.5, -0.3))   # ekrana doğru, hafif aşağı (bilgisayarla uğraşıyor)
        cl.pose(lift=lift, squash=sq, arms=arms, legs_tuck=tuck, lean=lean)
    elif state == "waiting":
        cl.eyes_half()
        cl.pose(crouch=1.6, tilt=5.0 * math.sin(ph), squash=0.97 + 0.03 * math.cos(ph), lean=4 + 2 * math.cos(ph),
                arms=-8)
    elif state == "sleeping":
        cl.eyes_closed()
        cl.pose(crouch=3.2, squash=0.93, lean=7, tilt=-3, arms=-14)
        zglyph("z1", 2.0, (6.6, -1.0, 16.2))
        zglyph("z2", 3.0, (9.6, -1.0, 20.0))
        zglyph("z3", 1.4, (4.6, -1.0, 13.4))
    elif state == "missed":
        cl.eyes_wet()
        cl.pose(tilt=-10, squash=0.98, arms=-6)
        b = bubble("bub", 11.5, 7.4, PROP)
        heart("heart", 4.6, (-2.6, -1.25, 0.1), M_PINK, b)
        text("txt", "özledim", 1.7, (2.4, -1.3, -0.2), M_INK, b)
    elif state == "sad":
        cl.eyes_open(r=0.66, look=(0, -1.6))   # aşağı bakış
        cl.pose(lean=14, squash=0.95, crouch=0.8, arms=-18)
        b = bubble("bub", 14.0, 5.4, PROP)
        text("txt", "bir sorun var", 1.65, (0, -1.3, 0), M_RED, b)
    elif state == "question":
        cl.eyes_open(r=0.95, look=(0, 0.2))   # sana bakar, gözler iri
        cl.pose(squash=1.03, lean=-3, arms=12)
        b = bubble("bub", 6.6, 7.6, (6.8, -1.0, 21.0))
        rbox("exbar", 1.15, 1.0, 3.5, (0, -1.25, 0.95), M_AMBER, 0.5, b)
        sphere("exdot", 0.8, (0, -1.25, -2.25), M_AMBER, b)
    bpy.context.view_layer.update()


def main():
    os.makedirs(args.out, exist_ok=True)
    stage()
    configure()
    plan = []
    only = args.only.split(":") if args.only else None
    for st in args.states.split(","):
        n = FRAMES[st]
        for i in range(n):
            if only and (only[0] != st or int(only[1]) != i):
                continue
            plan.append((st, i, n))
    log_path = os.path.join(args.out, "render_log.json")
    log = json.load(open(log_path)) if os.path.exists(log_path) else {}
    for st, i, n in plan:
        build(st, i, n)
        name = "clawd-%s-%02d.png" % (st, i)
        path = os.path.abspath(os.path.join(args.out, name))
        scene.render.filepath = path
        t = time.time()
        bpy.ops.render.render(write_still=True)
        dt = time.time() - t
        log[name] = {"seconds": round(dt, 1), "bytes": os.path.getsize(path), "samples_max": args.samples,
                     "noise_threshold": args.noise, "size": args.size}
        print("RENDERED %s %.1fs %d bytes" % (name, dt, os.path.getsize(path)), flush=True)
        with open(log_path, "w") as f:
            json.dump(log, f, indent=1, sort_keys=True)
    if args.blend:
        os.makedirs(os.path.dirname(os.path.abspath(args.blend)), exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(args.blend))


main()

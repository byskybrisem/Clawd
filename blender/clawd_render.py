"""Clawd 3D kareleri — headless Blender betiği.

Kullanım:
  blender -b -P blender/clawd_render.py -- --out renders --blend blender-files/clawd.blend \
          [--states sleeping,working,question,missed,waiting] [--size 480] [--samples 128] \
          [--engine CYCLES|EEVEE] [--frames 10]

Oranlar src/ClawdPlaceholder.tsx'teki 10x10 piksel Clawd'dan gelir (1 piksel = 1 birim):
  gövde 8x6, kol 1x2, 4 bacak 1x2.5, göz 1x1.6. Piksel y aşağı, Blender Z yukarı.
"""
import bpy, bmesh, sys, os, json, math, time, argparse
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--out", default="renders")
ap.add_argument("--blend", default="")
ap.add_argument("--states", default="sleeping,working,question,missed,waiting")
ap.add_argument("--size", type=int, default=480)
ap.add_argument("--samples", type=int, default=128)
ap.add_argument("--engine", default="CYCLES")
ap.add_argument("--frames", type=int, default=10)
ap.add_argument("--only-frame", type=int, default=-1)
ap.add_argument("--transparent", action="store_true", help="şeffaf arka plan; zemin yalnızca gölge düşürür")
ap.add_argument("--exposure", type=float, default=-0.2)
args = ap.parse_args(argv)
args_exposure = args.exposure

U = 0.1  # 1 piksel birimi = 0.1 m (ışık enerjileri makul kalsın)

def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c]
    return (*lin, 1.0)

ORANGE = "#d97757"   # uygulamadaki Clawd ile aynı (src/states.ts)

# ---------------------------------------------------------------- sahne
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def mat(name, color, rough=0.4, metal=0.0, emit=0.0, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = srgb(color)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    for k in ("Coat Weight", "Clearcoat"):
        if k in b.inputs:
            b.inputs[k].default_value = coat
            break
    if emit > 0:
        for k in ("Emission Color", "Emission"):
            if k in b.inputs:
                b.inputs[k].default_value = srgb(color)
                break
        if "Emission Strength" in b.inputs:
            b.inputs["Emission Strength"].default_value = emit
    return m

M_BODY = mat("orange", ORANGE, rough=0.36, coat=0.25)
M_EYE = mat("eye", "#16161a", rough=0.18, coat=0.6)
M_WHITE = mat("bubble", "#f3efe8", rough=0.42)
M_AMBER = mat("amber", "#f5a300", rough=0.35, coat=0.2)
M_PINK = mat("pink", "#ff5fa2", rough=0.3, coat=0.3)
M_ZZ = mat("zz", "#9fd2ff", rough=0.3, emit=0.35)
M_CYAN = mat("cyan", "#32d2ee", rough=0.3, coat=0.3)
M_DARK = mat("hand", "#1b1b20", rough=0.4)
M_FLOOR = mat("floor", "#09090c", rough=0.7)

def link(obj, parent=None):
    scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent          # konumlar ebeveyne göre (yerel)
    return obj

def finish(obj, material, bevel, seg=6, wn=True):
    obj.data.materials.append(material)
    for p in obj.data.polygons:
        p.use_smooth = True
    if hasattr(obj.data, "use_auto_smooth"):          # Blender <= 4.0
        obj.data.use_auto_smooth = True
        obj.data.auto_smooth_angle = math.radians(50)
    if bevel > 0:
        m = obj.modifiers.new("bevel", "BEVEL")
        m.width = bevel * U
        m.segments = seg
        m.limit_method = "NONE"
    if wn and bevel > 0:
        w = obj.modifiers.new("wn", "WEIGHTED_NORMAL")
        w.keep_sharp = True
        w.weight = 50
    return obj

def box(name, w, d, h, pos, material, bevel, parent=None, rot=(0, 0, 0)):
    """w (X), d (Y), h (Z) birim; pos = merkez (birim)."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= w * U; v.co.y *= d * U; v.co.z *= h * U
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    o.location = Vector(pos) * U
    o.rotation_euler = rot
    link(o, parent)
    return finish(o, material, bevel)

def sphere(name, r, pos, material, parent=None, scale=(1, 1, 1)):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=24, radius=r * U)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    o.location = Vector(pos) * U
    o.scale = scale
    link(o, parent)
    return finish(o, material, 0)

def cone(name, r, h, pos, rot, material, parent=None):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=48, radius1=r * U, radius2=0.0, depth=h * U)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    o.location = Vector(pos) * U
    o.rotation_euler = rot
    link(o, parent)
    return finish(o, material, 0)

def empty(name, pos, parent=None):
    o = bpy.data.objects.new(name, None)
    o.location = Vector(pos) * U
    return link(o, parent)

def heart(name, size, pos, material, parent=None, puff=0.22):
    """Şişkin (balon) kalp: parametrik kalp konturu, merkeze doğru halkalar, kürevari yükseklik profili."""
    n, R = 96, 18
    k = size / 32.0
    def outline(t):
        x = 16 * math.sin(t) ** 3
        z = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        return x, z + 2.5                      # sınırlayıcı kutu merkezi ~ (0,0)
    pts = [outline(2 * math.pi * i / n) for i in range(n)]
    cz = 0.5                                    # içerde yıldız-şekilli merkez
    depth = puff * size
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    def ring(sc, sign):
        y = sign * depth * math.sqrt(max(0.0, 1 - sc * sc))
        return [bm.verts.new((px * sc * k * U, y * U, (cz + (pz - cz) * sc) * k * U)) for px, pz in pts]
    front = [ring(i / R, -1) for i in range(R, 0, -1)]      # kenar -> içeri
    back = [ring(i / R, 1) for i in range(R, 0, -1)]
    cf = bm.verts.new((0, -depth * U, cz * k * U))
    cb = bm.verts.new((0, depth * U, cz * k * U))
    for rings, flip, c in ((front, False, cf), (back, True, cb)):
        for r in range(len(rings) - 1):
            for i in range(n):
                j = (i + 1) % n
                f = [rings[r][i], rings[r][j], rings[r + 1][j], rings[r + 1][i]]
                bm.faces.new(f[::-1] if flip else f)
        last = rings[-1]
        for i in range(n):
            f = [last[i], last[(i + 1) % n], c]
            bm.faces.new(f[::-1] if flip else f)
    # ön ve arka yarının kenar halkaları aynı konumda (y=0): kaynakla
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6 * U)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    o.location = Vector(pos) * U
    link(o, parent)
    finish(o, material, 0, wn=False)
    sub = o.modifiers.new("sub", "SUBSURF")
    sub.levels = sub.render_levels = 1
    return o

def zglyph(name, s, pos, parent=None):
    t = 0.26 * s
    root = empty(name, pos, parent)
    box(name + "_t", s, t, t, (0, 0, s / 2), M_ZZ, t * 0.4, root)
    box(name + "_b", s, t, t, (0, 0, -s / 2), M_ZZ, t * 0.4, root)
    L = math.hypot(s, s) * 0.98
    box(name + "_d", L, t, t, (0, 0, 0), M_ZZ, t * 0.4, root, rot=(0, math.radians(-45), 0))
    return root

# ---------------------------------------------------------------- Clawd
def build_clawd(eye_scale=1.0, eyes_closed=False):
    root = empty("clawd", (0, 0, 0))
    head = empty("head", (0, 0, 3.0), root)               # gövde altı = pivot
    box("body", 8, 5, 6, (0, 0, 3), M_BODY, 1.0, head)
    arms = {}
    for side, x in (("L", -4.45), ("R", 4.45)):
        piv = empty("arm" + side, (x, 0, 4.0), head)       # omuz pivotu
        box("arm" + side, 1.15, 2.0, 2.0, (0, 0, -1.0), M_BODY, 0.38, piv)
        arms[side] = piv
    for i, x in enumerate((-2.5, -0.58, 0.58, 2.5)):
        box("leg%d" % i, 0.95 if i in (1, 2) else 1.0, 1.9, 2.9, (x, 0, 1.95), M_BODY, 0.34, root)
    eyes = []
    for x in (-1.5, 1.5):
        if eyes_closed:
            eyes.append(box("eye", 1.3, 0.45, 0.32, (x, -2.4, 3.2), M_EYE, 0.12, head))
        else:
            eyes.append(box("eye", 1.0 * eye_scale, 0.45, 1.6 * eye_scale, (x, -2.4, 3.2), M_EYE, 0.22 * eye_scale, head))
    return root, head, arms

# ---------------------------------------------------------------- rekvizit
PROP_C = (4.3, -0.3, 13.2)

def bubble(parent=None):
    root = empty("bubble", PROP_C, parent)
    box("bb", 5.4, 1.3, 4.2, (0, 0, 0), M_WHITE, 1.45, root)
    box("tail", 1.5, 1.0, 1.5, (-1.4, 0, -2.35), M_WHITE, 0.3, root, rot=(0, math.radians(45), 0))
    return root

def prop_exclaim():
    b = bubble()
    box("ex_bar", 0.62, 0.5, 1.7, (0, -0.8, 0.55), M_AMBER, 0.28, b)
    sphere("ex_dot", 0.42, (0, -0.8, -1.05), M_AMBER, b)

def prop_heart():
    b = bubble()
    h = heart("heart", 3.6, (0, -0.55, -0.1), M_PINK, b)

def prop_clock():
    root = empty("clock", (3.9, -0.3, 12.6))
    me = bpy.data.meshes.new("face")
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=64, radius1=2.0 * U, radius2=2.0 * U, depth=0.7 * U)
    bm.to_mesh(me); bm.free()
    face = bpy.data.objects.new("face", me)
    face.rotation_euler = (math.radians(90), 0, 0)
    link(face, root)
    finish(face, M_WHITE, 0.15, seg=4)
    me2 = bpy.data.meshes.new("rim")
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=64, radius1=2.35 * U, radius2=2.35 * U, depth=0.5 * U)
    bm.to_mesh(me2); bm.free()
    rim = bpy.data.objects.new("rim", me2)
    rim.rotation_euler = (math.radians(90), 0, 0)
    rim.location = (0, 0.08 * U, 0)
    link(rim, root)
    finish(rim, M_CYAN, 0.2, seg=4)
    # sayı işaretleri
    for k in range(4):
        a = k * math.pi / 2
        box("tick%d" % k, 0.22, 0.2, 0.5, (1.55 * math.sin(a), -0.45, 1.55 * math.cos(a)), M_DARK, 0.06, root,
            rot=(0, a, 0))
    # akrep (10) ve yelkovan (2)
    for name, length, ang, th in (("hour", 1.05, math.radians(-60), 0.26), ("min", 1.55, math.radians(60), 0.2)):
        piv = empty(name, (0, -0.55, 0), root)
        piv.rotation_euler = (0, -ang, 0)
        box(name + "_h", th, 0.22, length, (0, 0, length / 2), M_DARK, 0.07, piv)
    sphere("hub", 0.22, (0, -0.62, 0), M_CYAN, root)

# ---------------------------------------------------------------- sahne kurulumu
def setup_stage():
    bpy.ops.mesh.primitive_plane_add(size=600, location=(0, 0, 0.5 * U))
    fl = bpy.context.active_object
    fl.data.materials.append(M_FLOOR)
    if args.transparent:
        fl.is_shadow_catcher = True          # zemin görünmez, gölgesi kalır
    w = bpy.data.worlds.new("w")
    scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = srgb("#101014")
    bg.inputs["Strength"].default_value = 1.0

    def area(name, loc, energy, size, color):
        d = bpy.data.lights.new(name, "AREA")
        d.energy, d.size, d.color = energy, size, color
        o = bpy.data.objects.new(name, d)
        o.location = Vector(loc) * U
        scene.collection.objects.link(o)
        c = o.constraints.new("TRACK_TO")
        c.target = target
        c.track_axis = "TRACK_NEGATIVE_Z"; c.up_axis = "UP_Y"
        return o

    global target
    target = bpy.data.objects.new("target", None)
    target.location = Vector((0.8, 0, 8.4)) * U
    scene.collection.objects.link(target)
    area("key", (-22, -30, 30), 300, 3.2, (1.0, 0.96, 0.9))
    area("fill", (26, -24, 10), 140, 3.0, (0.8, 0.88, 1.0))
    area("rim", (10, 26, 30), 240, 2.0, (1.0, 1.0, 1.0))
    area("top", (0, -4, 40), 60, 4.0, (1.0, 1.0, 1.0))

    cam = bpy.data.cameras.new("cam")
    cam.lens = 75
    cam.sensor_width = 36
    co = bpy.data.objects.new("cam", cam)
    az, el, dist = math.radians(-16), math.radians(17), 40
    off = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))) * dist
    co.location = target.location + off * U
    scene.collection.objects.link(co)
    c = co.constraints.new("TRACK_TO")
    c.target = target; c.track_axis = "TRACK_NEGATIVE_Z"; c.up_axis = "UP_Y"
    scene.camera = co

def configure_render():
    r = scene.render
    r.resolution_x = r.resolution_y = args.size
    r.resolution_percentage = 100
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGBA" if args.transparent else "RGB"
    r.film_transparent = args.transparent
    r.image_settings.compression = 100
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.exposure = args_exposure
    if args.engine.upper() == "CYCLES":
        scene.render.engine = "CYCLES"
        scene.cycles.device = "CPU"
        scene.cycles.samples = args.samples
        # apt'taki Blender OpenImageDenoise olmadan derlenmiş: denoise kapalı, örnek sayısıyla temizlenir
        scene.cycles.use_denoising = False
        scene.cycles.max_bounces = 6
        scene.cycles.glossy_bounces = 4
        scene.cycles.filter_width = 1.5
    else:
        scene.render.engine = "BLENDER_EEVEE"
        scene.eevee.taa_render_samples = 64
        scene.eevee.use_gtao = True
        scene.eevee.use_soft_shadows = True
        scene.eevee.use_ssr = True

# ---------------------------------------------------------------- durumlar
def clear_clawd():
    for o in list(bpy.data.objects):
        if o.name.startswith(("clawd", "head", "body", "arm", "leg", "eye", "bubble", "bb", "tail", "ex_", "heart",
                              "clock", "face", "rim_", "tick", "hour", "min", "hub", "zz", "z1", "z2")):
            bpy.data.objects.remove(o, do_unlink=True)

def build_state(state, i=0, n=1):
    clear_clawd()
    for o in [o for o in bpy.data.objects if o.name.split(".")[0] in ("rim",) and o.type == "MESH"]:
        bpy.data.objects.remove(o, do_unlink=True)
    if state == "sleeping":
        root, head, arms = build_clawd(eyes_closed=True)
        head.rotation_euler = (0, math.radians(3), 0)
        zglyph("z1", 1.7, (2.6, -0.3, 11.0))
        zglyph("z2", 2.6, (5.0, -0.3, 13.4))
    elif state == "working":
        root, head, arms = build_clawd()
        ph = 2 * math.pi * i / n
        head.rotation_euler = (0, math.radians(3.5) * math.sin(ph), 0)
        head.location.z = (3.0 + 0.16 * math.sin(2 * ph)) * U
        arms["L"].rotation_euler = (0, math.radians(14) * math.sin(ph), 0)
        arms["R"].rotation_euler = (0, math.radians(14) * math.sin(ph + math.pi), 0)
    elif state == "question":
        root, head, arms = build_clawd(eye_scale=1.45)
        prop_exclaim()
    elif state == "missed":
        root, head, arms = build_clawd()
        head.rotation_euler = (0, math.radians(-9), 0)
        prop_heart()
    elif state == "waiting":
        root, head, arms = build_clawd()
        prop_clock()
    bpy.context.view_layer.update()

def main():
    os.makedirs(args.out, exist_ok=True)
    setup_stage()
    configure_render()
    log = []
    plan = []
    for st in args.states.split(","):
        n = args.frames if st == "working" else 1
        for i in range(n):
            if args.only_frame >= 0 and i != args.only_frame:
                continue
            plan.append((st, i, n))
    for st, i, n in plan:
        build_state(st, i, n)
        name = "clawd_%s%s.png" % (st, ("_%02d" % i) if n > 1 else "")
        path = os.path.join(args.out, name)
        scene.render.filepath = path
        t = time.time()
        bpy.ops.render.render(write_still=True)
        dt = time.time() - t
        size = os.path.getsize(path)
        log.append({"file": name, "seconds": round(dt, 2), "bytes": size})
        print("RENDERED %s %.1fs %d bytes" % (name, dt, size))
    with open(os.path.join(args.out, "render_log.json"), "w") as f:
        json.dump({"engine": args.engine, "size": args.size, "samples": args.samples, "frames": log}, f, indent=1)
    if args.blend:
        os.makedirs(os.path.dirname(args.blend) or ".", exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(args.blend))

main()

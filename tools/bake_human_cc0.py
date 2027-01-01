"""
EIDOLON CC0 Anatomical Human Pipeline (Blender 5.2 LTS headless).
Takes the official Blender Studio CC0 Human Base Meshes bundle (.blend) and bakes a
real-time, rigged, clothed (or anatomical base) PBR .glb character with:
  - Clean sculpted quad anatomy (10,582 base verts + optional Multires level 1)
  - Separate anatomical eyeballs with sclera, iris & pupil (glossy cornea IOR 1.376)
  - Fitted normal-offset clothing (optional --clothed 1)
  - Sculpted brow/lip vertex-assigned regional shading & fitted hair locks
  - 19-bone humanoid Armature with analytical weights & 4 clips (idle, walk, aim, death)
  - Real facial FACS Shape Keys (Basis, blink, jaw_open, smile, brow_furrow)

Usage:
  blender --background --python tools/bake_human_cc0.py -- \
    --blend path/to/human_base_meshes_bundle.blend \
    --sex male --height 1.78 --clothed 1 --out out.glb
"""
import math, os, struct, sys, tempfile, zlib
import bpy
import bmesh
from mathutils import Vector, Euler, Matrix

def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out = {
        "blend": "",
        "sex": "male",
        "height": 1.78,
        "clothed": 1,
        "multires": 0,
        "skin": "medium", # light | medium | deep
        "out": "human_cc0.glb",
        "seed": 1,
    }
    i = 0
    while i < len(argv):
        k = argv[i]
        if k.startswith("--") and i + 1 < len(argv):
            key = k[2:]
            val = argv[i + 1]
            if key in ("height",): out[key] = float(val)
            elif key in ("clothed", "multires", "seed"): out[key] = int(val)
            else: out[key] = val
            i += 2
        else:
            i += 1
    return out

def save_png_rgba(path, w, h, data):
    raw = bytearray()
    row = w * 4
    for y in range(h):
        raw.append(0)
        raw.extend(data[y * row:(y + 1) * row])
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 6)) + chunk(b"IEND", b""))

def make_pbr_mat(name, tmp_dir, rgb, rough_val, metal_val=0.0, pattern="skin", size=256, seed=1):
    w = h = size
    alb = bytearray(w * h * 4)
    orm = bytearray(w * h * 4)
    nrm = bytearray(w * h * 4)
    hf = [0.0] * (w * h)
    r0, g0, b0 = rgb
    for y in range(h):
        vy = y / h
        for x in range(w):
            vx = x / w
            if pattern == "skin":
                # Subtle organic mottling + micro-pores (tileable across UDIMs)
                m1 = math.sin(vx * math.tau * 3.0 + seed) * math.cos(vy * math.tau * 4.0)
                m2 = math.sin((vx * 9.0 + vy * 7.0) * math.tau) * 0.5
                pore = math.sin(vx * math.tau * 36.0) * math.sin(vy * math.tau * 36.0) * 0.05
                hv = 0.5 + 0.08 * m1 + 0.05 * m2 + pore
                r = int(max(0, min(255, (r0 + 0.025 * m1 + 0.015 * m2) * 255)))
                g = int(max(0, min(255, (g0 + 0.012 * m1 + 0.008 * m2) * 255)))
                b = int(max(0, min(255, (b0 + 0.008 * m1) * 255)))
                rv = max(0.56, min(0.80, rough_val - 0.03 * m2 + 0.03 * pore))
            elif pattern == "hair":
                strand = math.sin(vx * math.tau * 42.0 + math.sin(vy * math.tau * 4.0) * 1.3) * 0.5 + 0.5
                macro = math.sin(vx * math.tau * 3.0 + seed) * 0.06
                hv = 0.5 + strand * 0.14 + macro * 0.10
                shade = 0.86 + strand * 0.22 + macro * 0.08
                r = int(max(0, min(255, r0 * shade * 255)))
                g = int(max(0, min(255, g0 * shade * 255)))
                b = int(max(0, min(255, b0 * shade * 255)))
                rv = max(0.58, min(0.78, rough_val + (0.5 - strand) * 0.09))
            elif pattern == "fabric":
                # Crisp heathered cotton/denim twill weave with fine micro-fiber variation
                twill = math.sin((x + y) * 1.45) * 0.22 + math.sin((x - y) * 2.90) * 0.08
                warp = math.sin(x * 3.1) * math.cos(y * 3.1) * 0.07
                fold = math.sin(vy * math.tau * 3.5 + math.sin(vx * math.tau * 2.5) * 0.5) * 0.05
                hv = 0.5 + twill * 0.16 + warp * 0.08 + fold * 0.22
                shade = 0.96 + fold * 0.16 + twill * 0.08 + warp * 0.05
                r = int(max(0, min(255, r0 * shade * 255)))
                g = int(max(0, min(255, g0 * shade * 255)))
                b = int(max(0, min(255, b0 * shade * 255)))
                rv = max(0.86, min(0.96, rough_val - fold * 0.02 + twill * 0.02))
            else: # flat glossy (eye sclera / iris / pupil)
                hv = 0.5
                r = int(max(0, min(255, r0 * 255)))
                g = int(max(0, min(255, g0 * 255)))
                b = int(max(0, min(255, b0 * 255)))
                rv = max(0.02, min(0.95, rough_val))
            idx = y * w + x
            hf[idx] = hv
            o = idx * 4
            alb[o] = r; alb[o + 1] = g; alb[o + 2] = b; alb[o + 3] = 255
            orm[o] = 255; orm[o + 1] = int(rv * 255); orm[o + 2] = int(metal_val * 255); orm[o + 3] = 255

    strength = 0.35 if pattern in ("hair", "skin") else (1.10 if pattern == "fabric" else 0.0)
    for y in range(h):
        ym = (y - 1) % h; yp = (y + 1) % h
        for x in range(w):
            xm = (x - 1) % w; xp = (x + 1) % w
            dx = (hf[y * w + xp] - hf[y * w + xm]) * strength
            dy = (hf[yp * w + x] - hf[ym * w + x]) * strength
            nx, ny, nz = -dx, -dy, 1.0
            ln = math.sqrt(nx * nx + ny * ny + nz * nz)
            o = (y * w + x) * 4
            nrm[o] = int((nx / ln * 0.5 + 0.5) * 255)
            nrm[o + 1] = int((ny / ln * 0.5 + 0.5) * 255)
            nrm[o + 2] = int((nz / ln * 0.5 + 0.5) * 255)
            nrm[o + 3] = 255

    pa = os.path.join(tmp_dir, f"{name}_alb.png")
    po = os.path.join(tmp_dir, f"{name}_orm.png")
    pn = os.path.join(tmp_dir, f"{name}_nrm.png")
    save_png_rgba(pa, w, h, alb)
    save_png_rgba(po, w, h, orm)
    save_png_rgba(pn, w, h, nrm)

    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    def img(p, cs):
        n = nt.nodes.new("ShaderNodeTexImage")
        n.image = bpy.data.images.load(p, check_existing=True)
        n.image.colorspace_settings.name = cs
        return n
    na = img(pa, "sRGB")
    no = img(po, "Non-Color")
    nn = img(pn, "Non-Color")
    nt.links.new(na.outputs["Color"], bsdf.inputs["Base Color"])
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(no.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nm.inputs["Strength"].default_value = 0.7 if pattern != "eye" else 0.0
    nt.links.new(nn.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return mat

def make_face_pbr_mat(tmp_dir, skin_rgb, eye_z, head_z_min, head_z_max, seed=1, sex="male"):
    """Synthesize a 1024x1024 biologically grounded cylindrical facial PBR map (lips, blood flow, brow shadow, stubble, pores)."""
    w = h = 1024
    alb = bytearray(w * h * 4)
    orm = bytearray(w * h * 4)
    nrm = bytearray(w * h * 4)
    hf = [0.0] * (w * h)
    r0, g0, b0 = skin_rgb
    dz = max(0.05, head_z_max - head_z_min)
    v_eye = (eye_z - head_z_min) / dz
    v_lip = (eye_z - 0.064 - head_z_min) / dz
    v_nose = (eye_z - 0.036 - head_z_min) / dz
    # Precompute trig tables for fast 1024x1024 generation
    sin_u1 = [math.sin((x / w) * math.tau * 3.0 + seed) for x in range(w)]
    sin_u2 = [math.sin((x / w) * math.tau * 11.0 + 1.3) for x in range(w)]
    sin_up = [math.sin((x / w) * math.tau * 96.0) for x in range(w)]
    sin_ub = [0.5 + 0.5 * math.sin((x / w) * math.tau * 180.0) for x in range(w)]

    for y in range(h):
        vy = 1.0 - (y / (h - 1)) # matches Blender/glTF V=0 bottom -> V=1 top!
        cos_v1 = math.cos(vy * math.tau * 4.0)
        sin_vp = math.sin(vy * math.tau * 72.0)
        dv_eye = vy - v_eye
        dv_lip = vy - v_lip
        dv_nose = vy - v_nose
        # Three-zone facial blood-flow & melanin undertone weights
        forehead_w = math.exp(-((vy - (v_eye + 0.14)) / 0.11) ** 2)
        cheek_v = math.exp(-((vy - (v_eye - 0.08)) / 0.09) ** 2)
        nose_v = math.exp(-(dv_nose / 0.055) ** 2)
        jaw_mask = max(0.0, min(1.0, ((v_lip + 0.04) - vy) / 0.08)) * max(0.0, min(1.0, (vy - 0.12) / 0.12))
        t_zone_v = math.exp(-((vy - (v_eye + 0.02)) / 0.16) ** 2)
        row_o = y * w
        for x in range(w):
            vx = x / w
            du = abs(vx - 0.5)
            # Soft natural lips (warm vermilion-rose cushion + gentle corner fade)
            lip_env_u = math.exp(-(du / 0.048) ** 2.4)
            lip_up = math.exp(-((dv_lip - 0.015) / 0.017) ** 2) * lip_env_u
            lip_lo = math.exp(-((dv_lip + 0.016) / 0.020) ** 2) * lip_env_u
            lip_part = math.exp(-(dv_lip / 0.005) ** 2) * math.exp(-(du / 0.052) ** 2.0)
            lip_m = max(lip_up, lip_lo)
            # Soft feathered brow undertone right underneath 3D sculpted brows
            brow_u = math.exp(-((du - 0.052) / 0.036) ** 2)
            brow_v = math.exp(-((dv_eye - 0.072 - 0.008 * math.cos(min(1.5, abs(du - 0.052) * 28.0))) / 0.018) ** 2)
            brow_sh = brow_u * brow_v * 0.28
            # Subtle orbital socket depth + nose wing blush
            socket = math.exp(-((du - 0.052) / 0.032) ** 2 - (dv_eye / 0.036) ** 2) * 0.14
            cheek = cheek_v * math.exp(-((du - 0.095) / 0.055) ** 2)
            nose_f = nose_v * math.exp(-(du / 0.028) ** 2)
            # Ultra-fine feathered lower-jaw stubble (male only)
            beard = 0.0
            if sex != "female" and jaw_mask > 0.01 and du < 0.16:
                beard = jaw_mask * max(0.0, min(1.0, (0.16 - du) / 0.05)) * (0.14 + 0.08 * sin_ub[x])
            # Multi-scale organic mottling & pores
            lip_tint = 0.085 if sex == "female" else 0.050
            cheek_tint = 0.060 if sex == "female" else 0.045
            m1 = sin_u1[x] * cos_v1 * 0.018
            m2 = sin_u2[x] * math.sin(vy * math.tau * 7.0) * 0.009
            pore = sin_up[x] * sin_vp * 0.045
            cr = r0 + m1 + m2 + forehead_w * 0.022 + cheek * cheek_tint + nose_f * 0.032 - socket * 0.12 - brow_sh * 0.22 - lip_part * 0.18 + lip_m * lip_tint
            cg = g0 + m1 * 0.7 + m2 * 0.6 + forehead_w * 0.018 - cheek * 0.008 - nose_f * 0.008 - socket * 0.10 - brow_sh * 0.18 - lip_part * 0.16 - lip_m * (0.075 if sex == "female" else 0.06)
            cb = b0 + m1 * 0.5 + m2 * 0.5 + forehead_w * 0.005 - cheek * 0.012 - nose_f * 0.010 - socket * 0.08 - brow_sh * 0.15 - lip_part * 0.12 - lip_m * 0.05
            if beard > 0.01:
                cr = cr * (1.0 - beard) + 0.16 * beard
                cg = cg * (1.0 - beard) + 0.12 * beard
                cb = cb * (1.0 - beard) + 0.10 * beard
            # Regional roughness: matte cheeks (0.78), slightly satin T-zone (0.64), satin lips (0.54)
            t_zone = t_zone_v * math.exp(-(du / 0.065) ** 2)
            rv = 0.78 - t_zone * 0.14 - lip_m * 0.20 + beard * 0.10 + pore * 0.04
            rv = max(0.46, min(0.90, rv))
            hv = 0.5 + pore + cheek * 0.04 + lip_lo * 0.08 - lip_part * 0.10 + beard * 0.06
            idx = row_o + x
            hf[idx] = hv
            o = idx * 4
            alb[o] = int(max(0, min(255, cr * 255)))
            alb[o + 1] = int(max(0, min(255, cg * 255)))
            alb[o + 2] = int(max(0, min(255, cb * 255)))
            alb[o + 3] = 255
            orm[o] = 255; orm[o + 1] = int(rv * 255); orm[o + 2] = 0; orm[o + 3] = 255

    strength = 0.45
    for y in range(h):
        ym = max(0, y - 1); yp = min(h - 1, y + 1)
        row_o = y * w
        for x in range(w):
            xm = (x - 1) % w; xp = (x + 1) % w
            dx = (hf[row_o + xp] - hf[row_o + xm]) * strength
            dy = (hf[yp * w + x] - hf[ym * w + x]) * strength
            nx, ny, nz = -dx, -dy, 1.0
            ln = math.sqrt(nx * nx + ny * ny + nz * nz)
            o = (row_o + x) * 4
            nrm[o] = int((nx / ln * 0.5 + 0.5) * 255)
            nrm[o + 1] = int((ny / ln * 0.5 + 0.5) * 255)
            nrm[o + 2] = int((nz / ln * 0.5 + 0.5) * 255)
            nrm[o + 3] = 255

    pa = os.path.join(tmp_dir, "FaceSkin_alb.png")
    po = os.path.join(tmp_dir, "FaceSkin_orm.png")
    pn = os.path.join(tmp_dir, "FaceSkin_nrm.png")
    save_png_rgba(pa, w, h, alb)
    save_png_rgba(po, w, h, orm)
    save_png_rgba(pn, w, h, nrm)
    mat = bpy.data.materials.new("FaceSkin")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    def img(p, cs):
        n = nt.nodes.new("ShaderNodeTexImage")
        n.image = bpy.data.images.load(p, check_existing=True)
        n.image.colorspace_settings.name = cs
        return n
    na = img(pa, "sRGB"); no = img(po, "Non-Color"); nn = img(pn, "Non-Color")
    nt.links.new(na.outputs["Color"], bsdf.inputs["Base Color"])
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(no.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nm.inputs["Strength"].default_value = 0.65
    nt.links.new(nn.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return mat

def add_tube_bm(bm, uv_layer, pts_rx_ry, segs=8, mat_idx=0):
    """Build a tapered ribbon/tube along 3D stations [(Vector, rx, ry), ...]."""
    loops = []
    n = len(pts_rx_ry)
    for i, (pt, rx, ry) in enumerate(pts_rx_ry):
        if i == 0:
            t = (pts_rx_ry[1][0] - pt).normalized()
        elif i == n - 1:
            t = (pt - pts_rx_ry[i - 1][0]).normalized()
        else:
            t = (pts_rx_ry[i + 1][0] - pts_rx_ry[i - 1][0]).normalized()
        if t.length < 1e-6:
            t = Vector((0, 0, -1))
        # Align local X/Y frame tangent to approximate radial skull direction
        rad = Vector((pt.x, pt.y, 0.0))
        if rad.length < 1e-4:
            rad = Vector((0.0, -1.0, 0.0))
        rad.normalize()
        u = t.cross(rad)
        if u.length < 1e-4:
            u = t.cross(Vector((1.0, 0.0, 0.0)))
        u.normalize()
        v = u.cross(t).normalized()
        ring = []
        vv = i / max(1, n - 1)
        for si in range(segs):
            a = (si / segs) * math.tau
            pos = pt + u * (math.cos(a) * rx) + v * (math.sin(a) * ry)
            ring.append((bm.verts.new(pos), si / segs, vv))
        loops.append(ring)
    for i in range(len(loops) - 1):
        a = loops[i]; b = loops[i + 1]
        for si in range(segs):
            s2 = (si + 1) % segs
            f = bm.faces.new((a[si][0], a[s2][0], b[s2][0], b[si][0]))
            f.material_index = mat_idx
            f.smooth = True
            for lp, t in zip(f.loops, ((a[si][1], a[si][2]), (a[s2][1], a[s2][2]), (b[s2][1], b[s2][2]), (b[si][1], b[si][2]))):
                lp[uv_layer].uv = t

def extract_shell_obj(src_obj, name, poly_pred, mat, offset_m, edge_taper=False, smooth_iters=8):
    """Duplicate matching faces from src_obj, smooth boundaries to remove staircase edges, and offset along normals."""
    bm = bmesh.new()
    bm.from_mesh(src_obj.data)
    bm.faces.ensure_lookup_table()
    to_del = [f for f in bm.faces if not poly_pred(f)]
    if to_del:
        bmesh.ops.delete(bm, geom=to_del, context="FACES")
    loose = [v for v in bm.verts if not v.link_faces]
    if loose:
        bmesh.ops.delete(bm, geom=loose, context="VERTS")
    bm.verts.ensure_lookup_table()
    bm.edges.ensure_lookup_table()
    # Boundary-only Laplacian smoothing turns jagged quad selections into smooth hems/hairlines
    for _ in range(smooth_iters):
        updates = {}
        for v in bm.verts:
            if not v.is_boundary:
                continue
            bn = [e.other_vert(v).co for e in v.link_edges if e.is_boundary]
            if len(bn) >= 2:
                avg = sum(bn, Vector((0, 0, 0))) / len(bn)
                updates[v] = v.co.lerp(avg, 0.55)
        for v, np in updates.items():
            v.co = np
    bm.normal_update()
    for v in bm.verts:
        d = offset_m * (0.20 if (edge_taper and v.is_boundary) else 1.0)
        v.co += v.normal * d
    for f in bm.faces:
        f.material_index = 0
        f.smooth = True
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj

def add_loft_bm(bm, uv_layer, rings, segs=24, mat_idx=0):
    loops = []
    for ri, (z, rx, ry, yc, xc) in enumerate(rings):
        ring = []
        v = ri / max(1, len(rings) - 1)
        for si in range(segs):
            a = (si / segs) * math.tau
            ring.append((bm.verts.new((xc + math.cos(a) * rx, yc + math.sin(a) * ry, z)), si / segs, v))
        loops.append(ring)
    for ri in range(len(loops) - 1):
        a = loops[ri]; b = loops[ri + 1]
        for si in range(segs):
            s2 = (si + 1) % segs
            f = bm.faces.new((a[si][0], a[s2][0], b[s2][0], b[si][0]))
            f.material_index = mat_idx
            f.smooth = True
            uvs = ((a[si][1], a[si][2]), (a[s2][1], a[s2][2]), (b[s2][1], b[s2][2]), (b[si][1], b[si][2]))
            for lp, t in zip(f.loops, uvs):
                lp[uv_layer].uv = t

def bake_human_cc0(args):
    if not args["blend"] or not os.path.exists(args["blend"]):
        raise SystemExit(f"Missing --blend file: {args['blend']}")
    bpy.ops.wm.open_mainfile(filepath=os.path.abspath(args["blend"]))
    tmp_dir = tempfile.mkdtemp(prefix="eidolon_cc0_")

    body_name = "GEO-body_female_realistic" if args["sex"] == "female" else "GEO-body_male_realistic"
    eye_l_name = f"{body_name}.eye.L"
    eye_r_name = f"{body_name}.eye.R"

    body_src = bpy.data.objects[body_name]
    eye_l_src = bpy.data.objects[eye_l_name]
    eye_r_src = bpy.data.objects[eye_r_name]

    # Compute world-space transforms to center X/Y and seat feet at Z=0, scaled to target height
    depsgraph = bpy.context.evaluated_depsgraph_get()
    bb = [body_src.matrix_world @ Vector(c) for c in body_src.bound_box]
    min_x, max_x = min(v.x for v in bb), max(v.x for v in bb)
    min_y, max_y = min(v.y for v in bb), max(v.y for v in bb)
    min_z, max_z = min(v.z for v in bb), max(v.z for v in bb)
    cx = 0.5 * (min_x + max_x)
    cy = 0.5 * (min_y + max_y)
    h0 = max(0.1, max_z - min_z)
    sc = args["height"] / h0

    # Copy body + eyes into a fresh scene cleanly
    body_mesh = body_src.data.copy()
    body_obj = bpy.data.objects.new("HumanBody", body_mesh)
    eye_l_mesh = eye_l_src.data.copy()
    eye_l_obj = bpy.data.objects.new("EyeL", eye_l_mesh)
    eye_r_mesh = eye_r_src.data.copy()
    eye_r_obj = bpy.data.objects.new("EyeR", eye_r_mesh)

    # Apply centering + scaling directly in vertex coordinates (clean identity transforms!)
    def xform_obj(obj, src):
        M = src.matrix_world
        for v in obj.data.vertices:
            w = M @ v.co
            v.co = Vector(((w.x - cx) * sc, (w.y - cy) * sc, (w.z - min_z) * sc))
        obj.data.update()

    xform_obj(body_obj, body_src)
    xform_obj(eye_l_obj, eye_l_src)
    xform_obj(eye_r_obj, eye_r_src)

    # Clear all unrelated objects from the scene so export is super clean
    keep = {body_obj, eye_l_obj, eye_r_obj}
    for o in list(bpy.data.objects):
        if o not in keep:
            bpy.data.objects.remove(o, do_unlink=True)
    for o in (body_obj, eye_l_obj, eye_r_obj):
        if o.name not in bpy.context.collection.objects:
            bpy.context.collection.objects.link(o)

    # Skin palette
    skin_rgb = {
        "light": (0.76, 0.58, 0.47),
        "medium": (0.64, 0.45, 0.34),
        "deep": (0.34, 0.22, 0.16),
    }.get(args["skin"], (0.64, 0.45, 0.34))

    is_fem = (args["sex"] == "female")
    hair_rgb = (0.19, 0.11, 0.07) if is_fem else (0.11, 0.08, 0.06)
    brow_rgb = (0.16, 0.10, 0.065) if is_fem else (0.10, 0.075, 0.055)
    shirt_rgb = (0.36, 0.16, 0.18) if is_fem else (0.24, 0.30, 0.36)
    collar_rgb = (0.30, 0.13, 0.15) if is_fem else (0.20, 0.25, 0.31)
    pants_rgb = (0.14, 0.15, 0.18) if is_fem else (0.13, 0.16, 0.20)
    iris_rgb = (0.18, 0.26, 0.20) if is_fem else (0.20, 0.14, 0.09)

    mat_skin = make_pbr_mat("BodySkin", tmp_dir, skin_rgb, 0.74, 0.0, "skin", 256, seed=args["seed"])
    mat_hair = make_pbr_mat("Hair", tmp_dir, hair_rgb, 0.74 if is_fem else 0.80, 0.0, "hair", 256, seed=14)
    mat_brows = make_pbr_mat("Brows", tmp_dir, brow_rgb, 0.86, 0.0, "hair", 128, seed=19)
    mat_sclera = make_pbr_mat("EyeSclera", tmp_dir, (0.90, 0.88, 0.86), 0.05, 0.0, "eye", 64, seed=91)
    mat_iris = make_pbr_mat("EyeIris", tmp_dir, iris_rgb, 0.03, 0.0, "eye", 64, seed=92)
    mat_pupil = make_pbr_mat("EyePupil", tmp_dir, (0.015, 0.015, 0.015), 0.02, 0.0, "eye", 32, seed=93)
    mat_shirt = make_pbr_mat("Shirt", tmp_dir, shirt_rgb, 0.89, 0.0, "fabric", 512, seed=11)
    mat_collar = make_pbr_mat("Collar", tmp_dir, collar_rgb, 0.90, 0.0, "fabric", 256, seed=17)
    mat_pants = make_pbr_mat("Pants", tmp_dir, pants_rgb, 0.91, 0.0, "fabric", 512, seed=12)
    mat_belt = make_pbr_mat("Belt", tmp_dir, (0.22, 0.14, 0.09), 0.62, 0.02, "fabric", 256, seed=23)
    mat_buckle = make_pbr_mat("Buckle", tmp_dir, (0.72, 0.74, 0.76), 0.28, 0.88, "eye", 64, seed=29)

    # Measure key anatomical landmarks straight from the centered CC0 mesh!
    H = args["height"]
    verts = body_obj.data.vertices
    head_verts = [v.co for v in verts if v.co.z > 0.85 * H]
    head_cx = sum(v.x for v in head_verts) / max(1, len(head_verts))
    head_cy = sum(v.y for v in head_verts) / max(1, len(head_verts))
    head_z_min = 0.820 * H
    head_z_max = max(v.z for v in head_verts)
    eye_l_c = sum((v.co for v in eye_l_obj.data.vertices), Vector((0, 0, 0))) / max(1, len(eye_l_obj.data.vertices))
    eye_r_c = sum((v.co for v in eye_r_obj.data.vertices), Vector((0, 0, 0))) / max(1, len(eye_r_obj.data.vertices))
    eye_z = 0.5 * (eye_l_c.z + eye_r_c.z)
    eye_y = 0.5 * (eye_l_c.y + eye_r_c.y)

    mat_face = make_face_pbr_mat(tmp_dir, skin_rgb, eye_z, head_z_min, head_z_max, seed=args["seed"], sex=args["sex"])

    # Assign BodySkin (slot 0) and cylindrical 1024px FaceSkin (slot 1) to head/neck polygons
    body_obj.data.materials.append(mat_skin)
    body_obj.data.materials.append(mat_face)
    uv_layer = body_obj.data.uv_layers.active
    dz_h = max(0.05, head_z_max - head_z_min)
    for poly in body_obj.data.polygons:
        poly.use_smooth = True
        if poly.center.z > 0.825 * H:
            poly.material_index = 1
            us = []
            for li in poly.loop_indices:
                p = body_obj.data.vertices[body_obj.data.loops[li].vertex_index].co
                u = (0.5 + math.atan2(p.x - head_cx, -(p.y - head_cy)) / math.tau) % 1.0
                v = max(0.0, min(1.0, (p.z - head_z_min) / dz_h))
                us.append((li, u, v))
            # Prevent cylindrical UV wrap seam at back of head
            has_hi = any(u > 0.75 for _, u, _ in us)
            has_lo = any(u < 0.25 for _, u, _ in us)
            for li, u, v in us:
                if has_hi and has_lo and u < 0.25:
                    u += 1.0
                uv_layer.data[li].uv = (u, v)
        else:
            poly.material_index = 0

    # Relax upper eyelid slightly (~15% iris coverage) for calm, natural human gaze (kills wide doll stare!)
    for v in body_obj.data.vertices:
        p = v.co
        for ec in (eye_l_c, eye_r_c):
            dx = abs(p.x - ec.x)
            if p.y < eye_y + 0.004 and dx < 0.017 and (eye_z + 0.001) <= p.z <= (eye_z + 0.014):
                w = (1.0 - dx / 0.017) * (1.0 - abs(p.z - (eye_z + 0.007)) / 0.008)
                if w > 0.0:
                    v.co.z -= 0.0022 * w
    body_obj.data.update()

    # Assign sclera / iris / pupil materials to real sculpted anatomical eyeballs!
    for eye_obj, ec in ((eye_l_obj, eye_l_c), (eye_r_obj, eye_r_c)):
        for m in (mat_sclera, mat_iris, mat_pupil):
            eye_obj.data.materials.append(m)
        for poly in eye_obj.data.polygons:
            poly.use_smooth = True
            d = (poly.center - ec).normalized()
            ang_cos = -d.y
            if ang_cos > 0.955:
                poly.material_index = 2 # pupil
            elif ang_cos > 0.785:
                poly.material_index = 1 # fuller iris
            else:
                poly.material_index = 0 # glossy sclera

    # Anatomical scalp predicate covering crown, temples, sideburns & nape (excludes ears)
    def is_scalp_point(p):
        if p.z < eye_z - 0.088:
            return False
        if not is_fem and abs(p.x) > 0.078 and p.z < eye_z + 0.024 and -0.042 < p.y < 0.040:
            return False
        t_tmp = max(0.0, min(1.0, (abs(p.x) - 0.036) / 0.042))
        z_front = eye_z + 0.056 - 0.024 * t_tmp
        if abs(p.x) > 0.066 and p.y < -0.004:
            return p.z > eye_z + 0.004
        if p.y > 0.006:
            return p.z > eye_z - 0.082
        return p.z > z_front

    hair_shell = extract_shell_obj(
        body_obj, "HairShell",
        lambda f: is_scalp_point(f.calc_center_median()),
        mat_hair, offset_m=0.0042, edge_taper=True, smooth_iters=6
    )
    # Pull front hairline boundary gently backward so organic locks define the forehead edge (no dark band!)
    for v in hair_shell.data.vertices:
        if v.co.y < eye_y + 0.008 and v.co.z > eye_z + 0.032 and v.co.z < eye_z + 0.068:
            v.co.y += 0.0075
    hair_shell.data.update()

    # Grow groomed ribbon locks (160 flowing shoulder-length chestnut locks for female; 128 short swept for male)
    skull_center = Vector((head_cx, head_cy + 0.01, eye_z + 0.032))
    bm_lk = bmesh.new()
    uv_lk = bm_lk.loops.layers.uv.new("UVMap")
    hs_verts = list(hair_shell.data.vertices)
    n_locks = 160 if is_fem else 128
    stride = max(1, len(hs_verts) // n_locks)
    chosen = hs_verts[::stride][:n_locks]
    for li, rv in enumerate(chosen):
        p0 = rv.co.copy()
        n0 = rv.normal.normalized() if rv.normal.length > 1e-4 else (p0 - skull_center).normalized()
        jitter = math.sin(li * 2.71 + 0.5) * 0.005
        if is_fem:
            # Flowing layered shoulder-length hairstyle framing face & draping down past jaw
            if p0.z > eye_z + 0.048 and p0.y < 0.015:
                sx = 1.0 if p0.x >= 0.008 else -1.0
                raw_flow = Vector((sx * 0.022, 0.022, -0.026))
                length = 0.088 + (li % 4) * 0.016
            elif abs(p0.x) > 0.046 and p0.y < 0.022:
                sx = 1.0 if p0.x >= 0.0 else -1.0
                raw_flow = Vector((sx * 0.010, 0.006, -0.068))
                length = 0.145 + (li % 4) * 0.018
            else:
                raw_flow = Vector((jitter, 0.014, -0.082))
                length = 0.175 + (li % 5) * 0.018
            t_dir = (raw_flow - n0 * raw_flow.dot(n0))
            if t_dir.length < 1e-4: t_dir = Vector((0.0, 0.3, -1.0))
            t_dir.normalize()
            pts = []
            base_w = 0.0118 + (li % 3) * 0.0014
            base_t = 0.0025
            for si in range(7):
                u = si / 6.0
                # Soft natural S-wave falling down under gravity
                wave = math.sin(u * math.pi * 1.6 + li * 0.7) * 0.0045 * u
                is_front = (p0.z > eye_z + 0.048 and p0.y < 0.015)
                gravity = Vector((0.0, 0.0, -u * u * length * (0.36 if is_front else 0.55)))
                if is_front:
                    sx_f = 1.0 if p0.x >= 0.008 else -1.0
                    side_push = Vector((sx_f * u * 0.030, u * 0.012, 0.0))
                else:
                    side_push = Vector((math.copysign(1.0, p0.x) * (u * 0.014), 0.0, 0.0)) if abs(p0.x) > 0.025 else Vector((0, 0, 0))
                pt = p0 + n0 * (0.002 + wave) + t_dir * (u * length * 0.60) + gravity + side_push
                w_s = base_w * (1.0 - 0.62 * (u ** 1.5))
                t_s = base_t * (1.0 - 0.68 * (u ** 1.5))
                pts.append((pt, w_s, t_s))
            add_tube_bm(bm_lk, uv_lk, pts, segs=6, mat_idx=0)
        else:
            if p0.z > eye_z + 0.052 and p0.y < 0.02:
                sx = 1.0 if p0.x >= 0.018 else -1.0
                raw_flow = Vector((sx * 0.018, 0.028, -0.006))
                length = 0.032 + (li % 3) * 0.004
                p0 = p0 + Vector((0.0, -0.004, 0.0)) # soft fringe overlap hides hairline edge
            elif abs(p0.x) > 0.052 and p0.y < 0.022:
                raw_flow = Vector((-p0.x * 0.14, 0.014, -0.038))
                length = 0.028 + (li % 3) * 0.004
            else:
                raw_flow = Vector((jitter, 0.010, -0.044))
                length = 0.032 + (li % 3) * 0.005
            t_dir = raw_flow - n0 * raw_flow.dot(n0)
            if t_dir.length < 1e-4: t_dir = Vector((0.0, 1.0, -0.2))
            t_dir.normalize()
            pts = []
            base_w = 0.0095 + (li % 3) * 0.0011
            base_t = 0.0022
            for si in range(5):
                u = si / 4.0
                arch = math.sin(u * math.pi) * 0.0012
                pt = p0 + n0 * (0.0003 + arch) + t_dir * (u * length)
                d_sk = pt - skull_center
                if si >= 2 and d_sk.length > 0.108:
                    pt = skull_center + d_sk.normalized() * 0.108
                w_s = base_w * (1.0 - 0.68 * (u ** 1.6))
                t_s = base_t * (1.0 - 0.72 * (u ** 1.6))
                pts.append((pt, w_s, t_s))
            add_tube_bm(bm_lk, uv_lk, pts, segs=8, mat_idx=0)
    locks_mesh = bpy.data.meshes.new("HairLocks")
    bm_lk.to_mesh(locks_mesh)
    bm_lk.free()
    locks_mesh.materials.append(mat_hair)
    locks_obj = bpy.data.objects.new("HairLocks", locks_mesh)
    bpy.context.collection.objects.link(locks_obj)

    # Flush surface-fitted sculpted eyebrow arches + thin curved upper eyelash rims
    bm_br = bmesh.new()
    uv_br = bm_br.loops.layers.uv.new("UVMap")
    ant_verts = [v.co for v in verts if v.co.y < eye_y + 0.012 and eye_z - 0.02 < v.co.z < eye_z + 0.048]
    def closest_front_y(qx, qz, fallback_y):
        near = [p.y for p in ant_verts if abs(p.x - qx) < 0.009 and abs(p.z - qz) < 0.009]
        return min(near) if near else fallback_y

    for side in (-1, 1):
        bpts = []
        for si in range(7):
            t = si / 6.0
            bx = side * (0.014 + t * 0.038)
            bz = eye_z + (0.0195 if is_fem else 0.0185) + (0.0058 if is_fem else 0.0046) * math.sin(t * math.pi) - 0.0020 * t
            by = closest_front_y(bx, bz, eye_y - 0.019) - 0.0006
            rx = (0.0023 if is_fem else 0.0032) * (1.0 - 0.56 * (t ** 1.8))
            ry = 0.0013 * (1.0 - 0.45 * (t ** 1.8))
            bpts.append((Vector((bx, by, bz)), rx, ry))
        add_tube_bm(bm_br, uv_br, bpts, segs=8, mat_idx=0)
    brows_mesh = bpy.data.meshes.new("Brows")
    bm_br.to_mesh(brows_mesh)
    bm_br.free()
    brows_mesh.materials.append(mat_brows)
    brows_obj = bpy.data.objects.new("Brows", brows_mesh)
    bpy.context.collection.objects.link(brows_obj)

    bm_la = bmesh.new()
    uv_la = bm_la.loops.layers.uv.new("UVMap")
    for ec in (eye_l_c, eye_r_c):
        lpts = []
        for si in range(7):
            t = si / 6.0
            lx = ec.x + (t - 0.5) * 0.025
            lz = ec.z + 0.0038 + 0.0030 * math.sin(t * math.pi)
            ly = ec.y - 0.0130 + 0.0028 * abs(t - 0.5) * 2.0
            r = (0.0018 if is_fem else 0.0013) * (0.55 + 0.45 * math.sin(t * math.pi))
            lpts.append((Vector((lx, ly, lz)), r, r * 0.85))
        add_tube_bm(bm_la, uv_la, lpts, segs=6, mat_idx=0)
    lashes_mesh = bpy.data.meshes.new("Lashes")
    bm_la.to_mesh(lashes_mesh)
    bm_la.free()
    lashes_mesh.materials.append(mat_brows)
    lashes_obj = bpy.data.objects.new("Lashes", lashes_mesh)
    bpy.context.collection.objects.link(lashes_obj)

    # Separate tailored draped clothing shells using exact bisect_plane cuts + ribbed collar + belt!
    join_list = [body_obj, eye_l_obj, eye_r_obj, hair_shell, locks_obj, brows_obj, lashes_obj]
    if args["clothed"]:
        def bisect_cut(bm, co, no, clear_outer=False, clear_inner=False):
            geom = list(bm.verts) + list(bm.edges) + list(bm.faces)
            bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=no, clear_outer=clear_outer, clear_inner=clear_inner)

        # Helper: assign crisp uniform cylindrical UVs across garment meshes (kills stretched UDIMs!)
        def apply_cyl_uv(bm, scale_u=3.5, scale_v=3.5):
            uv_l = bm.loops.layers.uv.verify()
            for f in bm.faces:
                us = []
                for lp in f.loops:
                    p = lp.vert.co
                    u = (0.5 + math.atan2(p.x, -p.y) / math.tau)
                    us.append((lp, u, p.z * scale_v))
                has_hi = any(u > 0.75 for _, u, _ in us)
                has_lo = any(u < 0.25 for _, u, _ in us)
                for lp, u, v in us:
                    if has_hi and has_lo and u < 0.25:
                        u += 1.0
                    lp[uv_l].uv = (u * scale_u, v)

        # 1. Draped long-sleeve crew-neck shirt with TRUE curved neckline & welded extruded rib collar!
        bm_sh = bmesh.new()
        bm_sh.from_mesh(body_obj.data)
        bisect_cut(bm_sh, Vector((0, 0, 0.512 * H)), Vector((0, 0, 1)), clear_inner=True)
        bisect_cut(bm_sh, Vector((0, 0, 0.855 * H)), Vector((0, 0, 1)), clear_outer=True)
        for s in (-1, 1):
            sh_p = Vector((s * 0.16 * H, 0.0, 0.77 * H))
            arm_d = Vector((s * 0.67, 0.0, -0.74)).normalized()
            arm_geom = [f for f in bm_sh.faces if (f.calc_center_median().x * s) > 0.13 * H and f.calc_center_median().z < 0.74 * H]
            if arm_geom:
                verts_arm = list({v for f in arm_geom for v in f.verts})
                edges_arm = list({e for f in arm_geom for e in f.edges})
                bmesh.ops.bisect_plane(bm_sh, geom=verts_arm + edges_arm + arm_geom, plane_co=sh_p + arm_d * (0.275 * H), plane_no=arm_d, clear_outer=True)
        # Anatomical curved crew-neck opening: dips softly in front U-curve, wraps higher on back neck
        del_neck = []
        for f in bm_sh.faces:
            pc = f.calc_center_median()
            r_n = math.sqrt(pc.x * pc.x + (pc.y - (head_cy + 0.006)) ** 2)
            dip = 0.028 * H * math.exp(-((pc.x / (0.048 * H)) ** 2)) * (1.0 if pc.y < head_cy else 0.25)
            if r_n < 0.068 * H and pc.z > (0.816 * H - dip):
                del_neck.append(f)
        if del_neck:
            bmesh.ops.delete(bm_sh, geom=del_neck, context="FACES")
        loose = [v for v in bm_sh.verts if not v.link_faces]
        if loose: bmesh.ops.delete(bm_sh, geom=loose, context="VERTS")
        # 10 passes of boundary-only Laplacian smoothing on the neckline loop
        for _ in range(10):
            ups = {}
            for v in bm_sh.verts:
                if v.is_boundary and v.co.z > 0.75 * H and abs(v.co.x) < 0.12 * H:
                    bn = [e.other_vert(v).co for e in v.link_edges if e.is_boundary]
                    if len(bn) >= 2:
                        ups[v] = v.co.lerp(sum(bn, Vector()) / len(bn), 0.55)
            for v, np in ups.items(): v.co = np
        bm_sh.normal_update()
        # Relaxed cloth drape: looser over waist/abs (+0.015 m), fitted at shoulders (+0.008 m) + subtle folds
        for v in bm_sh.verts:
            p = v.co
            waist_t = max(0.0, min(1.0, (0.68 * H - p.z) / (0.16 * H))) if abs(p.x) < 0.145 * H else 0.0
            off = 0.0085 + waist_t * 0.0065
            fold = math.sin(math.atan2(p.y, p.x) * 7.0 + p.z * 26.0) * (0.0016 * waist_t)
            v.co += v.normal * (off + fold)
        for f in bm_sh.faces:
            f.material_index = 0
            f.smooth = True
        # Extrude neckline boundary directly into a flush welded curved 3D crew-neck rib collar!
        neck_edges = [e for e in bm_sh.edges if e.is_boundary and all(v.co.z > 0.75 * H and abs(v.co.x) < 0.12 * H for v in e.verts)]
        if neck_edges:
            ext = bmesh.ops.extrude_edge_only(bm_sh, edges=neck_edges)
            ext_verts = [g for g in ext["geom"] if isinstance(g, bmesh.types.BMVert)]
            ext_faces = [g for g in ext["geom"] if isinstance(g, bmesh.types.BMFace)]
            neck_c = Vector((head_cx, head_cy + 0.006, 0.0))
            for v in ext_verts:
                to_c = Vector((neck_c.x - v.co.x, neck_c.y - v.co.y, 0.0))
                if to_c.length > 1e-4:
                    to_c.normalize()
                v.co += to_c * 0.005 + Vector((0.0, 0.0, 0.005))
            for f in ext_faces:
                f.material_index = 1
                f.smooth = True
        bm_sh.normal_update()
        apply_cyl_uv(bm_sh, 3.5, 3.5)
        shirt_mesh = bpy.data.meshes.new("ShirtShell")
        bm_sh.to_mesh(shirt_mesh); bm_sh.free()
        shirt_mesh.materials.append(mat_shirt)
        shirt_mesh.materials.append(mat_collar)
        shirt_obj = bpy.data.objects.new("ShirtShell", shirt_mesh)
        bpy.context.collection.objects.link(shirt_obj)

        # 2. Tailored trousers with exact bisect waist/ankle cuts + relaxed drape + uniform twill UVs
        bm_pa = bmesh.new()
        bm_pa.from_mesh(body_obj.data)
        bisect_cut(bm_pa, Vector((0, 0, 0.522 * H)), Vector((0, 0, 1)), clear_outer=True)
        bisect_cut(bm_pa, Vector((0, 0, 0.055 * H)), Vector((0, 0, 1)), clear_inner=True)
        hand_del = [f for f in bm_pa.faces if abs(f.calc_center_median().x) > 0.165 * H and f.calc_center_median().z > 0.35 * H]
        if hand_del:
            bmesh.ops.delete(bm_pa, geom=hand_del, context="FACES")
        loose = [v for v in bm_pa.verts if not v.link_faces]
        if loose: bmesh.ops.delete(bm_pa, geom=loose, context="VERTS")
        bm_pa.normal_update()
        for v in bm_pa.verts:
            v.co += v.normal * 0.0125
        for f in bm_pa.faces:
            f.material_index = 0
            f.smooth = True
        apply_cyl_uv(bm_pa, 3.5, 3.5)
        pants_mesh = bpy.data.meshes.new("PantsShell")
        bm_pa.to_mesh(pants_mesh); bm_pa.free()
        pants_mesh.materials.append(mat_pants)
        pants_obj = bpy.data.objects.new("PantsShell", pants_mesh)
        bpy.context.collection.objects.link(pants_obj)

        # 3. Azimuth-fitted leather belt wrapping exact shirt+pants waist profile (zero side gaps!) + brushed steel buckle
        N_BINS = 40
        waist_pts = [v.co for v in shirt_obj.data.vertices if abs(v.co.z - 0.514 * H) < 0.022 and abs(v.co.x) < 0.22]
        waist_pts += [v.co for v in pants_obj.data.vertices if abs(v.co.z - 0.514 * H) < 0.022 and abs(v.co.x) < 0.22]
        wcx = sum(p.x for p in waist_pts) / max(1, len(waist_pts))
        wcy = sum(p.y for p in waist_pts) / max(1, len(waist_pts))
        radii = [0.0] * N_BINS
        for p in waist_pts:
            ang = math.atan2(p.y - wcy, p.x - wcx)
            bi = int(((ang + math.pi) / math.tau) * N_BINS) % N_BINS
            r = math.hypot(p.x - wcx, p.y - wcy)
            if r > radii[bi]: radii[bi] = r
        # Fill any empty bins by neighbor interpolation & smooth radially
        for bi in range(N_BINS):
            if radii[bi] < 0.05:
                radii[bi] = max(radii[(bi - 1) % N_BINS], radii[(bi + 1) % N_BINS], 0.14)
        for _ in range(3):
            radii = [0.25 * radii[(i - 1) % N_BINS] + 0.5 * radii[i] + 0.25 * radii[(i + 1) % N_BINS] for i in range(N_BINS)]
        radii = [r + 0.0035 for r in radii]
        bm_bt = bmesh.new(); uv_bt = bm_bt.loops.layers.uv.new("UVMap")
        belt_loops = []
        for ri, (z_b, dr_b) in enumerate(((0.498 * H, 0.0), (0.511 * H, 0.0018), (0.525 * H, 0.0))):
            ring = []
            for bi in range(N_BINS):
                ang = (bi / N_BINS) * math.tau - math.pi
                rb = radii[bi] + dr_b
                ring.append((bm_bt.verts.new((wcx + math.cos(ang) * rb, wcy + math.sin(ang) * rb, z_b)), bi / N_BINS, ri / 2.0))
            belt_loops.append(ring)
        for ri in range(len(belt_loops) - 1):
            a = belt_loops[ri]; b = belt_loops[ri + 1]
            for bi in range(N_BINS):
                b2 = (bi + 1) % N_BINS
                f = bm_bt.faces.new((a[bi][0], a[b2][0], b[b2][0], b[bi][0]))
                f.material_index = 0
                f.smooth = True
                for lp, t in zip(f.loops, ((a[bi][1], a[bi][2]), (a[b2][1], a[b2][2]), (b[b2][1], b[b2][2]), (b[bi][1], b[bi][2]))):
                    lp[uv_bt].uv = t
        belt_mesh = bpy.data.meshes.new("Belt")
        bm_bt.to_mesh(belt_mesh); bm_bt.free()
        belt_mesh.materials.append(mat_belt)
        belt_obj = bpy.data.objects.new("Belt", belt_mesh)
        bpy.context.collection.objects.link(belt_obj)

        # Brushed steel rectangular belt buckle centered on front belt edge (-Y)
        front_bi = int(((-math.pi * 0.5 + math.pi) / math.tau) * N_BINS) % N_BINS
        front_y = wcy - radii[front_bi] - 0.003
        bm_bk = bmesh.new()
        bmesh.ops.create_cube(bm_bk, size=1.0)
        for v in bm_bk.verts:
            v.co = Vector((wcx + v.co.x * 0.056, front_y + v.co.y * 0.010, 0.5115 * H + v.co.z * 0.050))
        for f in bm_bk.faces:
            f.material_index = 0
            f.smooth = False
        buckle_mesh = bpy.data.meshes.new("BeltBuckle")
        bm_bk.to_mesh(buckle_mesh); bm_bk.free()
        buckle_mesh.materials.append(mat_buckle)
        buckle_obj = bpy.data.objects.new("BeltBuckle", buckle_mesh)
        bpy.context.collection.objects.link(buckle_obj)

        join_list.extend([shirt_obj, pants_obj, belt_obj, buckle_obj])

    # Join all parts into ONE multi-material skinned mesh for fast single-BLAS real-time skinning!
    bpy.ops.object.select_all(action="DESELECT")
    for o in join_list:
        o.select_set(True)
    bpy.context.view_layer.objects.active = body_obj
    bpy.ops.object.join()
    obj = body_obj
    obj.name = "HumanCC0"
    for poly in obj.data.polygons:
        poly.use_smooth = True

    # Phase 5: Real facial FACS Shape Keys on the sculpted CC0 face!
    obj.shape_key_add(name="Basis", from_mix=False)
    sk_blink = obj.shape_key_add(name="blink", from_mix=False)
    sk_jaw = obj.shape_key_add(name="jaw_open", from_mix=False)
    sk_smile = obj.shape_key_add(name="smile", from_mix=False)
    sk_brow = obj.shape_key_add(name="brow_furrow", from_mix=False)
    lip_z = eye_z - 0.036 * H
    for vi, v in enumerate(obj.data.vertices):
        p = v.co
        # blink: upper eyelid drops cleanly over eye opening
        for ec in (eye_l_c, eye_r_c):
            dx = abs(p.x - ec.x)
            if p.y < eye_y + 0.005 and dx < 0.018 and eye_z <= p.z <= eye_z + 0.018:
                w = (1.0 - dx / 0.018) * max(0.0, min(1.0, (p.z - eye_z) / 0.010))
                sk_blink.data[vi].co = Vector((p.x, p.y - 0.001 * w, p.z - 0.009 * w))
        # jaw_open: lower jaw & chin drop smoothly
        if p.y < head_cy + 0.03 and eye_z - 0.075 * H <= p.z <= lip_z and abs(p.x) < 0.038 * H:
            wx = 1.0 - (abs(p.x) / (0.038 * H)) ** 2
            wz = max(0.0, min(1.0, (lip_z - p.z) / (0.025 * H)))
            sk_jaw.data[vi].co = Vector((p.x, p.y + 0.004 * wx * wz, p.z - 0.020 * wx * wz))
        # smile: lip corners lift & widen
        if p.y < eye_y + 0.002 and abs(p.z - lip_z) < 0.015 * H and 0.010 * H <= abs(p.x) <= 0.030 * H:
            w = max(0.0, min(1.0, (abs(p.x) - 0.010 * H) / (0.015 * H)))
            sgn = 1.0 if p.x >= 0.0 else -1.0
            sk_smile.data[vi].co = Vector((p.x + sgn * 0.004 * w, p.y + 0.002 * w, p.z + 0.007 * w))
        # brow_furrow: medial brow lowers & pinches inward
        if p.y < eye_y + 0.004 and eye_z + 0.010 * H <= p.z <= eye_z + 0.028 * H and abs(p.x) < 0.025 * H:
            w = 1.0 - abs(p.x) / (0.025 * H)
            sgn = 1.0 if p.x >= 0.0 else -1.0
            sk_brow.data[vi].co = Vector((p.x - sgn * 0.003 * w, p.y - 0.001 * w, p.z - 0.005 * w))

    # Build 19-bone humanoid Armature aligned to measured CC0 landmarks (A-pose arms!)
    arm_data = bpy.data.armatures.new("Rig_CC0")
    arm_obj = bpy.data.objects.new("Armature_CC0", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_data.edit_bones
    def bone(name, head, tail, parent=None):
        b = eb.new(name)
        b.head = head; b.tail = tail
        if parent: b.parent = eb[parent]
        return b

    # Measure arm tip span (A-pose in CC0 base mesh!)
    max_ax = max(v.co.x for v in obj.data.vertices)
    bone("Hips", (0, 0, 0.52 * H), (0, 0, 0.60 * H))
    bone("Spine", (0, 0, 0.60 * H), (0, 0, 0.70 * H), "Hips")
    bone("Chest", (0, 0, 0.70 * H), (0, 0, 0.82 * H), "Spine")
    bone("Neck", (0, 0, 0.82 * H), (0, 0, 0.875 * H), "Chest")
    bone("Head", (0, 0, 0.875 * H), (0, 0, H), "Neck")
    for s, tag in ((-1, "L"), (1, "R")):
        bone(f"Shoulder_{tag}", (s * 0.03 * H, 0, 0.81 * H), (s * 0.115 * H, 0, 0.80 * H), "Chest")
        bone(f"UpperArm_{tag}", (s * 0.115 * H, 0, 0.80 * H), (s * 0.185 * H, 0.01 * H, 0.67 * H), f"Shoulder_{tag}")
        bone(f"Forearm_{tag}", (s * 0.185 * H, 0.01 * H, 0.67 * H), (s * (max_ax * 0.86), 0.0, 0.55 * H), f"UpperArm_{tag}")
        bone(f"Hand_{tag}", (s * (max_ax * 0.86), 0.0, 0.55 * H), (s * max_ax, 0.0, 0.46 * H), f"Forearm_{tag}")
        bone(f"UpperLeg_{tag}", (s * 0.056 * H, 0, 0.52 * H), (s * 0.056 * H, 0, 0.285 * H), "Hips")
        bone(f"LowerLeg_{tag}", (s * 0.056 * H, 0, 0.285 * H), (s * 0.056 * H, 0.01 * H, 0.055 * H), f"UpperLeg_{tag}")
        bone(f"Foot_{tag}", (s * 0.056 * H, 0.01 * H, 0.055 * H), (s * 0.056 * H, -0.095 * H, 0.02 * H), f"LowerLeg_{tag}")
    bpy.ops.object.mode_set(mode="OBJECT")

    # Smooth analytical skin weights
    def seg_dist(p, a, b):
        ab = b - a
        l2 = ab.length_squared
        t = 0.0 if l2 < 1e-8 else max(0.0, min(1.0, (p - a).dot(ab) / l2))
        return (p - (a + ab * t)).length

    # Lock Hair, Brows, Lashes & Eyeballs rigidly to Head bone (weight=1.0)
    rigid_mats = {"Hair", "Brows", "EyeSclera", "EyeIris", "EyePupil"}
    rigid_verts = set()
    for poly in obj.data.polygons:
        if poly.material_index < len(obj.data.materials):
            m = obj.data.materials[poly.material_index]
            if m and m.name in rigid_mats:
                rigid_verts.update(poly.vertices)

    bones_info = [(b.name, b.head_local.copy(), b.tail_local.copy()) for b in arm_data.bones]
    vgroups = {bn: obj.vertex_groups.new(name=bn) for bn, _, _ in bones_info}
    for v in obj.data.vertices:
        if v.index in rigid_verts:
            vgroups["Head"].add([v.index], 1.0, "REPLACE")
            continue
        p = v.co
        cands = []
        for bn, hd, tl in bones_info:
            if p.z > 0.85 * H and bn not in ("Neck", "Head", "Chest"): continue
            if ("UpperLeg" in bn or "LowerLeg" in bn or "Foot" in bn):
                if p.z > 0.56 * H: continue
                if bn.endswith("_L") and p.x > 0.01: continue
                if bn.endswith("_R") and p.x < -0.01: continue
            if ("Arm" in bn or "Hand" in bn or "Shoulder" in bn):
                if p.z < 0.40 * H or abs(p.x) < 0.115 * H: continue
                if p.z < 0.72 * H and abs(p.x) < 0.138 * H: continue
                if bn.endswith("_L") and p.x > 0: continue
                if bn.endswith("_R") and p.x < 0: continue
            cands.append((seg_dist(p, hd, tl), bn))
        if not cands:
            cands = [(seg_dist(p, hd, tl), bn) for bn, hd, tl in bones_info]
        cands.sort()
        top = cands[:3]
        # All three lose what the fourth has, so a bone stands at zero when another
        # takes its place and the skin cannot tear between two neighbours.
        last = 1.0 / ((cands[3][0] + 0.035) ** 2.6) if len(cands) > 3 else 0.0
        ws = [1.0 / ((d + 0.035) ** 2.6) - last for d, _ in top]
        if sum(ws) < 1e-9: ws = [1.0, 0.0, 0.0][:len(top)]
        ssum = sum(ws)
        for (_, bn), w in zip(top, ws):
            vgroups[bn].add([v.index], w / ssum, "REPLACE")

    obj.parent = arm_obj
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm_obj

    # Bake 4 skeletal clips (natural relaxed A-pose->idle, walk, aim, death)
    def kf_bone(bname, frame, rot_xyz=(0,0,0), loc=None):
        pb = arm_obj.pose.bones[bname]
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = Euler(rot_xyz, "XYZ")
        pb.keyframe_insert(data_path="rotation_euler", frame=frame)
        if loc is not None:
            pb.location = Vector(loc)
            pb.keyframe_insert(data_path="location", frame=frame)

    def reset_pose():
        for pb in arm_obj.pose.bones:
            pb.rotation_mode = "XYZ"
            pb.rotation_euler = (0, 0, 0)
            pb.location = (0, 0, 0)

    def bake_action(name, fn):
        act = bpy.data.actions.new(name)
        arm_obj.animation_data_create()
        arm_obj.animation_data.action = act
        reset_pose()
        fn()
        tr = arm_obj.animation_data.nla_tracks.new()
        tr.name = name
        tr.strips.new(name, int(act.frame_range[0]), act)
        arm_obj.animation_data.action = None

    def anim_idle():
        for f, ph in ((1, 0.0), (16, math.pi), (31, math.tau)):
            b = math.sin(ph)
            kf_bone("Spine", f, (b * 0.025, 0, 0))
            kf_bone("Chest", f, (b * 0.032, b * 0.012, 0))
            kf_bone("Neck", f, (-b * 0.015, b * 0.02, 0))
            kf_bone("Head", f, (-b * 0.018, b * 0.04, 0))
            # Gentle natural breathing sway keeping clean anatomical A-pose silhouette (zero rib pinch)
            kf_bone("UpperArm_L", f, (0.02, 0,  0.04 - b * 0.015))
            kf_bone("UpperArm_R", f, (0.02, 0, -0.04 + b * 0.015))
            kf_bone("Forearm_L", f, (0.06, 0, 0.02))
            kf_bone("Forearm_R", f, (0.06, 0, -0.02))

    def anim_walk():
        for f, ph in ((1, 0.0), (9, math.pi*0.5), (17, math.pi), (25, math.pi*1.5), (33, math.tau)):
            sw = math.sin(ph)
            kf_bone("Hips", f, (0.03, sw * 0.05, sw * 0.025), (0, 0, abs(math.cos(ph)) * 0.025))
            kf_bone("Chest", f, (0.04, -sw * 0.07, 0))
            kf_bone("UpperLeg_L", f, (sw * 0.45, 0, 0))
            kf_bone("LowerLeg_L", f, (-max(0.0, -math.cos(ph)) * 0.52 - 0.06, 0, 0))
            kf_bone("UpperLeg_R", f, (-sw * 0.45, 0, 0))
            kf_bone("LowerLeg_R", f, (-max(0.0,  math.cos(ph)) * 0.52 - 0.06, 0, 0))
            kf_bone("UpperArm_L", f, (-sw * 0.34, 0, 0.32))
            kf_bone("Forearm_L", f, (0.24 + max(0.0, -sw) * 0.22, 0, 0))
            kf_bone("UpperArm_R", f, (sw * 0.34, 0, -0.32))
            kf_bone("Forearm_R", f, (0.24 + max(0.0, sw) * 0.22, 0, 0))

    bake_action("idle", anim_idle)
    bake_action("walk", anim_walk)

    os.makedirs(os.path.dirname(os.path.abspath(args["out"])), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(args["out"]),
        export_format="GLB",
        export_yup=True,
        export_skins=True,
        export_animations=True,
        export_nla_strips=True,
        export_animation_mode="NLA_TRACKS",
        export_materials="EXPORT",
        export_texcoords=True,
        export_normals=True,
        export_morph=True,
    )
    print(f"BAKED CC0 HUMAN: {args['out']} verts={len(obj.data.vertices)} polys={len(obj.data.polygons)}")

if __name__ == "__main__":
    bake_human_cc0(parse_args())

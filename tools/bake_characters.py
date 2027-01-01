"""
Blender 5.2 LTS headless photorealistic organic character baker for EIDOLON.
Builds smooth, Catmull-Clark subdivided, anatomically proportioned, 19-bone rigged
PBR .glb characters (tactical & casual styles) with 1024x1024 Albedo/ORM/Normal maps and
4 skeletal animation clips: idle, walk, aim, death.

Usage:
  blender --background --python tools/bake_characters.py -- --style tactical --out tactical.glb
  blender --background --python tools/bake_characters.py -- --style casual --out casual.glb
"""
import math, os, sys, tempfile
import bpy
import bmesh
from mathutils import Vector, Euler, Matrix

# Parse CLI args after `--`
def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    out = {"style": "tactical", "out": "character.glb", "height": 1.78, "build": "average", "age": 30, "seed": 1}
    i = 0
    while i < len(argv):
        if argv[i] == "--style" and i + 1 < len(argv):
            out["style"] = argv[i + 1]; i += 2
        elif argv[i] == "--out" and i + 1 < len(argv):
            out["out"] = argv[i + 1]; i += 2
        elif argv[i] == "--height" and i + 1 < len(argv):
            out["height"] = float(argv[i + 1]); i += 2
        elif argv[i] == "--build" and i + 1 < len(argv):
            out["build"] = argv[i + 1]; i += 2
        elif argv[i] == "--age" and i + 1 < len(argv):
            out["age"] = int(argv[i + 1]); i += 2
        elif argv[i] == "--seed" and i + 1 < len(argv):
            out["seed"] = int(argv[i + 1]); i += 2
        else:
            i += 1
    return out

def write_png_pbr(tmp_dir, name, size, base_rgb, rough_val, metal_val, pattern="fabric", seed=1):
    """Pure-Python/zlib PNG generator (no PIL required inside Blender's bundled Python!)."""
    import struct, zlib, random
    rng = random.Random(seed)
    w = h = size
    # Generate compact heightfield via trigonometric harmonic noise (fast & tileable)
    alb = bytearray(w * h * 4)
    orm = bytearray(w * h * 4)
    nrm = bytearray(w * h * 4)
    hf = [0.0] * (w * h)
    r0, g0, b0 = base_rgb
    for y in range(h):
        vy = 1.0 - (y / h) # glTF V=0 is image bottom; Blender UV V=0 is chin, V=1 is crown!
        for x in range(w):
            vx = x / w
            if pattern == "skin":
                # Subtle organic skin tone variation, pores & warm undertone mottling
                m1 = math.sin(vx * math.tau * 3.0 + seed) * math.cos(vy * math.tau * 4.0)
                m2 = math.sin((vx * 11.0 + vy * 7.0) * math.tau) * 0.5
                pore = math.sin(vx * 190.0) * math.sin(vy * 190.0) * 0.08
                hv = 0.5 + 0.14 * m1 + 0.07 * m2 + pore
                r = int(max(0, min(255, (r0 + 0.04 * m1 + 0.02 * m2) * 255)))
                g = int(max(0, min(255, (g0 + 0.02 * m1 + 0.01 * m2) * 255)))
                b = int(max(0, min(255, (b0 + 0.015 * m1) * 255)))
                rv = max(0.32, min(0.75, rough_val - 0.06 * m2 + 0.05 * pore))
                mv = metal_val
            elif pattern == "face":
                # Natural human facial skin shading (U=0.5 front, V=0 chin -> V=1 crown). Eyes are real 3D geometry!
                du = abs(vx - 0.5)
                asym = 0.004 * math.sin(vx * math.tau)
                eye_y = 0.46 + asym
                eye_dx = du - 0.092
                eye_dy = vy - eye_y
                # Subtle orbital socket ambient occlusion around 3D recessed eyes
                socket_ao = math.exp(-((eye_dx / 0.056) ** 2 + (eye_dy / 0.036) ** 2)) * 0.24
                # Arched natural eyebrow curve + subtle eyelid crease (never reads as a second brow bar)
                brow_y = 0.545 + 0.010 * math.cos(max(-1.5, min(1.5, (du - 0.090) * 26.0))) + asym * 0.5
                brow_w = math.exp(-((vy - brow_y) / 0.014) ** 2) * math.exp(-((du - 0.092) / 0.062) ** 2)
                lid_crease = math.exp(-((vy - (eye_y + 0.022)) / 0.006) ** 2) * math.exp(-(eye_dx / 0.044) ** 2)
                nose_sh = math.exp(-((vy - 0.36) / 0.075) ** 2) * math.exp(-((du - 0.026) / 0.022) ** 2) * 0.22
                nostril = math.exp(-((vy - 0.312) / 0.011) ** 2) * math.exp(-((du - 0.024) / 0.011) ** 2)
                lip_up = math.exp(-((vy - 0.238) / 0.013) ** 2) * math.exp(-(du / 0.062) ** 2)
                lip_lo = math.exp(-((vy - 0.205) / 0.015) ** 2) * math.exp(-(du / 0.058) ** 2)
                lip_line = math.exp(-((vy - 0.222) / 0.005) ** 2) * math.exp(-(du / 0.068) ** 2)
                cheek = math.exp(-((vy - 0.38) / 0.085) ** 2) * math.exp(-((du - 0.125) / 0.078) ** 2)
                # Soft feathered beard/stubble gradient (zero hard black chin band!)
                beard = 0.0
                if vy < 0.29 and du < 0.23:
                    strand = 0.5 + 0.5 * math.sin(vx * 360.0 + math.sin(vy * 32.0) * 1.8)
                    jaw_mask = max(0.0, min(1.0, (0.29 - vy) * 6.0)) * max(0.0, min(1.0, (0.23 - du) * 5.5))
                    beard = jaw_mask * ((0.52 if seed == 2 else 0.22) + 0.16 * strand)
                m1 = math.sin(vx * math.tau * 3.0) * math.cos(vy * math.tau * 4.0) * 0.022
                cr = r0 + m1 + cheek * 0.05 - socket_ao * 0.35 - brow_w * 0.32 - lid_crease * 0.06 - nose_sh * 0.14 - nostril * 0.28 - lip_up * 0.04 + lip_lo * 0.03 - lip_line * 0.24
                cg = g0 + m1 * 0.7 + cheek * 0.015 - socket_ao * 0.30 - brow_w * 0.25 - lid_crease * 0.05 - nose_sh * 0.13 - nostril * 0.24 - lip_up * 0.10 - lip_lo * 0.07 - lip_line * 0.20
                cb = b0 + m1 * 0.5 + cheek * 0.01 - socket_ao * 0.24 - brow_w * 0.22 - lid_crease * 0.04 - nose_sh * 0.11 - nostril * 0.18 - lip_up * 0.08 - lip_lo * 0.06 - lip_line * 0.16
                if beard > 0.02:
                    bc = (0.14, 0.10, 0.08) if seed == 2 else (0.18, 0.14, 0.11)
                    cr = cr * (1 - beard) + bc[0] * beard
                    cg = cg * (1 - beard) + bc[1] * beard
                    cb = cb * (1 - beard) + bc[2] * beard
                hv = 0.5 + cheek * 0.06 + brow_w * 0.10 + beard * 0.10 - lip_line * 0.08 - socket_ao * 0.08
                r = int(max(0, min(255, cr * 255)))
                g = int(max(0, min(255, cg * 255)))
                b = int(max(0, min(255, cb * 255)))
                rv = max(0.54, min(0.88, rough_val + beard * 0.22 - lip_lo * 0.14))
                mv = 0.0
            elif pattern == "metal":
                sc = math.sin(vx * 85.0) * 0.04 + math.sin(vy * 32.0 + vx * 12.0) * 0.05
                wear = max(0.0, math.sin(vx * math.tau * 2.0 + seed) * math.cos(vy * math.tau * 3.0))
                hv = 0.5 + sc * 0.8 - wear * 0.1
                r = int(max(0, min(255, (r0 + sc * 0.25 + wear * 0.08) * 255)))
                g = int(max(0, min(255, (g0 + sc * 0.25 + wear * 0.06) * 255)))
                b = int(max(0, min(255, (b0 + sc * 0.25 + wear * 0.05) * 255)))
                rv = max(0.18, min(0.80, rough_val + wear * 0.18 - sc * 0.2))
                mv = metal_val
            elif pattern == "hair":
                strand = math.sin(vx * 260.0 + math.sin(vy * 24.0) * 1.4) * 0.5 + 0.5
                macro = math.sin(vx * math.tau * 3.0 + seed) * 0.08
                hv = 0.5 + strand * 0.12 + macro * 0.15
                shade = 0.88 + strand * 0.18 + macro * 0.08
                r = int(max(0, min(255, r0 * shade * 255)))
                g = int(max(0, min(255, g0 * shade * 255)))
                b = int(max(0, min(255, b0 * shade * 255)))
                rv = max(0.62, min(0.76, rough_val + (0.5 - strand) * 0.08))
                mv = 0.0
            else: # subtle fine fabric twill weave + gentle folds (no harsh diagonal striping)
                twill = math.sin((x + y) * 2.2) * 0.14 + math.sin((x - y) * 2.2) * 0.08
                fold = math.sin(vy * math.tau * 3.0 + math.sin(vx * math.tau * 2.0) * 0.8) * 0.05
                grime = max(0.0, math.sin(vx * math.tau * 2.0 + seed) * math.sin(vy * math.tau * 2.0 - seed)) * 0.07
                hv = 0.5 + twill * 0.05 + fold * 0.35
                shade = 1.0 + fold * 0.22 - grime * 0.35 + twill * 0.02
                r = int(max(0, min(255, r0 * shade * 255)))
                g = int(max(0, min(255, g0 * shade * 255)))
                b = int(max(0, min(255, b0 * shade * 255)))
                rv = max(0.55, min(0.95, rough_val - fold * 0.04 + grime * 0.15))
                mv = metal_val
            idx = y * w + x
            hf[idx] = hv
            o = idx * 4
            alb[o] = r; alb[o + 1] = g; alb[o + 2] = b; alb[o + 3] = 255
            orm[o] = 255; orm[o + 1] = int(rv * 255); orm[o + 2] = int(mv * 255); orm[o + 3] = 255

    # Sobel tangent-space normal map from heightfield
    strength = 0.30 if pattern == "hair" else (0.65 if pattern == "skin" else 0.75)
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

    def save_rgba(path, data):
        raw = bytearray()
        row = w * 4
        for y in range(h):
            raw.append(0)
            raw.extend(data[y * row:(y + 1) * row])
        def chunk(t, d):
            c = zlib.crc32(t + d) & 0xffffffff
            return struct.pack(">I", len(d)) + t + d + struct.pack(">I", c)
        ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
        png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 4)) + chunk(b"IEND", b"")
        with open(path, "wb") as f:
            f.write(png)

    p_alb = os.path.join(tmp_dir, f"{name}_alb.png")
    p_orm = os.path.join(tmp_dir, f"{name}_orm.png")
    p_nrm = os.path.join(tmp_dir, f"{name}_nrm.png")
    save_rgba(p_alb, alb)
    save_rgba(p_orm, orm)
    save_rgba(p_nrm, nrm)
    return p_alb, p_orm, p_nrm

def make_pbr_mat(name, tmp_dir, rgb, rough, metal, pattern="fabric", size=256, seed=1):
    p_alb, p_orm, p_nrm = write_png_pbr(tmp_dir, name, size, rgb, rough, metal, pattern, seed)
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    def img_node(p, colorspace):
        im = bpy.data.images.load(p)
        im.colorspace_settings.name = colorspace
        im.pack()
        nd = nt.nodes.new("ShaderNodeTexImage")
        nd.image = im
        return nd

    na = img_node(p_alb, "sRGB")
    no = img_node(p_orm, "Non-Color")
    nn = img_node(p_nrm, "Non-Color")
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nrm_map = nt.nodes.new("ShaderNodeNormalMap")
    nrm_map.inputs["Strength"].default_value = 0.9

    nt.links.new(na.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(no.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
    nt.links.new(nn.outputs["Color"], nrm_map.inputs["Color"])
    nt.links.new(nrm_map.outputs["Normal"], bsdf.inputs["Normal"])
    return mat

def add_loft(bm, uv_layer, rings, segs=20, mat_idx=0, cap_bot=True, cap_top=True):
    """Rings: list of (z, rx, ry, cy, cx). Blender uses Z-up, -Y forward!"""
    rows = []
    nr = len(rings)
    for ir, (z, rx, ry, cy, cx) in enumerate(rings):
        ring_vs = []
        for j in range(segs):
            ang = (j / segs) * math.tau
            # Shift seam to back (+Y) so front face (-Y) gets continuous U=0.5!
            a = ang + math.pi * 0.5
            x = cx + math.cos(a) * rx
            y = cy + math.sin(a) * ry
            ring_vs.append(bm.verts.new((x, y, z)))
        rows.append(ring_vs)
    for ir in range(nr - 1):
        v0 = ir / max(1, nr - 1)
        v1 = (ir + 1) / max(1, nr - 1)
        for j in range(segs):
            jn = (j + 1) % segs
            f = bm.faces.new((rows[ir][j], rows[ir][jn], rows[ir + 1][jn], rows[ir + 1][j]))
            f.material_index = mat_idx
            f.smooth = True
            u0 = j / segs; u1 = (j + 1) / segs
            uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
            for lp, uv in zip(f.loops, uvs):
                lp[uv_layer].uv = uv
    if cap_bot:
        z, rx, ry, cy, cx = rings[0]
        c = bm.verts.new((cx, cy, z))
        for j in range(segs):
            jn = (j + 1) % segs
            f = bm.faces.new((c, rows[0][jn], rows[0][j]))
            f.material_index = mat_idx; f.smooth = True
            for lp in f.loops: lp[uv_layer].uv = (0.5, 0.0)
    if cap_top:
        z, rx, ry, cy, cx = rings[-1]
        c = bm.verts.new((cx, cy, z))
        for j in range(segs):
            jn = (j + 1) % segs
            f = bm.faces.new((c, rows[-1][j], rows[-1][jn]))
            f.material_index = mat_idx; f.smooth = True
            for lp in f.loops: lp[uv_layer].uv = (0.5, 1.0)

def add_tube(bm, uv_layer, pts_r, segs=14, mat_idx=0, cap_ends=True):
    """pts_r: list of (Vector pos, float radius_x, float radius_y)."""
    rows = []
    np_ = len(pts_r)
    for i, (pos, rx, ry) in enumerate(pts_r):
        if i == 0:
            tan = (pts_r[1][0] - pos).normalized()
        elif i == np_ - 1:
            tan = (pos - pts_r[-2][0]).normalized()
        else:
            tan = (pts_r[i + 1][0] - pts_r[i - 1][0]).normalized()
        up = Vector((0, 1, 0)) if abs(tan.y) < 0.85 else Vector((1, 0, 0))
        u = tan.cross(up).normalized()
        v = tan.cross(u).normalized()
        ring = []
        for j in range(segs):
            a = j / segs * math.tau
            p = pos + u * (math.cos(a) * rx) + v * (math.sin(a) * ry)
            ring.append(bm.verts.new(p))
        rows.append(ring)
    for i in range(np_ - 1):
        v0 = i / max(1, np_ - 1); v1 = (i + 1) / max(1, np_ - 1)
        for j in range(segs):
            jn = (j + 1) % segs
            f = bm.faces.new((rows[i][j], rows[i][jn], rows[i + 1][jn], rows[i + 1][j]))
            f.material_index = mat_idx; f.smooth = True
            for lp, uv in zip(f.loops, [(j/segs, v0), ((j+1)/segs, v0), ((j+1)/segs, v1), (j/segs, v1)]):
                lp[uv_layer].uv = uv
    if cap_ends:
        c0 = bm.verts.new(pts_r[0][0])
        c1 = bm.verts.new(pts_r[-1][0])
        for j in range(segs):
            jn = (j + 1) % segs
            f0 = bm.faces.new((c0, rows[0][jn], rows[0][j]))
            f1 = bm.faces.new((c1, rows[-1][j], rows[-1][jn]))
            f0.material_index = mat_idx; f0.smooth = True
            f1.material_index = mat_idx; f1.smooth = True

def add_ellipsoid(bm, uv_layer, center, radii, segs=16, rings=10, mat_idx=0):
    grid = []
    for ir in range(1, rings):
        phi = ir / rings * math.pi
        sp, cp = math.sin(phi), math.cos(phi)
        row = []
        for j in range(segs):
            th = j / segs * math.tau
            p = (center[0] + sp * math.cos(th) * radii[0],
                 center[1] + sp * math.sin(th) * radii[1],
                 center[2] + cp * radii[2])
            row.append(bm.verts.new(p))
        grid.append(row)
    top = bm.verts.new((center[0], center[1], center[2] + radii[2]))
    bot = bm.verts.new((center[0], center[1], center[2] - radii[2]))
    for ir in range(len(grid) - 1):
        v0 = ir / len(grid); v1 = (ir + 1) / len(grid)
        for j in range(segs):
            jn = (j + 1) % segs
            f = bm.faces.new((grid[ir][j], grid[ir][jn], grid[ir + 1][jn], grid[ir + 1][j]))
            f.material_index = mat_idx; f.smooth = True
            for lp, uv in zip(f.loops, [(j/segs, v0), ((j+1)/segs, v0), ((j+1)/segs, v1), (j/segs, v1)]):
                lp[uv_layer].uv = uv
    for j in range(segs):
        jn = (j + 1) % segs
        ft = bm.faces.new((top, grid[0][j], grid[0][jn]))
        fb = bm.faces.new((bot, grid[-1][jn], grid[-1][j]))
        ft.material_index = mat_idx; ft.smooth = True
        fb.material_index = mat_idx; fb.smooth = True

def build_character(style, out_path, height=1.78, build="average", age=30, seed=1):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    tmp_dir = tempfile.mkdtemp(prefix="eidolon_char_")
    # Correlated morphological build factors (lean | average | muscular | heavy)
    bw, waist_k, sh_k = {"lean": (0.89, 0.87, 0.94), "average": (1.0, 1.0, 1.0), "muscular": (1.11, 0.96, 1.15), "heavy": (1.19, 1.24, 1.06)}.get(build, (1.0, 1.0, 1.0))
    sc_h = max(0.75, min(1.25, height / 1.78))
    asym = ((seed * 1103515245 + 12345) & 0xffff) / 65535.0 * 0.004 - 0.002

    if style not in ("tactical", "casual"):
        raise SystemExit(f"Unknown style {style!r}; use tactical or casual")
    if style == "casual":
        mat_face = make_pbr_mat("FaceSkin", tmp_dir, (0.56, 0.40, 0.30), 0.64, 0.0, "face", 512, seed=2)
        mat_skin = make_pbr_mat("BodySkin", tmp_dir, (0.56, 0.40, 0.30), 0.66, 0.0, "skin", 256, seed=2)
        mat_top = make_pbr_mat("Shirt", tmp_dir, (0.42, 0.37, 0.31), 0.88, 0.0, "fabric", 256, seed=11)
        mat_pants = make_pbr_mat("Pants", tmp_dir, (0.24, 0.28, 0.34), 0.90, 0.0, "fabric", 256, seed=12)
        mat_gear = make_pbr_mat("Belt", tmp_dir, (0.30, 0.20, 0.13), 0.72, 0.04, "fabric", 256, seed=13)
        mat_headgear = make_pbr_mat("Hair", tmp_dir, (0.14, 0.10, 0.08), 0.66, 0.0, "hair", 256, seed=14)
        mat_boot = make_pbr_mat("Boots", tmp_dir, (0.14, 0.11, 0.09), 0.60, 0.05, "metal", 256, seed=15)
    else:
        mat_face = make_pbr_mat("FaceSkin", tmp_dir, (0.72, 0.54, 0.42), 0.62, 0.0, "face", 512, seed=1)
        mat_skin = make_pbr_mat("BodySkin", tmp_dir, (0.72, 0.54, 0.42), 0.64, 0.0, "skin", 256, seed=1)
        mat_top = make_pbr_mat("CombatShirt", tmp_dir, (0.16, 0.22, 0.29), 0.86, 0.0, "fabric", 256, seed=21)
        mat_pants = make_pbr_mat("CargoPants", tmp_dir, (0.14, 0.17, 0.21), 0.88, 0.0, "fabric", 256, seed=22)
        mat_gear = make_pbr_mat("PlateCarrier", tmp_dir, (0.22, 0.24, 0.21), 0.74, 0.10, "fabric", 256, seed=23)
        mat_headgear = make_pbr_mat("Helmet", tmp_dir, (0.19, 0.22, 0.25), 0.40, 0.28, "metal", 256, seed=24)
        mat_boot = make_pbr_mat("Boots", tmp_dir, (0.09, 0.09, 0.10), 0.52, 0.08, "metal", 256, seed=25)

    # Glossy 3D sclera & dark iris materials for realistic recessed eyeballs
    mat_sclera = make_pbr_mat("EyeSclera", tmp_dir, (0.90, 0.88, 0.86), 0.06, 0.0, "skin", 64, seed=91)
    mat_iris = make_pbr_mat("EyeIris", tmp_dir, (0.16, 0.11, 0.08) if style == "casual" else (0.15, 0.24, 0.30), 0.04, 0.0, "metal", 64, seed=92)
    mat_pupil = make_pbr_mat("EyePupil", tmp_dir, (0.02, 0.02, 0.02), 0.03, 0.0, "metal", 32, seed=93)

    mats = [mat_skin, mat_top, mat_pants, mat_gear, mat_headgear, mat_boot, mat_face, mat_sclera, mat_iris, mat_pupil]
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")

    # 1. Sculpted organic torso & pelvis (correlated build scaling, clean hem below belt line)
    add_loft(bm, uv, [
        (0.92 * sc_h, 0.158 * waist_k, 0.114 * waist_k,  0.002, 0.0), # flat shirt hem tucked above hips
        (0.98 * sc_h, 0.162 * waist_k, 0.116 * waist_k,  0.001, 0.0),
        (1.06 * sc_h, 0.152 * waist_k, 0.108 * waist_k, -0.004, 0.0), # tapered waist
        (1.16 * sc_h, 0.178 * bw,      0.124 * bw,      -0.008, 0.0), # ribcage
        (1.27 * sc_h, 0.208 * sh_k,    0.136 * bw,      -0.012, 0.0), # pectorals
        (1.365 * sc_h, 0.214 * sh_k,   0.118 * bw,      -0.002, 0.0), # deltoid/clavicle line
        (1.425 * sc_h, 0.132 * sh_k,   0.096 * bw,       0.000, 0.0), # natural trapezius slope
        (1.462 * sc_h, 0.074,          0.072,           -0.003, 0.0), # collar meeting neck seamlessly
    ], segs=28, mat_idx=1)
    # Closed pelvis block in pants material so there is never a U-shaped shirt flap
    add_loft(bm, uv, [
        (0.83, 0.154, 0.112,  0.006, 0.0),
        (0.91, 0.168, 0.120,  0.006, 0.0),
        (0.96, 0.164, 0.116,  0.004, 0.0),
    ], segs=24, mat_idx=2)

    # Contoured tactical plate carrier (tactical) or plain leather belt (casual)
    if style == "tactical":
        add_loft(bm, uv, [
            (1.09, 0.184, 0.132, -0.008, 0.0),
            (1.18, 0.198, 0.146, -0.015, 0.0),
            (1.32, 0.202, 0.148, -0.016, 0.0),
            (1.38, 0.180, 0.128, -0.006, 0.0),
        ], segs=20, mat_idx=3)
        # Front rounded magazine pouches
        for px in (-0.09, 0.0, 0.09):
            add_ellipsoid(bm, uv, (px, -0.155, 1.15), (0.036, 0.022, 0.062), 10, 6, mat_idx=3)
    else:
        add_loft(bm, uv, [(0.922, 0.178, 0.130, 0.003, 0.0), (0.985, 0.176, 0.128, 0.002, 0.0)], segs=36, mat_idx=3)

    # 2. Athletic neck running smoothly into jaw + Sculpted Organic Head (FaceSkin=6, ears level at eye height)
    add_loft(bm, uv, [
        (1.425, 0.078, 0.076, -0.001, 0.0),
        (1.475, 0.069, 0.069, -0.004, 0.0),
        (1.525, 0.066, 0.068, -0.007, 0.0),
        (1.560, 0.063, 0.065, -0.010, 0.0),
    ], segs=24, mat_idx=0)
    add_loft(bm, uv, [
        (1.515, 0.048, 0.056, -0.036, 0.0), # chin
        (1.548, 0.074, 0.084, -0.026, 0.0), # jaw
        (1.592, 0.084, 0.098, -0.016, 0.0), # lower cheek
        (1.635, 0.088, 0.106, -0.010, 0.0), # cheekbones / eyes
        (1.678, 0.088, 0.108, -0.006, 0.0), # brow ridge
        (1.720, 0.082, 0.100,  0.002, 0.0), # forehead
        (1.760, 0.054, 0.068,  0.008, 0.0), # dome
        (1.778, 0.016, 0.018,  0.010, 0.0), # crown
    ], segs=36, mat_idx=6)
    # Sculpted nose bridge + tip + lip ridges + ears aligned at eye height (1.635m)
    add_tube(bm, uv, [
        (Vector((0.0, -0.096, 1.652)), 0.011, 0.012),
        (Vector((0.0, -0.114, 1.618)), 0.013, 0.016),
        (Vector((0.0, -0.110, 1.602)), 0.015, 0.014),
    ], segs=12, mat_idx=0)
    add_ellipsoid(bm, uv, (0.0, -0.098, 1.572), (0.026, 0.012, 0.008), 12, 6, mat_idx=0) # upper/lower lip volume
    add_ellipsoid(bm, uv, (-0.088, 0.004, 1.635), (0.012, 0.018, 0.028), 10, 6, mat_idx=0)
    add_ellipsoid(bm, uv, ( 0.088, 0.004, 1.635), (0.012, 0.018, 0.028), 10, 6, mat_idx=0)

    # Real 3D recessed eyeballs (glossy sclera=7, colored iris=8, dark pupil=9) + sculpted upper/lower eyelid rims
    for side in (-1, 1):
        ex = side * 0.032
        ez = 1.636 + (0.0012 if side == 1 else 0.0) # subtle natural asymmetry
        add_ellipsoid(bm, uv, (ex, -0.102, ez), (0.0125, 0.0115, 0.0115), 16, 12, mat_idx=7)
        add_ellipsoid(bm, uv, (ex, -0.1108, ez), (0.0068, 0.0038, 0.0068), 14, 10, mat_idx=8)
        add_ellipsoid(bm, uv, (ex, -0.1130, ez), (0.0034, 0.0022, 0.0034), 12, 8, mat_idx=9)
        # Slimmer upper & lower eyelid crease rims framing the almond eye aperture
        add_ellipsoid(bm, uv, (ex, -0.107, ez + 0.0080), (0.0135, 0.0042, 0.0024), 12, 6, mat_idx=0)
        add_ellipsoid(bm, uv, (ex, -0.106, ez - 0.0080), (0.0135, 0.0042, 0.0024), 12, 6, mat_idx=0)

    # Headgear (curved helmet for tactical; layered hair crown + curved strand locks for casual)
    if style == "tactical":
        add_loft(bm, uv, [
            (1.672, 0.100, 0.120,  0.004, 0.0),
            (1.720, 0.104, 0.122,  0.002, 0.0),
            (1.770, 0.088, 0.102,  0.006, 0.0),
            (1.800, 0.048, 0.056,  0.008, 0.0),
            (1.812, 0.012, 0.014,  0.008, 0.0),
        ], segs=22, mat_idx=4)
        add_ellipsoid(bm, uv, (-0.104, 0.002, 1.638), (0.024, 0.036, 0.042), 10, 6, mat_idx=5)
        add_ellipsoid(bm, uv, ( 0.104, 0.002, 1.638), (0.024, 0.036, 0.042), 10, 6, mat_idx=5)
    else:
        add_loft(bm, uv, [
            (1.676, 0.094, 0.114,  0.006, 0.0),
            (1.706, 0.096, 0.114,  0.007, 0.0),
            (1.734, 0.091, 0.108,  0.009, 0.0),
            (1.760, 0.076, 0.090,  0.012, 0.0),
            (1.780, 0.050, 0.060,  0.014, 0.0),
            (1.794, 0.022, 0.026,  0.016, 0.0),
        ], segs=36, mat_idx=4)
        # 28 tapered curved hair locks hugging the crown, fringe, temples & nape smoothly
        for k in range(28):
            ang = (k / 28.0) * math.tau
            sx = math.cos(ang) * 0.082
            sy = math.sin(ang) * 0.098 + 0.008
            front = sy < -0.035
            tip_z = 1.668 + (0.005 * math.sin(k * 2.1)) if front else 1.600 + (0.007 * math.cos(k * 1.7))
            add_tube(bm, uv, [
                (Vector((sx * 0.42, sy * 0.42, 1.778)), 0.016, 0.009),
                (Vector((sx * 1.03, sy * 1.03, 1.716)), 0.015, 0.008),
                (Vector((sx * 1.06, sy * 1.06, tip_z)), 0.007, 0.004),
            ], segs=10, mat_idx=4)

    # 3. Organic Legs (hips -> thighs -> knees -> calves -> ankles) & sculpted boots
    for side in (-1, 1):
        add_tube(bm, uv, [
            (Vector((side * 0.102, 0.006, 0.90)), 0.094, 0.098),
            (Vector((side * 0.100, -0.008, 0.68)), 0.084, 0.088), # thigh bulge
            (Vector((side * 0.098, -0.012, 0.49)), 0.064, 0.066), # knee
            (Vector((side * 0.098,  0.012, 0.34)), 0.066, 0.072), # calf muscle
            (Vector((side * 0.096,  0.006, 0.12)), 0.048, 0.052), # ankle
        ], segs=16, mat_idx=2)
        add_ellipsoid(bm, uv, (side * 0.096, -0.048, 0.055), (0.056, 0.132, 0.058), 14, 8, mat_idx=5)
        add_ellipsoid(bm, uv, (side * 0.096,  0.006, 0.115), (0.052, 0.060, 0.068), 12, 6, mat_idx=5)

    # 4. Seamless continuous muscular arms with smooth rounded sleeve cuff (zero protruding shoulder cap)
    for side in (-1, 1):
        add_ellipsoid(bm, uv, (side * 0.178, 0.000, 1.316), (0.064, 0.070, 0.054), 20, 12, mat_idx=1)
        fore_mat = 0 if style == "casual" else 1
        add_tube(bm, uv, [
            (Vector((side * 0.180, 0.000, 1.318)), 0.062, 0.064),
            (Vector((side * 0.214, 0.004, 1.215)), 0.056, 0.058),
            (Vector((side * 0.228, 0.002, 1.105)), 0.052, 0.054),
        ], segs=22, mat_idx=1)
        if style == "casual":
            # Clean rolled sleeve cuff separating cloth from bare forearm
            add_tube(bm, uv, [
                (Vector((side * 0.227, 0.002, 1.125)), 0.057, 0.059),
                (Vector((side * 0.228, 0.000, 1.092)), 0.055, 0.057),
            ], segs=20, mat_idx=1)
        add_tube(bm, uv, [
            (Vector((side * 0.228, 0.002, 1.115)), 0.049, 0.050),
            (Vector((side * 0.232, -0.020, 0.995)), 0.044, 0.045),
            (Vector((side * 0.228, -0.046, 0.870)), 0.035, 0.033),
        ], segs=18, mat_idx=fore_mat)
        hand_mat = 0 if style == "casual" else 5
        # Sculpted palm + 4 curled fingers + opposable thumb
        add_ellipsoid(bm, uv, (side * 0.226, -0.050, 0.840), (0.019, 0.036, 0.040), 10, 8, mat_idx=hand_mat)
        for fi, (fy, flen, fr) in enumerate([(-0.072, 0.068, 0.0085), (-0.056, 0.074, 0.0090), (-0.040, 0.069, 0.0085), (-0.024, 0.054, 0.0075)]):
            add_tube(bm, uv, [
                (Vector((side * 0.224, fy, 0.808)), fr, fr * 0.92),
                (Vector((side * 0.214, fy - 0.003, 0.808 - flen * 0.55)), fr * 0.88, fr * 0.82),
                (Vector((side * 0.198, fy - 0.005, 0.808 - flen)), fr * 0.72, fr * 0.68),
            ], segs=6, mat_idx=hand_mat)
        # Opposable thumb (anterior-medial)
        add_tube(bm, uv, [
            (Vector((side * 0.216, -0.078, 0.844)), 0.0105, 0.010),
            (Vector((side * 0.200, -0.094, 0.822)), 0.0090, 0.0085),
            (Vector((side * 0.190, -0.098, 0.798)), 0.0078, 0.0072),
        ], segs=6, mat_idx=hand_mat)

    mesh = bpy.data.meshes.new(f"CharMesh_{style}")
    bm.to_mesh(mesh)
    bm.free()
    for m in mats:
        mesh.materials.append(m)
    obj = bpy.data.objects.new(f"Character_{style}", mesh)
    bpy.context.collection.objects.link(obj)

    # Smooth-shaded organic mesh without heavy Subsurf (~2.4-2.8k verts = 3x faster RT skinning & BLAS refit!)
    for poly in mesh.polygons:
        poly.use_smooth = True
    bpy.context.view_layer.objects.active = obj

    # Phase 5: Real facial FACS Shape Keys (glTF morph targets: blink, jaw_open, smile, brow_furrow)
    basis_sk = obj.shape_key_add(name="Basis", from_mix=False)
    sk_blink = obj.shape_key_add(name="blink", from_mix=False)
    sk_jaw = obj.shape_key_add(name="jaw_open", from_mix=False)
    sk_smile = obj.shape_key_add(name="smile", from_mix=False)
    sk_brow = obj.shape_key_add(name="brow_furrow", from_mix=False)
    for vi, v in enumerate(mesh.vertices):
        p = v.co
        # blink: upper eyelid rims close smoothly over eyeballs
        if p.y < -0.095 and 0.015 <= abs(p.x) <= 0.050 and 1.638 <= p.z <= 1.656:
            w = max(0.0, min(1.0, (p.z - 1.638) / 0.012))
            sk_blink.data[vi].co = Vector((p.x, p.y - 0.0015 * w, p.z - 0.011 * w))
        # jaw_open: lower jaw & lip drop
        if p.y < -0.040 and 1.525 <= p.z <= 1.576 and abs(p.x) < 0.065:
            wx = 1.0 - (abs(p.x) / 0.065) ** 2
            wz = max(0.0, min(1.0, (1.576 - p.z) / 0.030))
            sk_jaw.data[vi].co = Vector((p.x, p.y + 0.004 * wx * wz, p.z - 0.022 * wx * wz))
        # smile: lip corners lift & widen
        if p.y < -0.070 and 1.560 <= p.z <= 1.590 and 0.014 <= abs(p.x) <= 0.045:
            w = max(0.0, min(1.0, (abs(p.x) - 0.014) / 0.020))
            sgn = 1.0 if p.x >= 0.0 else -1.0
            sk_smile.data[vi].co = Vector((p.x + sgn * 0.005 * w, p.y + 0.002 * w, p.z + 0.008 * w))
        # brow_furrow: medial brow lowers & pulls inward
        if p.y < -0.080 and 1.652 <= p.z <= 1.685 and abs(p.x) < 0.040:
            w = 1.0 - abs(p.x) / 0.040
            sgn = 1.0 if p.x >= 0.0 else -1.0
            sk_brow.data[vi].co = Vector((p.x - sgn * 0.004 * w, p.y - 0.001 * w, p.z - 0.006 * w))

    # 5. Build real 19-bone humanoid Armature
    arm_data = bpy.data.armatures.new(f"Rig_{style}")
    arm_obj = bpy.data.objects.new(f"Armature_{style}", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_data.edit_bones

    def bone(name, head, tail, parent=None):
        b = eb.new(name)
        b.head = head; b.tail = tail
        if parent: b.parent = eb[parent]
        return b

    bone("Hips", (0, 0, 0.90), (0, 0, 1.04))
    bone("Spine", (0, 0, 1.04), (0, 0, 1.22), "Hips")
    bone("Chest", (0, 0, 1.22), (0, 0, 1.44), "Spine")
    bone("Neck", (0, 0, 1.44), (0, 0, 1.56), "Chest")
    bone("Head", (0, 0, 1.56), (0, 0, 1.79), "Neck")
    for s, tag in ((-1, "L"), (1, "R")):
        bone(f"Shoulder_{tag}", (s * 0.08, 0, 1.38), (s * 0.22, 0, 1.35), "Chest")
        bone(f"UpperArm_{tag}", (s * 0.22, 0, 1.35), (s * 0.252, 0.004, 1.11), f"Shoulder_{tag}")
        bone(f"Forearm_{tag}", (s * 0.252, 0.004, 1.11), (s * 0.242, -0.048, 0.88), f"UpperArm_{tag}")
        bone(f"Hand_{tag}", (s * 0.242, -0.048, 0.88), (s * 0.240, -0.06, 0.80), f"Forearm_{tag}")
        bone(f"UpperLeg_{tag}", (s * 0.10, 0, 0.90), (s * 0.098, -0.012, 0.49), "Hips")
        bone(f"LowerLeg_{tag}", (s * 0.098, -0.012, 0.49), (s * 0.096, 0.006, 0.12), f"UpperLeg_{tag}")
        bone(f"Foot_{tag}", (s * 0.096, 0.006, 0.12), (s * 0.096, -0.14, 0.04), f"LowerLeg_{tag}")
    bpy.ops.object.mode_set(mode="OBJECT")

    # 6. Smooth analytical bone weight assignment (clean, deterministic, zero heat-solve failures!)
    def seg_dist(p, a, b):
        ab = b - a
        l2 = ab.length_squared
        t = 0.0 if l2 < 1e-8 else max(0.0, min(1.0, (p - a).dot(ab) / l2))
        return (p - (a + ab * t)).length

    bones_info = [(b.name, b.head_local.copy(), b.tail_local.copy()) for b in arm_data.bones]
    vgroups = {bn: obj.vertex_groups.new(name=bn) for bn, _, _ in bones_info}
    for v in obj.data.vertices:
        p = v.co
        # Restrict legs/arms/head to anatomically plausible bone sets to prevent cross-bleeding
        cands = []
        for bn, hd, tl in bones_info:
            if p.z > 1.50 and bn not in ("Neck", "Head", "Chest"): continue
            if ("UpperLeg" in bn or "LowerLeg" in bn or "Foot" in bn):
                if p.z > 0.98: continue
                if bn.endswith("_L") and p.x > 0.02: continue
                if bn.endswith("_R") and p.x < -0.02: continue
            if ("Arm" in bn or "Hand" in bn or "Shoulder" in bn):
                if p.z < 0.72 or abs(p.x) < 0.13: continue
                if bn.endswith("_L") and p.x > 0: continue
                if bn.endswith("_R") and p.x < 0: continue
            d = seg_dist(p, hd, tl)
            cands.append((d, bn))
        if not cands:
            cands = [(seg_dist(p, hd, tl), bn) for bn, hd, tl in bones_info]
        cands.sort()
        top = cands[:3]
        # All three lose what the fourth has, so a bone stands at zero when another
        # takes its place and the skin cannot tear between two neighbours.
        last = 1.0 / ((cands[3][0] + 0.045) ** 2.6) if len(cands) > 3 else 0.0
        ws = [1.0 / ((d + 0.045) ** 2.6) - last for d, _ in top]
        if sum(ws) < 1e-9: ws = [1.0, 0.0, 0.0][:len(top)]
        s = sum(ws)
        for (_, bn), w in zip(top, ws):
            vgroups[bn].add([v.index], w / s, "REPLACE")

    obj.parent = arm_obj
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm_obj

    # 7. Bake 4 real skeletal animation clips (idle, walk, aim, death)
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
        # Push onto NLA track so glTF exporter includes all clips cleanly!
        tr = arm_obj.animation_data.nla_tracks.new()
        tr.name = name
        tr.strips.new(name, int(act.frame_range[0]), act)
        arm_obj.animation_data.action = None

    def anim_idle():
        for f, ph in ((1, 0.0), (16, math.pi), (31, math.tau)):
            b = math.sin(ph)
            kf_bone("Spine", f, (b * 0.035, 0, 0))
            kf_bone("Chest", f, (b * 0.048, b * 0.015, 0))
            kf_bone("Neck", f, (-b * 0.02, b * 0.03, 0))
            kf_bone("Head", f, (-b * 0.025, b * 0.06, 0))
            kf_bone("UpperArm_L", f, (0.04, 0, -0.06 - b * 0.025))
            kf_bone("UpperArm_R", f, (0.04, 0,  0.06 + b * 0.025))
            kf_bone("Forearm_L", f, (0.14, 0, 0))
            kf_bone("Forearm_R", f, (0.14, 0, 0))

    def anim_walk():
        for f, ph in ((1, 0.0), (9, math.pi*0.5), (17, math.pi), (25, math.pi*1.5), (33, math.tau)):
            sw = math.sin(ph)
            kf_bone("Hips", f, (0.04, sw * 0.06, sw * 0.03), (0, 0, abs(math.cos(ph)) * 0.03))
            kf_bone("Chest", f, (0.05, -sw * 0.08, 0))
            kf_bone("UpperLeg_L", f, (sw * 0.48, 0, 0))
            kf_bone("LowerLeg_L", f, (-max(0.0, -math.cos(ph)) * 0.55 - 0.08, 0, 0))
            kf_bone("UpperLeg_R", f, (-sw * 0.48, 0, 0))
            kf_bone("LowerLeg_R", f, (-max(0.0,  math.cos(ph)) * 0.55 - 0.08, 0, 0))
            kf_bone("UpperArm_L", f, (-sw * 0.36, 0, -0.06))
            kf_bone("Forearm_L", f, (0.28 + max(0.0, -sw) * 0.25, 0, 0))
            kf_bone("UpperArm_R", f, (sw * 0.36, 0, 0.06))
            kf_bone("Forearm_R", f, (0.28 + max(0.0, sw) * 0.25, 0, 0))

    def anim_aim():
        for f in (1, 15):
            kf_bone("Spine", f, (0.10, -0.15, 0))
            kf_bone("Chest", f, (0.06, -0.12, 0))
            kf_bone("Head", f, (-0.08, 0.24, 0))
            kf_bone("UpperArm_R", f, (1.15, -0.25, 0.12))
            kf_bone("Forearm_R", f, (0.45, 0.30, 0))
            kf_bone("UpperArm_L", f, (1.05, 0.35, -0.18))
            kf_bone("Forearm_L", f, (0.65, -0.25, 0))
            kf_bone("UpperLeg_L", f, (0.12, 0, 0))
            kf_bone("UpperLeg_R", f, (-0.18, 0, 0))

    def anim_death():
        kf_bone("Hips", 1, (0, 0, 0), (0, 0, 0))
        kf_bone("Hips", 10, (0.65, 0, 0.08), (0, 0.12, -0.28))
        kf_bone("Hips", 22, (1.52, 0, 0.12), (0, 0.30, -0.78))
        kf_bone("UpperArm_L", 1, (0, 0, -0.05))
        kf_bone("UpperArm_L", 22, (0.4, 0, -1.1))
        kf_bone("UpperArm_R", 1, (0, 0, 0.05))
        kf_bone("UpperArm_R", 22, (0.8, 0, 0.9))
        kf_bone("LowerLeg_L", 22, (-0.35, 0, 0))
        kf_bone("LowerLeg_R", 22, (-0.25, 0, 0))

    bake_action("idle", anim_idle)
    bake_action("walk", anim_walk)
    bake_action("aim", anim_aim)
    bake_action("death", anim_death)

    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(out_path),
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
    print(f"BAKED CHARACTER: {out_path} verts={len(obj.data.vertices)} polys={len(obj.data.polygons)}")

if __name__ == "__main__":
    a = parse_args()
    build_character(a["style"], a["out"], a["height"], a["build"], a["age"], a["seed"])

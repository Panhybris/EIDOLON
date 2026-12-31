// Procedural 3D mesh primitives, a lofted human figure and a Gerstner multi-wave ocean grid for live Vulkan scenes.
// Every mesh outputs crisp normals, proper winding, bevels, and physical proportions (metres, Y up).
using System.Numerics;
using V = System.Numerics.Vector3;

namespace EidolonFilm;

public sealed class LiveOcean {
    public readonly Mesh mesh = new();
    public GMesh gpu;
    public int nx, nz;
    public float levelY, waveH, windSpeed, windAngle, foam, chop;
    readonly Vector2[] baseXZ;
    readonly (Vector2 dir, float wl, float amp, float spd, float q)[] waves;
    Buf staging;

    public LiveOcean(int resX = 128, int resZ = 128, float size = 620f) {
        nx = resX; nz = resZ;
        baseXZ = new Vector2[nx * nz];
        for (int z = 0; z < nz; z++) {
            float tz = (float)z / (nz - 1);
            // Non-uniform spacing: dense near the camera, wide toward the horizon.
            float pz = (tz * 2f - 1f);
            pz = MathF.Sign(pz) * (MathF.Abs(pz) * 0.30f + pz * pz * 0.70f) * (size * 0.5f);
            for (int x = 0; x < nx; x++) {
                float tx = (float)x / (nx - 1);
                float px = (tx * 2f - 1f);
                px = MathF.Sign(px) * (MathF.Abs(px) * 0.30f + px * px * 0.70f) * (size * 0.5f);
                int idx = z * nx + x;
                baseXZ[idx] = new Vector2(px, pz);
                mesh.Add(new V(px, 0f, pz), V.UnitY);
            }
        }
        uint attr = Mesh.Attr(Mat.Water, 1f, 0);
        for (int z = 0; z < nz - 1; z++) {
            for (int x = 0; x < nx - 1; x++) {
                int a = z * nx + x, b = a + 1, c = a + nx, d = c + 1;
                mesh.Quad(a, c, d, b, attr);
            }
        }
        waves = [
            (Vector2.Normalize(new(0.84f, 0.54f)),  34f, 0.42f, 1.32f, 0.45f),
            (Vector2.Normalize(new(-0.32f, 0.94f)), 21f, 0.25f, 1.66f, 0.42f),
            (Vector2.Normalize(new(0.55f, -0.83f)), 13f, 0.14f, 2.08f, 0.38f),
            (Vector2.Normalize(new(-0.78f, -0.62f)), 8.2f, 0.085f, 2.65f, 0.34f),
            (Vector2.Normalize(new(0.22f, -0.97f)),  5.1f, 0.048f, 3.25f, 0.28f),
            (Vector2.Normalize(new(-0.91f, 0.41f)),  3.4f, 0.028f, 3.95f, 0.22f),
        ];
    }

    public void Update(Renderer r, float time, V centerXZ) => UpdateWithGpu(r.g, time, centerXZ);
    public void UpdateWithGpu(Gpu gpuDev, float time, V centerXZ) {
        float scale = MathF.Max(0.15f, waveH);
        float c0 = MathF.Cos(windAngle), s0 = MathF.Sin(windAngle);
        int nv = mesh.nv;
        var ws = waves;
        float wy = levelY;
        float chopK = Math.Clamp(chop, 0.1f, 0.95f);

        Parallel.For(0, (nv + 1023) / 1024, blk => {
            int end = Math.Min((blk + 1) * 1024, nv);
            for (int i = blk * 1024; i < end; i++) {
                var bp = baseXZ[i];
                float wx = bp.X + centerXZ.X;
                float wz = bp.Y + centerXZ.Z;
                float y = wy;
                float dx = 0f, dz = 0f;
                float nxv = 0f, nyv = 1f, nzv = 0f;
                for (int w = 0; w < ws.Length; w++) {
                    var (d0, wl, amp0, spd, q0) = ws[w];
                    float drx = d0.X * c0 - d0.Y * s0;
                    float drz = d0.X * s0 + d0.Y * c0;
                    float k = 6.2831853f / wl;
                    float amp = amp0 * scale;
                    float ph = k * (drx * wx + drz * wz) - spd * time;
                    float sn = MathF.Sin(ph), cs = MathF.Cos(ph);
                    float steep = q0 * chopK / (k * amp * ws.Length + 0.001f);
                    dx += steep * amp * drx * cs;
                    dz += steep * amp * drz * cs;
                    y += amp * sn;
                    nxv -= drx * k * amp * cs;
                    nzv -= drz * k * amp * cs;
                    nyv -= steep * k * amp * sn;
                }
                mesh.v[i].p = new V(wx + dx, y, wz + dz);
                mesh.v[i].n = Mesh.Pack(V.Normalize(new V(nxv, MathF.Max(0.25f, nyv), nzv)));
            }
        });

        if (gpu == null) {
            gpu = new GMesh {
                v = gpuDev.Make(16UL * (ulong)nv),
                ix = gpuDev.Upload<uint>(mesh.ix.AsSpan(0, mesh.nt * 3)),
                nt = mesh.nt
            };
            gpu.at = gpu.ix;
        }
        staging ??= gpuDev.Make(16UL * (ulong)nv, true);
        mesh.v.AsSpan(0, nv).CopyTo(staging.Span<Vtx>());
        gpuDev.Begin();
        gpuDev.Copy(staging, gpu.v, 16UL * (ulong)nv);
        gpuDev.Barrier();
        gpu.blas = gpuDev.Blas(gpu.v, nv, gpu.ix, gpu.nt, true, gpu.blas);
        gpuDev.End();
    }
}

public static class LiveMeshes {
    static readonly uint DefAttr = Mesh.Attr(Mat.Plain, 1f, 0);

    public static Mesh CreatePreset(string kind, float a, float b, float c) => kind switch {
        "box" => Box(a, b, c),
        "bevel_box" => BevelBox(a, b, c, MathF.Min(a, MathF.Min(b, c)) * 0.06f),
        "cyl" => Cylinder(a, b, Math.Max(16, (int)c)),
        "sphere" => Sphere(a, Math.Max(14, (int)b), Math.Max(10, (int)c)),
        "human" => ArticulatedCharacter(a, b),
        _ => Box(MathF.Max(0.1f, a), MathF.Max(0.1f, b), MathF.Max(0.1f, c))
    };

    static void AddBox(Mesh m, V center, V size, float rotY = 0f, uint attr = 0) {
        if (attr == 0) attr = DefAttr;
        var h = size * 0.5f;
        float co = MathF.Cos(rotY), si = MathF.Sin(rotY);
        V Xf(float x, float y, float z) => center + new V(x * co + z * si, y, -x * si + z * co);
        V Nrm(float x, float y, float z) => new V(x * co + z * si, y, -x * si + z * co);
        void Face(V p0, V p1, V p2, V p3, V n) {
            int i0 = m.Add(p0, n), i1 = m.Add(p1, n), i2 = m.Add(p2, n), i3 = m.Add(p3, n);
            m.Quad(i0, i1, i2, i3, attr);
        }
        Face(Xf(-h.X,-h.Y, h.Z), Xf( h.X,-h.Y, h.Z), Xf( h.X, h.Y, h.Z), Xf(-h.X, h.Y, h.Z), Nrm(0,0,1));
        Face(Xf( h.X,-h.Y,-h.Z), Xf(-h.X,-h.Y,-h.Z), Xf(-h.X, h.Y,-h.Z), Xf( h.X, h.Y,-h.Z), Nrm(0,0,-1));
        Face(Xf( h.X,-h.Y, h.Z), Xf( h.X,-h.Y,-h.Z), Xf( h.X, h.Y,-h.Z), Xf( h.X, h.Y, h.Z), Nrm(1,0,0));
        Face(Xf(-h.X,-h.Y,-h.Z), Xf(-h.X,-h.Y, h.Z), Xf(-h.X, h.Y, h.Z), Xf(-h.X,-h.Y,-h.Z), Nrm(-1,0,0));
        // fix left face
        m.nt -= 2; m.nv -= 4;
        Face(Xf(-h.X,-h.Y,-h.Z), Xf(-h.X,-h.Y, h.Z), Xf(-h.X, h.Y, h.Z), Xf(-h.X, h.Y,-h.Z), Nrm(-1,0,0));
        Face(Xf(-h.X, h.Y, h.Z), Xf( h.X, h.Y, h.Z), Xf( h.X, h.Y,-h.Z), Xf(-h.X, h.Y,-h.Z), Nrm(0,1,0));
        Face(Xf(-h.X,-h.Y,-h.Z), Xf( h.X,-h.Y,-h.Z), Xf( h.X,-h.Y, h.Z), Xf(-h.X,-h.Y, h.Z), Nrm(0,-1,0));
    }

    static void AddCyl(Mesh m, V center, float rTop, float rBot, float h, int segs, bool caps = true, uint attr = 0) {
        if (attr == 0) attr = DefAttr;
        float hy = h * 0.5f;
        int start = m.nv;
        for (int i = 0; i <= segs; i++) {
            float a = i * MathF.Tau / segs;
            float cx = MathF.Cos(a), cz = MathF.Sin(a);
            var n = V.Normalize(new V(cx, (rBot - rTop) / MathF.Max(0.01f, h), cz));
            m.Add(center + new V(cx * rBot, -hy, cz * rBot), n);
            m.Add(center + new V(cx * rTop, hy, cz * rTop), n);
        }
        for (int i = 0; i < segs; i++) {
            int i0 = start + i * 2;
            m.Quad(i0, i0 + 2, i0 + 3, i0 + 1, attr);
        }
        if (caps) {
            int ct = m.Add(center + new V(0, hy, 0), V.UnitY);
            int cb = m.Add(center + new V(0, -hy, 0), -V.UnitY);
            for (int i = 0; i < segs; i++) {
                float a0 = i * MathF.Tau / segs, a1 = (i + 1) * MathF.Tau / segs;
                int t0 = m.Add(center + new V(MathF.Cos(a0)*rTop, hy, MathF.Sin(a0)*rTop), V.UnitY);
                int t1 = m.Add(center + new V(MathF.Cos(a1)*rTop, hy, MathF.Sin(a1)*rTop), V.UnitY);
                m.Tri(ct, t1, t0, attr);
                int b0 = m.Add(center + new V(MathF.Cos(a0)*rBot, -hy, MathF.Sin(a0)*rBot), -V.UnitY);
                int b1 = m.Add(center + new V(MathF.Cos(a1)*rBot, -hy, MathF.Sin(a1)*rBot), -V.UnitY);
                m.Tri(cb, b0, b1, attr);
            }
        }
    }

    static void AddBeam(Mesh m, V a, V b, float r, int segs = 8) {
        var d = b - a;
        float len = d.Length();
        if (len < 1e-4f) return;
        var axis = d / len;
        var up = MathF.Abs(axis.Y) < 0.9f ? V.UnitY : V.UnitX;
        var u = V.Normalize(V.Cross(axis, up));
        var v = V.Cross(axis, u);
        int start = m.nv;
        for (int i = 0; i <= segs; i++) {
            float ang = i * MathF.Tau / segs;
            var n = u * MathF.Cos(ang) + v * MathF.Sin(ang);
            m.Add(a + n * r, n);
            m.Add(b + n * r, n);
        }
        for (int i = 0; i < segs; i++) {
            int k = start + i * 2;
            m.Quad(k, k + 2, k + 3, k + 1, DefAttr);
        }
    }

    public static Mesh Box(float sx, float sy, float sz) { var m = new Mesh(); AddBox(m, V.Zero, new(sx, sy, sz)); return m; }
    public static Mesh Cylinder(float r, float h, int segs) { var m = new Mesh(); AddCyl(m, V.Zero, r, r, h, segs); return m; }

    public static Mesh BevelBox(float sx, float sy, float sz, float bevel) {
        // Chamfered crisp box using inset faces for specular edge catchlights!
        var m = new Mesh();
        float b = Math.Clamp(bevel, 0.005f, MathF.Min(sx, MathF.Min(sy, sz)) * 0.25f);
        AddBox(m, V.Zero, new(sx - b*2, sy, sz - b*2));
        AddBox(m, V.Zero, new(sx, sy - b*2, sz - b*2));
        AddBox(m, V.Zero, new(sx - b*2, sy - b*2, sz));
        return m;
    }

    public static Mesh Sphere(float r, int slices, int stacks) {
        var m = new Mesh();
        for (int st = 0; st <= stacks; st++) {
            float v = (float)st / stacks;
            float phi = v * MathF.PI;
            float sp = MathF.Sin(phi), cp = MathF.Cos(phi);
            for (int sl = 0; sl <= slices; sl++) {
                float u = (float)sl / slices;
                float th = u * MathF.Tau;
                var n = new V(sp * MathF.Cos(th), cp, sp * MathF.Sin(th));
                m.Add(n * r, n);
            }
        }
        int row = slices + 1;
        for (int st = 0; st < stacks; st++)
            for (int sl = 0; sl < slices; sl++) {
                int a = st * row + sl, b = a + 1, c = a + row, d = c + 1;
                m.Quad(a, c, d, b, DefAttr);
            }
        return m;
    }

    // Smooth anatomically proportioned lofted human figure (zero flat boxes!).
    // Cross-sections follow realistic human silhouettes inspired by lib/people.json.
    static void AddLoft(Mesh m, (float y, float rx, float rz, float cz, float cx)[] rings, int segs, bool capBot = true, bool capTop = true) {
        int r0 = m.nv;
        int nR = rings.Length;
        int stride = segs + 1;
        for (int ir = 0; ir < nR; ir++) {
            var rg = rings[ir];
            float yPrev = rings[Math.Max(0, ir - 1)].y, yNext = rings[Math.Min(nR - 1, ir + 1)].y;
            float rPrev = rings[Math.Max(0, ir - 1)].rx, rNext = rings[Math.Min(nR - 1, ir + 1)].rx;
            float slope = MathF.Abs(yNext - yPrev) > 1e-4f ? (rPrev - rNext) / (yNext - yPrev) : 0f;
            for (int j = 0; j <= segs; j++) {
                float a = j * MathF.Tau / segs;
                float ca = MathF.Cos(a), sa = MathF.Sin(a);
                var p = new V(rg.cx + ca * rg.rx, rg.y, rg.cz + sa * rg.rz);
                var n = V.Normalize(new V(ca / MathF.Max(0.005f, rg.rx), slope * 0.7f, sa / MathF.Max(0.005f, rg.rz)));
                m.Add(p, n);
            }
        }
        for (int ir = 0; ir < nR - 1; ir++) {
            for (int j = 0; j < segs; j++) {
                int a = r0 + ir * stride + j, b = a + 1, c = a + stride, d = c + 1;
                m.Quad(a, c, d, b, DefAttr);
            }
        }
        if (capBot) {
            var rb = rings[0];
            int cb = m.Add(new V(rb.cx, rb.y, rb.cz), -V.UnitY);
            for (int j = 0; j < segs; j++) m.Tri(cb, r0 + j, r0 + j + 1, DefAttr);
        }
        if (capTop) {
            var rt = rings[nR - 1];
            int t0 = r0 + (nR - 1) * stride;
            int ct = m.Add(new V(rt.cx, rt.y, rt.cz), V.UnitY);
            for (int j = 0; j < segs; j++) m.Tri(ct, t0 + j + 1, t0 + j, DefAttr);
        }
    }

    static void AddOrganicLimb(Mesh m, V p0, V p1, V p2, float r0, float r1, float r2, int segs = 12) {
        static void RingTube(Mesh ms, V a, V b, float ra, float rb, float rm, int sg) {
            V d = b - a;
            float len = d.Length();
            if (len < 1e-4f) return;
            V ax = d / len;
            V u = MathF.Abs(ax.Y) < 0.9f ? V.Normalize(V.Cross(ax, V.UnitY)) : V.Normalize(V.Cross(ax, V.UnitX));
            V w = V.Cross(ax, u);
            int rings = 5, stride = sg + 1, baseV = ms.nv;
            for (int ir = 0; ir <= rings; ir++) {
                float t = (float)ir / rings;
                // Smooth muscular bulge curve
                float r = (1 - t) * (1 - t) * ra + 2 * (1 - t) * t * rm + t * t * rb;
                V center = V.Lerp(a, b, t);
                for (int j = 0; j <= sg; j++) {
                    float ang = j * MathF.Tau / sg;
                    V radial = u * MathF.Cos(ang) + w * MathF.Sin(ang);
                    ms.Add(center + radial * r, radial);
                }
            }
            for (int ir = 0; ir < rings; ir++)
                for (int j = 0; j < sg; j++) {
                    int i0 = baseV + ir * stride + j, i1 = i0 + 1, i2 = i0 + stride, i3 = i2 + 1;
                    ms.Quad(i0, i1, i3, i2, DefAttr);
                }
        }
        RingTube(m, p0, p1, r0, r1, (r0 + r1) * 0.56f, segs);
        RingTube(m, p1, p2, r1, r2, (r1 + r2) * 0.56f, segs);
    }

    static void AddEllipsoid(Mesh m, V c, V rad, int slices = 16, int stacks = 12) {
        int b0 = m.nv;
        for (int st = 0; st <= stacks; st++) {
            float phi = (float)st / stacks * MathF.PI;
            float sp = MathF.Sin(phi), cp = MathF.Cos(phi);
            for (int sl = 0; sl <= slices; sl++) {
                float th = (float)sl / slices * MathF.Tau;
                var dir = new V(sp * MathF.Cos(th), cp, sp * MathF.Sin(th));
                var n = V.Normalize(new V(dir.X / rad.X, dir.Y / rad.Y, dir.Z / rad.Z));
                m.Add(c + new V(dir.X * rad.X, dir.Y * rad.Y, dir.Z * rad.Z), n);
            }
        }
        int row = slices + 1;
        for (int st = 0; st < stacks; st++)
            for (int sl = 0; sl < slices; sl++) {
                int a = b0 + st * row + sl, b = a + 1, k = a + row, d = k + 1;
                m.Quad(a, k, d, b, DefAttr);
            }
    }

    public static Mesh ArticulatedCharacter(float height, float reach) {
        var m = new Mesh();
        float s = height / 1.78f;

        // Smooth lofted anatomical torso (pelvis -> glutes -> waist -> ribcage -> pectorals -> trapezius -> neck)
        AddLoft(m, [
            (0.81f*s, 0.145f*s, 0.105f*s, -0.01f*s, 0f),
            (0.87f*s, 0.172f*s, 0.118f*s, -0.015f*s, 0f),
            (0.95f*s, 0.162f*s, 0.112f*s,  0.00f*s, 0f),
            (1.04f*s, 0.148f*s, 0.106f*s,  0.005f*s, 0f), // tapered waist
            (1.16f*s, 0.176f*s, 0.122f*s,  0.010f*s, 0f), // lower ribcage
            (1.27f*s, 0.205f*s, 0.132f*s,  0.014f*s, 0f), // pectorals / chest
            (1.37f*s, 0.218f*s, 0.116f*s,  0.002f*s, 0f), // clavicle / shoulder line
            (1.43f*s, 0.112f*s, 0.088f*s,  0.000f*s, 0f), // trapezius taper
            (1.48f*s, 0.062f*s, 0.062f*s,  0.004f*s, 0f), // neck base
            (1.55f*s, 0.056f*s, 0.058f*s,  0.006f*s, 0f), // upper neck
        ], 18);

        // Sculpted anatomical cranium (jaw -> cheeks -> brow -> dome) + nose bridge + ears
        AddLoft(m, [
            (1.535f*s, 0.044f*s, 0.054f*s,  0.032f*s, 0f), // chin / jaw tip
            (1.575f*s, 0.072f*s, 0.084f*s,  0.022f*s, 0f), // mandible
            (1.625f*s, 0.082f*s, 0.098f*s,  0.012f*s, 0f), // cheekbones
            (1.680f*s, 0.085f*s, 0.104f*s,  0.006f*s, 0f), // brow ridge
            (1.728f*s, 0.078f*s, 0.096f*s, -0.002f*s, 0f), // upper forehead
            (1.768f*s, 0.052f*s, 0.064f*s, -0.008f*s, 0f), // crown
            (1.786f*s, 0.014f*s, 0.016f*s, -0.010f*s, 0f),
        ], 18);
        AddEllipsoid(m, new V(0f, 1.635f*s, 0.104f*s), new V(0.015f*s, 0.026f*s, 0.022f*s), 10, 8); // nose
        AddEllipsoid(m, new V(-0.082f*s, 1.640f*s, 0.002f*s), new V(0.012f*s, 0.028f*s, 0.018f*s), 8, 6);
        AddEllipsoid(m, new V( 0.082f*s, 1.640f*s, 0.002f*s), new V(0.012f*s, 0.028f*s, 0.018f*s), 8, 6);

        // Smooth organic legs (hips -> thighs -> knees -> calves -> ankles) + sculpted boots
        for (int side = -1; side <= 1; side += 2) {
            AddOrganicLimb(m,
                new V(side * 0.098f * s, 0.85f * s, -0.008f * s),
                new V(side * 0.094f * s, 0.48f * s,  0.012f * s),
                new V(side * 0.092f * s, 0.08f * s, -0.008f * s),
                0.088f * s, 0.062f * s, 0.044f * s, 14);
            // Contoured boot + heel
            AddEllipsoid(m, new V(side * 0.094f * s, 0.048f * s, 0.052f * s), new V(0.054f * s, 0.050f * s, 0.125f * s), 12, 8);
            // Rounded shoulder deltoid cap
            AddEllipsoid(m, new V(side * 0.212f * s, 1.355f * s, 0.0f), new V(0.072f * s, 0.074f * s, 0.072f * s), 12, 8);
        }

        // Smooth organic arms (deltoid -> elbow -> wrist -> sculpted hand)
        if (reach > 0.5f) {
            AddOrganicLimb(m, new V( 0.218f*s, 1.35f*s, 0.0f), new V( 0.235f*s, 1.15f*s, 0.16f*s), new V( 0.145f*s, 1.20f*s, 0.34f*s), 0.058f*s, 0.046f*s, 0.036f*s, 12);
            AddOrganicLimb(m, new V(-0.218f*s, 1.35f*s, 0.0f), new V(-0.180f*s, 1.13f*s, 0.18f*s), new V( 0.060f*s, 1.21f*s, 0.44f*s), 0.058f*s, 0.045f*s, 0.035f*s, 12);
            AddEllipsoid(m, new V( 0.140f*s, 1.20f*s, 0.36f*s), new V(0.036f*s, 0.040f*s, 0.052f*s), 10, 6);
            AddEllipsoid(m, new V( 0.055f*s, 1.21f*s, 0.46f*s), new V(0.035f*s, 0.038f*s, 0.050f*s), 10, 6);
        } else {
            for (int side = -1; side <= 1; side += 2) {
                AddOrganicLimb(m,
                    new V(side * 0.218f * s, 1.35f * s, 0.0f),
                    new V(side * 0.242f * s, 1.12f * s, 0.02f * s),
                    new V(side * 0.230f * s, 0.88f * s, 0.07f * s),
                    0.058f * s, 0.045f * s, 0.034f * s, 12);
                AddEllipsoid(m, new V(side * 0.228f * s, 0.85f * s, 0.078f * s), new V(0.032f * s, 0.048f * s, 0.038f * s), 10, 6);
            }
        }
        return m;
    }
}

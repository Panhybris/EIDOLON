// Real-time native desktop 3D Vulkan game host (`eidolon-film.exe live`).
// Speaks a compact newline-delimited JSON command stream from tools/play.js over stdin/stdout,
// renders hardware ray-traced frames with temporal reprojection, composites crisp Win32 HUD,
// plays 48 kHz spatialized audio, and feeds keyboard/raw-mouse/XInput state back at 60 Hz.
using System.Diagnostics;
using System.Numerics;
using System.Runtime.InteropServices;
using System.Text.Json;
using V = System.Numerics.Vector3;
using Q = System.Numerics.Quaternion;

namespace EidolonFilm;

[StructLayout(LayoutKind.Sequential, Pack = 4)]
unsafe struct LiveExtraGpu {
    public Vector4 prevCam, prevRight, prevUp, prevFwd;
    public Vector4 sunDir, sunCol, ocean;
    public fixed float wakes[16];
    public fixed float wakeMeta[16];
    public fixed float spots[16];
    public fixed float spotDirs[16];
    public fixed float spotCols[16];
    public fixed float partPos[256];
    public fixed float partCol[256];
    public int partCount, enableGI, pPad0, pPad1;
}

public static unsafe class LiveHost {
    sealed class LiveMat {
        public Vector4 surface = new(0.6f, 0.6f, 0.6f, 0.5f);
        public Vector4 finish = new(0f, 0f, 0f, 0f);
        public uint seed;
        public float tint = 1f;
        public bool water;
        public Buf texBuf;
    }
    sealed class LiveInst {
        public int id, groupId, meshId, matId;
        public PbrPart pbr;
        public GltfAsset asset;
        public GMesh gpu;
        public Matrix4x4 m = Matrix4x4.Identity;
        public bool hidden;
        // Skeletal animation state (zero-alloc scratch buffers allocated once on first skin)
        public string animClip = "";
        public float animTime = 0f, lastEvalTime = -999f;
        public bool animLoop = true, animDirty;
        public string lastEvalClip = "";
        public Vtx[] skinScratch;
        public Matrix4x4[] jointMats, localMats, worldMats;
        public V[] scratchT, scratchS;
        public Q[] scratchR;
    }
    struct LiveParticle {
        public int kind;
        public V pos, vel;
        public float size, age, life;
        public bool active;
    }

    static Vector4 ParseColor(string hex, float alpha = 1f) {
        uint v = DesktopHud.ParseHex(hex);
        static float Lin(float c) => MathF.Pow(c, 2.2f);
        return new Vector4(Lin(((v >> 16) & 255) / 255f), Lin(((v >> 8) & 255) / 255f), Lin((v & 255) / 255f), alpha);
    }

    static Matrix4x4 Compose(float px, float py, float pz, float rx, float ry, float rz, float sx, float sy, float sz) {
        const float d2r = MathF.PI / 180f;
        return Matrix4x4.CreateScale(sx, sy, sz)
             * Matrix4x4.CreateFromYawPitchRoll(ry * d2r, rx * d2r, rz * d2r)
             * Matrix4x4.CreateTranslation(px, py, pz);
    }

    public static void Run(Func<string, string, string> opt, Func<string, bool> has) {
        bool headless = has("headless");
        string captureSpec = opt("capture", "");
        string dumpAudio = opt("dump-audio", "");
        int benchFrames = int.Parse(opt("bench", "0"));
        int width = int.Parse(opt("width", "1280"));
        int height = int.Parse(opt("height", "720"));
        int spp = Math.Clamp(int.Parse(opt("spp", "1")), 1, 4);
        bool fullscreen = has("fullscreen");
        // 9 SiHTIR, 0 lamps without shadows, 1 to 4 shadowed choices per pixel.
        int lampChoices = int.Parse(opt("lamps", "9"));
        if (lampChoices != 9) lampChoices = Math.Clamp(lampChoices, 0, 4);
        string title = opt("title", "EIDOLON 3D");

        var captures = new Dictionary<int, string>();
        if (!string.IsNullOrEmpty(captureSpec)) {
            foreach (var part in captureSpec.Split(',', StringSplitOptions.RemoveEmptyEntries)) {
                int colon = part.IndexOf(':');
                if (colon > 0) captures[int.Parse(part[..colon])] = part[(colon + 1)..];
            }
        }

        // Open Vulkan hardware RT compute pipeline (using studio.spv + post.spv)
        var g = new Gpu(!headless);
        string sh = Path.Combine(AppContext.BaseDirectory, "shaders");
        var trace = g.Shader(Path.Combine(sh, "studio.spv"));
        var post = g.Shader(Path.Combine(sh, "post.spv"));

        var frameB = g.Make((ulong)sizeof(FrameData), true);
        int instCap = 256;
        var instB = g.Make((ulong)instCap * (ulong)sizeof(InstData), true);
        var tinstB = g.Make((ulong)instCap * 64, true);
        var skyB = g.Make(2048 * 512 * 16, true);
        var lampB = g.Make(64 * 32, true);
        var dummyB = g.Make(64);
        var lampEyes = g.Make(24 * 64 * 64 * 16);
        g.Begin(); g.Fill(lampEyes, 0); g.End();
        var liveB = g.Make((ulong)sizeof(LiveExtraGpu), true);

        Buf acc = null, aux = null, aux2 = null, outp = null, pyr = null, prevAcc = null;
        int curW = 0, curH = 0;
        byte[] bgra = null;
        void EnsureSize(int w, int h) {
            if (curW == w && curH == h && acc != null) return;
            foreach (var b in new[] { acc, aux, aux2, outp, pyr, prevAcc }) g.Free(b);
            curW = w; curH = h;
            ulong n = (ulong)(w * h);
            acc = g.Make(n * 16);
            aux = g.Make(n * 16);
            aux2 = g.Make(n * 16);
            outp = g.Make(n * 4);
            pyr = g.Make(n * 16 * 5 / 2);
            prevAcc = g.Make(n * 16);
            bgra = new byte[w * h * 4];
            g.Begin(); g.Fill(prevAcc, 0); g.End();
            g.Bind(1, frameB); g.Bind(2, instB); g.Bind(3, skyB); g.Bind(4, lampB);
            g.Bind(5, acc); g.Bind(6, aux); g.Bind(7, aux2); g.Bind(8, outp); g.Bind(9, pyr);
            g.Bind(10, dummyB); g.Bind(11, lampEyes); g.Bind(12, dummyB); g.Bind(13, dummyB);
            g.Bind(14, prevAcc); g.Bind(15, liveB);
        }
        EnsureSize(width, height);

        var F = new FrameData {
            set = 4, bounces = 3, exposure = 1.0f, bloom = 0.34f, grain = 0.05f, vignette = 0.26f,
            boxA = new Vector3(1.22f, 1.04f, 0.0f), skyLow = new(0.18f, 0.25f, 0.35f), skyHigh = new(0.08f, 0.16f, 0.32f),
            seed = 7
        };
        LiveExtraGpu* ep = (LiveExtraGpu*)liveB.map;
        *ep = new LiveExtraGpu {
            sunDir = new Vector4(V.Normalize(new V(0.62f, 0.28f, 0.72f)), 1.0f),
            sunCol = new Vector4(1.0f, 0.78f, 0.48f, 0.00065f),
            ocean = new Vector4(0f, 0.85f, 0.75f, 0f),
            prevRight = new Vector4(1, 0, 0, 1), // reset temporal on frame 0
            prevFwd = new Vector4(0, 0, 1, 0.55f),
            enableGI = 1
        };

        var meshes = new Dictionary<int, List<PbrPart>>();
        var assets = new Dictionary<int, GltfAsset>();
        var gpuCache = new Dictionary<Mesh, GMesh>();
        var texCache = new Dictionary<uint[], Buf>();
        var mats = new Dictionary<int, LiveMat>();
        var instances = new Dictionary<int, LiveInst>();
        var particles = new LiveParticle[64];
        int particleCursor = 0;
        var hudCmds = new List<HudCmd>();
        var lights = new List<Light>();
        var spots = new (V p, float range, V dir, float cosHalf, V col, float intensity)[4];
        LiveOcean ocean = null;
        Accel tlas = null; int tcap = 0;

        V camPos = new(0, 4, -20), camLook = new(0, 1, 0);
        float camFov = 58f, camAp = 0f, camFocus = 20f;
        bool resetTemporal = true;

        using var audio = new DesktopAudio(!headless && string.IsNullOrEmpty(dumpAudio), dumpAudio);
        using var hud = new DesktopHud();
        DesktopWindow win = headless ? null : new DesktopWindow(title, width, height, fullscreen);
        bool useSwapchain = false;
        if (win != null) {
            try { useSwapchain = g.InitSwapchain(win.Hwnd, win.HInstance, width, height); }
            catch { useSwapchain = false; }
        }
        var frameTimes = new List<double>(Math.Max(64, benchFrames));
        var sw = new Stopwatch();
        int frameIdx = 0;
        float simTime = 0f;
        float lastFps = 60f;
        var swFps = Stopwatch.StartNew();

        GMesh UploadMesh(Mesh m) {
            if (gpuCache.TryGetValue(m, out var cached)) return cached;
            var gm = new GMesh {
                v = g.Upload<Vtx>(m.v.AsSpan(0, m.nv)),
                ix = g.Upload<uint>(m.ix.AsSpan(0, m.nt * 3)),
                at = g.Upload<uint>(m.at.AsSpan(0, m.nt)),
                nt = m.nt
            };
            gm.blas = g.Blas(gm.v, m.nv, gm.ix, m.nt, moving: false);
            gpuCache[m] = gm;
            return gm;
        }

        Buf UploadTex(uint[] tab) {
            if (tab == null) return null;
            if (texCache.TryGetValue(tab, out var b)) return b;
            b = g.Upload<uint>(tab.AsSpan());
            texCache[tab] = b;
            return b;
        }

        GMesh UploadMeshDynamic(Mesh m) {
            // Host-visible vertex buffer allows zero-wait direct memcpy skin updates!
            var vb = g.Make((ulong)m.nv * (ulong)sizeof(Vtx), host: true);
            m.v.AsSpan(0, m.nv).CopyTo(vb.Span<Vtx>());
            var gm = new GMesh {
                v = vb,
                ix = g.Upload<uint>(m.ix.AsSpan(0, m.nt * 3)),
                at = g.Upload<uint>(m.at.AsSpan(0, m.nt)),
                nt = m.nt
            };
            g.Begin();
            gm.blas = g.Soup2(gm.v, m.nv, gm.ix, m.nt, m.nt, null);
            g.End();
            return gm;
        }

        void UpdateParticlesAndPack(LiveExtraGpu* extra, float dt) {
            int active = 0;
            for (int i = 0; i < particles.Length; i++) {
                ref var pt = ref particles[i];
                if (!pt.active) continue;
                pt.age += dt;
                if (pt.age >= pt.life) { pt.active = false; continue; }
                float drag = pt.kind == 1 ? 1.8f : pt.kind == 0 ? 0.6f : 1.0f;
                float grav = pt.kind == 0 ? -9.8f : pt.kind == 1 ? 1.6f : pt.kind == 3 ? 3.2f : pt.kind == 2 ? -5.0f : 0f;
                pt.vel += new V(0f, grav * dt, 0f);
                pt.vel *= MathF.Max(0f, 1f - drag * dt);
                pt.pos += pt.vel * dt;
                float u = pt.age / MathF.Max(0.01f, pt.life);
                float rad = pt.size * (pt.kind == 1 ? (1f + u * 2.2f) : pt.kind == 3 ? (0.7f + u * 1.9f) : pt.kind == 0 ? (0.8f + u * 1.2f) : (1f - u * 0.6f));
                float fade = (1f - u) * (pt.kind == 1 ? 0.62f : pt.kind == 0 ? 0.72f : 1.0f);
                Vector3 col; float signedA;
                switch (pt.kind) {
                    case 0: col = new(0.84f, 0.90f, 0.95f); signedA = fade; break;          // spray
                    case 1: col = new(0.55f, 0.56f, 0.58f); signedA = fade; break;          // smoke
                    case 2: col = new(1.8f, 1.15f, 0.35f);  signedA = -fade; break;         // sparks (additive)
                    case 3: col = new(2.4f, 0.85f, 0.18f);  signedA = -fade; break;         // fireball (additive)
                    default: col = new(2.8f, 1.95f, 0.85f); signedA = -fade; break;         // flash (additive)
                }
                int o = active * 4;
                extra->partPos[o] = pt.pos.X; extra->partPos[o+1] = pt.pos.Y; extra->partPos[o+2] = pt.pos.Z; extra->partPos[o+3] = rad;
                extra->partCol[o] = col.X; extra->partCol[o+1] = col.Y; extra->partCol[o+2] = col.Z; extra->partCol[o+3] = signedA;
                active++;
            }
            extra->partCount = active;
        }

        void RenderFrame() {
            sw.Restart();
            simTime += 1f / 60f;
            LiveExtraGpu* extra = (LiveExtraGpu*)liveB.map;
            extra->ocean.W = simTime;
            UpdateParticlesAndPack(extra, 1f / 60f);

            // Evaluate pose ONCE per animated group & batch ALL BLAS refits into ONE GPU submit!
            bool anyRefit = false;
            var groupJoints = new Dictionary<(int grp, int skin), Matrix4x4[]>();
            foreach (var it in instances.Values) {
                if (!it.hidden && it.pbr is { skinned: true } pp && it.asset != null && it.animDirty) {
                    bool samePose = it.lastEvalClip == it.animClip && MathF.Abs(it.lastEvalTime - it.animTime) < 0.032f;
                    if (!samePose) {
                        var gk = (it.groupId, pp.skinIndex);
                        if (!groupJoints.TryGetValue(gk, out var jm)) {
                            var sk = it.asset.skins[pp.skinIndex];
                            int nn = it.asset.nodes.Count;
                            it.jointMats ??= new Matrix4x4[sk.joints.Length];
                            it.localMats ??= new Matrix4x4[nn];
                            it.worldMats ??= new Matrix4x4[nn];
                            it.scratchT ??= new V[nn];
                            it.scratchS ??= new V[nn];
                            it.scratchR ??= new Q[nn];
                            it.asset.EvaluatePose(pp.skinIndex, it.animClip, it.animTime, it.animLoop,
                                it.jointMats, it.localMats, it.worldMats, it.scratchT, it.scratchR, it.scratchS);
                            jm = it.jointMats;
                            groupJoints[gk] = jm;
                        }
                        it.asset.SkinInto(pp, jm, it.skinScratch ??= new Vtx[pp.mesh.nv]);
                        it.skinScratch.AsSpan(0, pp.mesh.nv).CopyTo(it.gpu.v.Span<Vtx>());
                        it.lastEvalClip = it.animClip;
                        it.lastEvalTime = it.animTime;
                        if (!anyRefit) { g.Begin(); anyRefit = true; }
                        it.gpu.blas = g.Soup2(it.gpu.v, pp.mesh.nv, it.gpu.ix, pp.mesh.nt, pp.mesh.nt, it.gpu.blas);
                    }
                    it.animDirty = false;
                }
            }
            if (anyRefit) g.End();

            int need = instances.Count + (ocean != null ? 1 : 0);
            if (need > instCap) {
                instCap = (int)BitOperations.RoundUpToPowerOf2((uint)Math.Max(need, 16));
                g.Free(instB); g.Free(tinstB);
                instB = g.Make((ulong)instCap * (ulong)sizeof(InstData), true);
                tinstB = g.Make((ulong)instCap * 64, true);
                g.Bind(2, instB);
            }

            var TI = (TInst*)tinstB.map;
            var ID = (InstData*)instB.map;
            int k = 0;
            void PushInst(Matrix4x4 m, GMesh gm, InstData d, uint mask = 0x40u) {
                if (gm?.blas == null) return;
                TInst* t = TI + k;
                t->m[0]=m.M11; t->m[1]=m.M21; t->m[2]=m.M31; t->m[3]=m.M41;
                t->m[4]=m.M12; t->m[5]=m.M22; t->m[6]=m.M32; t->m[7]=m.M42;
                t->m[8]=m.M13; t->m[9]=m.M23; t->m[10]=m.M33; t->m[11]=m.M43;
                t->idMask = (uint)k | (mask << 24);
                t->sbt = 0;
                t->blas = gm.blas.addr;
                ID[k++] = d;
            }

            if (ocean?.gpu?.blas != null) {
                PushInst(Matrix4x4.Identity, ocean.gpu, new InstData {
                    vtx = ocean.gpu.v.addr, idx = ocean.gpu.ix.addr, att = ocean.gpu.at.addr,
                    kind = 3, tint = 1f, surface = new(0.01f, 0.05f, 0.09f, 0.02f), finish = new(0f, 0f, 0f, 9f)
                }, 0x20u);
            }

            foreach (var it in instances.Values) {
                if (it.hidden || it.gpu == null) continue;
                if (it.pbr != null) {
                    var tb = UploadTex(it.pbr.table);
                    PushInst(it.m, it.gpu, new InstData {
                        vtx = it.gpu.v.addr, idx = it.gpu.ix.addr, att = tb.addr,
                        kind = 4, tint = 1f,
                        surface = new(it.pbr.baseColor.X, it.pbr.baseColor.Y, it.pbr.baseColor.Z, it.pbr.roughness),
                        finish = new(it.pbr.metallic, it.pbr.clearcoat, it.pbr.emission, 0f)
                    });
                } else {
                    var mt = mats.GetValueOrDefault(it.matId) ?? new LiveMat();
                    PushInst(it.m, it.gpu, new InstData {
                        vtx = it.gpu.v.addr, idx = it.gpu.ix.addr, att = mt.texBuf?.addr ?? it.gpu.at.addr,
                        kind = 3, tint = mt.tint, seed = mt.seed, surface = mt.surface, finish = mt.finish
                    }, mt.water ? 0x20u : 0x40u);
                }
            }

            if (k > 0) {
                if (tlas != null && k > tcap) { g.Free(tlas.buf); g.Free(tlas.scratch); tlas = null; }
                if (tlas == null) tcap = Math.Max(k, 16);
                g.Begin(); tlas = g.Tlas(tinstB, k, tlas); g.End();
                g.Bind(tlas);
            }

            // Copy lights
            F.nLamps = Math.Min(24, lights.Count);
            float* lp = (float*)lampB.map;
            for (int i = 0; i < F.nLamps; i++) {
                var q = lights[i];
                lp[i*8]=q.p.X; lp[i*8+1]=q.p.Y; lp[i*8+2]=q.p.Z; lp[i*8+3]=q.r;
                lp[i*8+4]=q.c.X; lp[i*8+5]=q.c.Y; lp[i*8+6]=q.c.Z; lp[i*8+7]=0f;
            }
            for (int i = 0; i < 4; i++) {
                var s = spots[i];
                extra->spots[i*4]=s.p.X; extra->spots[i*4+1]=s.p.Y; extra->spots[i*4+2]=s.p.Z; extra->spots[i*4+3]=s.range;
                extra->spotDirs[i*4]=s.dir.X; extra->spotDirs[i*4+1]=s.dir.Y; extra->spotDirs[i*4+2]=s.dir.Z; extra->spotDirs[i*4+3]=s.cosHalf;
                extra->spotCols[i*4]=s.col.X; extra->spotCols[i*4+1]=s.col.Y; extra->spotCols[i*4+2]=s.col.Z; extra->spotCols[i*4+3]=s.intensity;
            }

            V fw = V.Normalize(camLook - camPos);
            V rt = V.Normalize(V.Cross(fw, V.UnitY));
            V up = V.Cross(rt, fw);
            F.cam = camPos; F.fwd = fw; F.right = rt; F.up = up;
            F.lens = 2f * MathF.Tan(camFov * MathF.PI / 360f);
            F.focus = camFocus > 0 ? camFocus : V.Distance(camPos, camLook);
            F.aperture = camAp;
            F.W = curW; F.H = curH; F.spp = spp; F.frame = frameIdx; F.time = simTime;
            *(FrameData*)frameB.map = F;
            extra->prevRight.W = resetTemporal ? 1f : 0f;
            extra->pPad0 = lampChoices;

            int G8(int v) => (v + 7) / 8;
            g.Begin();
            g.Dispatch(trace, new Push(0, spp, 0, spp), G8(curW), G8(curH));
            g.Barrier();
            g.Dispatch(post, new Push(4, 0, spp, 0), G8(curW), G8(curH));
            g.Barrier();
            for (int it = 0; it < 2; it++) {
                g.Dispatch(post, new Push(3, 22, spp, it), G8(curW), G8(curH));
                g.Barrier();
            }
            g.Dispatch(post, new Push(5, 0, spp, 2), G8(curW), G8(curH));
            g.Barrier();
            int lv = 1;
            while ((Math.Min(curW, curH) >> (lv + 1)) > 16 && lv < 5) lv++;
            for (int i = 1; i <= lv; i++) { g.Dispatch(post, new Push(0, i, spp, 0), G8(curW >> i) + 1, G8(curH >> i) + 1); g.Barrier(); }
            for (int i = lv - 1; i >= 1; i--) { g.Dispatch(post, new Push(1, i, spp, 0), G8(curW >> i) + 1, G8(curH >> i) + 1); g.Barrier(); }
            g.Dispatch(post, new Push(2, 0, spp, 0), G8(curW), G8(curH));
            g.End();

            g.Read<byte>(outp, bgra);

            // Save camera for next frame's temporal reprojection (preserve prevUp.W = hasHdriSky!)
            extra->prevCam = new Vector4(camPos, F.lens);
            extra->prevRight = new Vector4(rt, 0f);
            extra->prevUp = new Vector4(up, extra->prevUp.W);
            extra->prevFwd = new Vector4(fw, extra->prevFwd.W);
            resetTemporal = false;

            // Composite crisp anti-aliased desktop HUD right on top of BGRA8
            hud.Draw(bgra, curW, curH, hudCmds);
            hudCmds.Clear();

            if (win != null) {
                if (useSwapchain) {
                    if (!g.PresentBgra(bgra, curW, curH)) win.Present(bgra, curW, curH);
                } else win.Present(bgra, curW, curH);
            }
            if (captures.TryGetValue(frameIdx, out var outPng)) {
                // Convert BGRA -> RGBA for Renderer.Png
                var rgba = new byte[bgra.Length];
                for (int i = 0; i < bgra.Length; i += 4) {
                    rgba[i] = bgra[i + 2]; rgba[i + 1] = bgra[i + 1]; rgba[i + 2] = bgra[i]; rgba[i + 3] = 255;
                }
                Renderer.Png(outPng, rgba, curW, curH);
            }
            if (!string.IsNullOrEmpty(dumpAudio)) audio.PumpOffline(800); // 48000 / 60

            sw.Stop();
            double ms = sw.Elapsed.TotalMilliseconds;
            frameTimes.Add(ms);
            double wall = swFps.Elapsed.TotalSeconds;
            if (wall > 0.001) lastFps = lastFps * 0.9f + (float)(1.0 / wall) * 0.1f;
            swFps.Restart();
            frameIdx++;
        }

        // Main command loop reading framed JSON lines from tools/play.js
        using var stdin = new StreamReader(Console.OpenStandardInput());
        using var stdout = new StreamWriter(Console.OpenStandardOutput()) { AutoFlush = true };

        string line;
        while ((win == null || !win.Closed) && (line = stdin.ReadLine()) != null) {
            if (line.Length == 0) continue;
            using var doc = JsonDocument.Parse(line);
            var root = doc.RootElement;
            bool wantFrame = false;
            if (root.ValueKind == JsonValueKind.Array) {
                foreach (var cmd in root.EnumerateArray()) {
                    string op = cmd[0].GetString();
                    switch (op) {
                        case "begin":
                            int nw = cmd[1].GetInt32(), nh = cmd[2].GetInt32();
                            title = cmd[3].GetString() ?? title;
                            spp = Math.Clamp(cmd[4].GetInt32(), 1, 4);
                            EnsureSize(nw, nh);
                            win?.SetTitle(title);
                            resetTemporal = true;
                            break;
                        case "sky":
                            var sd = V.Normalize(new(cmd[1].GetSingle(), MathF.Max(0.02f, cmd[2].GetSingle()), cmd[3].GetSingle()));
                            ep->sunDir = new Vector4(sd, MathF.Max(0.1f, cmd[4].GetSingle() * 1.6f));
                            ep->prevFwd.W = Math.Clamp(cmd[5].GetSingle(), 0f, 1f);
                            F.exposure = MathF.Max(0.1f, cmd[6].GetSingle());
                            string hdr = cmd[7].GetString() ?? "";
                            if (hdr.Length > 0 && File.Exists(hdr)) {
                                var ch = GltfAsset.LoadHdr(hdr);
                                var pixels = new Span<Vector4>(skyB.map, 2048 * 512);
                                int area = 2048 * 512;
                                for (int i = 0; i < area; i++) pixels[i] = new Vector4((float)ch[i + 2*area], (float)ch[i], (float)ch[i + area], 1);
                                F.boxB = new Vector3(0f, 1f, 1f);
                                ep->prevUp.W = 1f;
                            } else ep->prevUp.W = 0f;
                            break;
                        case "ocean":
                            ocean ??= new LiveOcean(128, 128, 620f);
                            ocean.levelY = cmd[1].GetSingle();
                            ocean.waveH = cmd[2].GetSingle();
                            ocean.windSpeed = cmd[3].GetSingle();
                            ocean.windAngle = cmd[4].GetSingle();
                            ocean.foam = cmd[5].GetSingle();
                            ocean.chop = cmd[6].GetSingle();
                            ep->ocean = new Vector4(ocean.levelY, ocean.waveH, ocean.foam, simTime);
                            break;
                        case "wake": {
                            int slot = cmd[1].GetInt32();
                            if ((uint)slot < 4) {
                                float wx = cmd[2].GetSingle(), wz = cmd[3].GetSingle(), wyaw = cmd[4].GetSingle(), wspd = cmd[5].GetSingle(), beam = cmd[6].GetSingle();
                                ep->wakes[slot*4] = wx; ep->wakes[slot*4+1] = wz; ep->wakes[slot*4+2] = wyaw; ep->wakes[slot*4+3] = wspd;
                                ep->wakeMeta[slot*4] = MathF.Abs(beam);
                                ep->wakeMeta[slot*4+1] = beam > 6f ? 1f : 0f;
                                ep->wakeMeta[slot*4+2] = beam > 6f ? 44f : 6.6f;
                                ep->wakeMeta[slot*4+3] = 1f;
                            }
                            break;
                        }
                        case "glb": {
                            int mid = cmd[1].GetInt32();
                            string p = cmd[2].GetString() ?? "";
                            float tall = cmd[3].GetSingle();
                            var asset = GltfAsset.Load(p, tall);
                            assets[mid] = asset;
                            meshes[mid] = asset.parts;
                            foreach (var pr in asset.parts) if (!pr.skinned) UploadMesh(pr.mesh);
                            break;
                        }
                        case "mesh_preset": {
                            int mid = cmd[1].GetInt32();
                            string kind = cmd[2].GetString() ?? "box";
                            var m = LiveMeshes.CreatePreset(kind, cmd[3].GetSingle(), cmd[4].GetSingle(), cmd[5].GetSingle());
                            meshes[mid] = [new PbrPart { mesh = m }];
                            UploadMesh(m);
                            break;
                        }
                        case "mat": {
                            int matId = cmd[1].GetInt32();
                            string hex = cmd[2].GetString() ?? "ffffff";
                            float rough = cmd[3].GetSingle(), metal = cmd[4].GetSingle(), coat = cmd[5].GetSingle(), em = cmd[6].GetSingle();
                            string preset = cmd[7].GetString() ?? "";
                            float code = preset switch { "wool" => 1f, "skin" => 2f, "steel" => 3f, "leather" => 4f, "water" => 9f, "wood" => 7f, "plaster" => 11f, "basalt" => 12f, "glass" => 13f, _ => 0f };
                            mats[matId] = new LiveMat {
                                surface = ParseColor(hex, Math.Clamp(rough, 0.03f, 1f)),
                                finish = new Vector4(metal, coat, em, code),
                                water = preset == "water"
                            };
                            break;
                        }
                        case "inst": {
                            int id = cmd[1].GetInt32(), mid = cmd[2].GetInt32(), matId = cmd[3].GetInt32();
                            var mat4 = Compose(cmd[4].GetSingle(), cmd[5].GetSingle(), cmd[6].GetSingle(),
                                               cmd[7].GetSingle(), cmd[8].GetSingle(), cmd[9].GetSingle(),
                                               cmd[10].GetSingle(), cmd[11].GetSingle(), cmd[12].GetSingle());
                            if (!meshes.TryGetValue(mid, out var parts)) break;
                            assets.TryGetValue(mid, out var ass);
                            for (int p = 0; p < parts.Count; p++) {
                                var pr = parts[p];
                                int key = p == 0 ? id : id * 1000 + p;
                                instances[key] = new LiveInst {
                                    id = key, groupId = id, meshId = mid, matId = matId,
                                    asset = ass,
                                    gpu = pr.skinned ? UploadMeshDynamic(pr.mesh) : UploadMesh(pr.mesh),
                                    pbr = pr.table != null ? pr : null,
                                    m = mat4,
                                    animDirty = pr.skinned
                                };
                            }
                            break;
                        }
                        case "anim": {
                            int id = cmd[1].GetInt32();
                            string clip = cmd[2].GetString() ?? "";
                            float at = cmd[3].GetSingle();
                            bool loop = cmd[4].GetInt32() != 0;
                            foreach (var it in instances.Values) {
                                if (it.groupId == id) {
                                    it.animClip = clip;
                                    it.animTime = at;
                                    it.animLoop = loop;
                                    it.animDirty = true;
                                }
                            }
                            break;
                        }
                        case "particle": {
                            particles[particleCursor] = new LiveParticle {
                                kind = cmd[1].GetInt32(),
                                pos = new(cmd[2].GetSingle(), cmd[3].GetSingle(), cmd[4].GetSingle()),
                                vel = new(cmd[5].GetSingle(), cmd[6].GetSingle(), cmd[7].GetSingle()),
                                size = MathF.Max(0.05f, cmd[8].GetSingle()),
                                life = MathF.Max(0.05f, cmd[9].GetSingle()),
                                age = 0f, active = true
                            };
                            particleCursor = (particleCursor + 1) & 63;
                            break;
                        }
                        case "hud_anchor": {
                            float ax = cmd[1].GetSingle(), ay = cmd[2].GetSingle();
                            float ox = cmd[3].GetSingle(), oy = cmd[4].GetSingle();
                            float hw = cmd[5].GetSingle(), hh = cmd[6].GetSingle();
                            hudCmds.Add(new HudCmd { Kind = "rect", X = ax * curW + ox, Y = ay * curH + oy, W = hw, H = hh, Color = DesktopHud.ParseHex(cmd[7].GetString()), A = cmd[8].GetSingle(), B = cmd[9].GetSingle() });
                            break;
                        }
                        case "move": {
                            int id = cmd[1].GetInt32();
                            var m4 = Compose(cmd[2].GetSingle(), cmd[3].GetSingle(), cmd[4].GetSingle(),
                                             cmd[5].GetSingle(), cmd[6].GetSingle(), cmd[7].GetSingle(),
                                             cmd[8].GetSingle(), cmd[9].GetSingle(), cmd[10].GetSingle());
                            foreach (var it in instances.Values) if (it.groupId == id) it.m = m4;
                            break;
                        }
                        case "hide": {
                            int id = cmd[1].GetInt32();
                            bool h = cmd[2].GetInt32() != 0;
                            foreach (var it in instances.Values) if (it.groupId == id) it.hidden = h;
                            break;
                        }
                        case "cam":
                            camPos = new(cmd[1].GetSingle(), cmd[2].GetSingle(), cmd[3].GetSingle());
                            camLook = new(cmd[4].GetSingle(), cmd[5].GetSingle(), cmd[6].GetSingle());
                            camFov = Math.Clamp(cmd[7].GetSingle(), 20f, 110f);
                            camAp = MathF.Max(0f, cmd[8].GetSingle());
                            camFocus = cmd[9].GetSingle();
                            break;
                        case "light": {
                            int slot = cmd[1].GetInt32();
                            V lp = new(cmd[2].GetSingle(), cmd[3].GetSingle(), cmd[4].GetSingle());
                            float rad = cmd[5].GetSingle();
                            V lc = new(cmd[6].GetSingle(), cmd[7].GetSingle(), cmd[8].GetSingle());
                            V ld = new(cmd[9].GetSingle(), cmd[10].GetSingle(), cmd[11].GetSingle());
                            float cone = cmd[12].GetSingle();
                            if (cone > 0f && (uint)slot < 4) {
                                spots[slot] = (lp, MathF.Max(1f, rad), ld.LengthSquared() > 1e-4f ? V.Normalize(ld) : V.UnitZ, MathF.Cos(cone * MathF.PI / 180f), lc, 1.0f);
                            } else {
                                while (lights.Count <= slot) lights.Add(new Light(V.Zero, 1f, V.Zero));
                                lights[slot] = new Light(lp, rad, lc);
                            }
                            break;
                        }
                        case "hud_rect":
                            hudCmds.Add(new HudCmd { Kind = "rect", X = cmd[1].GetSingle(), Y = cmd[2].GetSingle(), W = cmd[3].GetSingle(), H = cmd[4].GetSingle(), Color = DesktopHud.ParseHex(cmd[5].GetString()), A = cmd[6].GetSingle(), B = cmd[7].GetSingle() });
                            break;
                        case "hud_bar":
                            hudCmds.Add(new HudCmd { Kind = "bar", X = cmd[1].GetSingle(), Y = cmd[2].GetSingle(), W = cmd[3].GetSingle(), H = cmd[4].GetSingle(), A = cmd[5].GetSingle(), Color = DesktopHud.ParseHex(cmd[6].GetString()), Color2 = DesktopHud.ParseHex(cmd[7].GetString()) });
                            break;
                        case "hud_text":
                            hudCmds.Add(new HudCmd { Kind = "text", Text = cmd[1].GetString() ?? "", X = cmd[2].GetSingle(), Y = cmd[3].GetSingle(), W = cmd[4].GetSingle(), Color = DesktopHud.ParseHex(cmd[5].GetString()), A = cmd[6].GetSingle(), Align = cmd[7].GetInt32() });
                            break;
                        case "hud_line":
                            hudCmds.Add(new HudCmd { Kind = "line", X = cmd[1].GetSingle(), Y = cmd[2].GetSingle(), W = cmd[3].GetSingle(), H = cmd[4].GetSingle(), B = cmd[5].GetSingle(), Color = DesktopHud.ParseHex(cmd[6].GetString()), A = cmd[7].GetSingle() });
                            break;
                        case "audio_bus": audio.SetBusVolume(cmd[1].GetString() ?? "master", cmd[2].GetSingle()); break;
                        case "audio_duck": audio.Duck(cmd[1].GetString() ?? "music", cmd[2].GetSingle(), cmd[3].GetSingle()); break;
                        case "audio_wav": audio.LoadWav(cmd[1].GetInt32(), cmd[2].GetString() ?? ""); break;
                        case "audio_3d": audio.Play3D(cmd[1].GetInt32(), new(cmd[2].GetSingle(), cmd[3].GetSingle(), cmd[4].GetSingle()), cmd[5].GetSingle(), cmd[6].GetSingle()); break;
                        case "audio_listener": audio.SetListener(new(cmd[1].GetSingle(), cmd[2].GetSingle(), cmd[3].GetSingle()), new(cmd[4].GetSingle(), cmd[5].GetSingle(), cmd[6].GetSingle())); break;
                        case "audio_music": audio.SetMusic(cmd[1].GetInt32(), cmd[2].GetSingle()); break;
                        case "rumble": win?.SetRumble(cmd[1].GetInt32(), cmd[2].GetSingle(), cmd[3].GetSingle(), cmd[4].GetSingle(), simTime); break;
                        case "frame": wantFrame = true; break;
                    }
                }
            }
            if (wantFrame) {
                win?.PumpEvents(simTime);
                if (ocean != null) ocean.UpdateWithGpu(g, simTime, new V(camPos.X, 0f, camPos.Z));
                RenderFrame();
                // Send compact input + telemetry reply back to tools/play.js
                var keys = new List<int>();
                var pressed = new List<int>();
                var md = new List<int>();
                var mp = new List<int>();
                if (win != null) {
                    for (int k = 0; k < 256; k++) {
                        if (win.KeyDown[k]) keys.Add(k);
                        if (win.KeyPressed[k]) pressed.Add(k);
                    }
                    for (int b = 0; b < 3; b++) {
                        if (win.MouseDown[b]) md.Add(b);
                        if (win.MousePressed[b]) mp.Add(b);
                    }
                }
                var pads = win == null ? [] : win.Pads.Select((p, i) => new { i, c = p.Connected, a = p.Axes, b = p.Buttons, pr = p.Pressed }).Where(p => p.c).ToArray();
                stdout.WriteLine(JsonSerializer.Serialize(new {
                    closed = win?.Closed ?? (benchFrames > 0 && frameIdx >= benchFrames),
                    frame = frameIdx,
                    fps = MathF.Round(lastFps, 1),
                    ms = Math.Round(frameTimes[^1], 2),
                    keys, pressed,
                    mdx = win?.MouseDX ?? 0f, mdy = win?.MouseDY ?? 0f,
                    mx = win?.MouseX ?? 0f, my = win?.MouseY ?? 0f,
                    md, mp, pads
                }));
                if (benchFrames > 0 && frameIdx >= benchFrames) break;
            }
        }

        if (frameTimes.Count > 0) {
            var sorted = frameTimes.OrderBy(x => x).ToArray();
            double avg = sorted.Average();
            double p95 = sorted[Math.Min(sorted.Length - 1, (int)(sorted.Length * 0.95))];
            double p99 = sorted[Math.Min(sorted.Length - 1, (int)(sorted.Length * 0.99))];
            Console.Error.WriteLine($"LIVE_STATS frames={sorted.Length} res={curW}x{curH} spp={spp} avg={avg:F2}ms p95={p95:F2}ms p99={p99:F2}ms min={sorted[0]:F2}ms max={sorted[^1]:F2}ms gpu=\"{g.Name}\"");
        }
        hud.Dispose();
        win?.Dispose();
    }
}

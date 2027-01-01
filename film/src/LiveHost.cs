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
    public Vector4 lensOpt;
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
        public int id, groupId, meshId, matId, partIdx;
        public PbrPart pbr, part;
        public GltfAsset asset;
        public GMesh gpu;
        public Buf texBuf;
        public Matrix4x4 m = Matrix4x4.Identity;
        public bool hidden;
        // Skeletal animation state (zero-alloc scratch buffers allocated once on first skin)
        public string animClip = "";
        public float animTime = 0f, lastEvalTime = -999f;
        public bool animLoop = true, animDirty;
        public string lastEvalClip = "";
        public Vtx[] skinScratch;
        public Matrix4x4[] jointMats, localMats, worldMats;
        public V[] scratchT, scratchS, blendFromT, blendFromS;
        public Q[] scratchR, blendFromR;
        public float blendElapsed = 1f, blendDuration = 0.18f;
    }
    sealed class PoseBucket {
        public GMesh gpu;
        public bool ready;
        public int meshId, partIdx, slot;
        public string clip = "";
        public float time;
        public bool loop;
        public PbrPart pbr;
        public GltfAsset asset;
    }
    const int POSE_BUCKETS = 24;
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

    public static void Run(Func<string, string, string> opt, Func<string, bool> has) => Run(opt,has,null);
    internal static void Run(Func<string, string, string> opt, Func<string, bool> has, NativeGame game) {
        bool headless = has("headless");
        string captureSpec = opt("capture", "");
        string dumpAudio = opt("dump-audio", "");
        int benchFrames = int.Parse(opt("bench", "0"));
        var size = opt("size","1280x720").ToLowerInvariant().Split('x');
        if (size.Length!=2) throw new ArgumentException("Expected --size WxH");
        int width = int.Parse(opt("width", size[0]));
        int height = int.Parse(opt("height", size[1]));
        if (dumpAudio.Length>0) Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(dumpAudio)));
        int spp = Math.Clamp(int.Parse(opt("spp", "1")), 1, 4);
        bool fullscreen = has("fullscreen");
        // 9 SiHTIR, 0 lamps without shadows, 1 to 4 shadowed choices per pixel.
        int lampChoices = opt("lamps","9")=="sihtir" ? 9 : int.Parse(opt("lamps", "9"));
        if (lampChoices != 9) lampChoices = Math.Clamp(lampChoices, 0, 4);
        string title = opt("title", game?.Title ?? "EIDOLON 3D");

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

        Buf acc = null, aux = null, aux2 = null, outp = null, pyr = null, prevAcc = null, readStage = null;
        int curW = 0, curH = 0;
        byte[] bgra = null;
        bool tlasDirty = true;
        void EnsureSize(int w, int h) {
            if (curW == w && curH == h && acc != null) return;
            foreach (var b in new[] { acc, aux, aux2, outp, pyr, prevAcc, readStage }) g.Free(b);
            curW = w; curH = h;
            ulong n = (ulong)(w * h);
            acc = g.Make(n * 16);
            aux = g.Make(n * 16);
            aux2 = g.Make(n * 16);
            outp = g.Make(n * 4);
            pyr = g.Make(n * 16 * 5 / 2);
            prevAcc = g.Make(n * 16);
            readStage = g.Make(n * 4, host: true);
            bgra = new byte[w * h * 4];
            tlasDirty = true;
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
        var sharedIdxAttr = new Dictionary<Mesh, (Buf ix, Buf at)>();
        var texCache = new Dictionary<uint[], Buf>();
        var mats = new Dictionary<int, LiveMat>();
        var instances = new Dictionary<int, LiveInst>();
        var byGroup = new Dictionary<int, List<LiveInst>>();
        var meshInstCounts = new Dictionary<int, int>();
        var poseBuckets = new Dictionary<(int meshId, int partIdx, string clip, int slot), PoseBucket>();
        var pendingBuckets = new List<PoseBucket>();
        var refitList = new List<(LiveInst it, PbrPart pp)>();
        var groupJoints = new Dictionary<(int grp, int skin), Matrix4x4[]>();
        var keysOut = new List<int>(16);
        var pressedOut = new List<int>(16);
        var mdOut = new List<int>(4);
        var mpOut = new List<int>(4);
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
        long allocatedAtStart = GC.GetTotalAllocatedBytes();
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
            // Host-visible vertex buffer allows zero-wait direct memcpy skin updates; shares ix/at across pose buckets!
            if (!sharedIdxAttr.TryGetValue(m, out var ia)) {
                ia = (g.Upload<uint>(m.ix.AsSpan(0, m.nt * 3)), g.Upload<uint>(m.at.AsSpan(0, m.nt)));
                sharedIdxAttr[m] = ia;
            }
            var vb = g.Make((ulong)m.nv * (ulong)sizeof(Vtx), host: true);
            m.v.AsSpan(0, m.nv).CopyTo(vb.Span<Vtx>());
            return new GMesh { v = vb, ix = ia.ix, at = ia.at, nt = m.nt };
        }
        GMesh MakeBucketGpu(Mesh m) {
            if (!sharedIdxAttr.TryGetValue(m, out var ia)) {
                ia = (g.Upload<uint>(m.ix.AsSpan(0, m.nt * 3)), g.Upload<uint>(m.at.AsSpan(0, m.nt)));
                sharedIdxAttr[m] = ia;
            }
            var vb = g.Make((ulong)m.nv * (ulong)sizeof(Vtx), host: true);
            return new GMesh { v = vb, ix = ia.ix, at = ia.at, nt = m.nt };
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
                    case 0: col = new(0.84f, 0.90f, 0.95f); signedA = fade; break;          // ocean spray
                    case 1: col = new(0.55f, 0.56f, 0.58f); signedA = fade; break;          // gun smoke
                    case 2: col = new(1.8f, 1.15f, 0.35f);  signedA = -fade; break;         // sparks (additive)
                    case 3: col = new(2.4f, 0.85f, 0.18f);  signedA = -fade; break;         // fireball (additive)
                    default: col = new(2.8f, 1.95f, 0.85f); signedA = -fade; break;         // muzzle flash (additive)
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

            // Evaluate poses: hero path (< 4 instances of mesh) keeps continuous 60 Hz crossfade;
            // crowd path (>= 4 instances of mesh) shares <= 24 quantized pose buckets across ALL instances!
            pendingBuckets.Clear();
            refitList.Clear();
            groupJoints.Clear();
            foreach (var it in instances.Values) {
                if (it.hidden || it.part is not { skinned: true } pp || it.asset == null) continue;
                bool isCrowd = meshInstCounts.GetValueOrDefault(it.meshId) >= 4;
                if (isCrowd) {
                    string clip = it.animClip ?? "";
                    float dur = MathF.Max(0.1f, it.asset.ClipDuration(clip));
                    float u = it.animLoop ? (it.animTime / dur) - MathF.Floor(it.animTime / dur) : Math.Clamp(it.animTime / dur, 0f, 0.9999f);
                    int slot = Math.Clamp((int)(u * POSE_BUCKETS), 0, POSE_BUCKETS - 1);
                    var bk = (it.meshId, it.partIdx, clip, slot);
                    if (!poseBuckets.TryGetValue(bk, out var bucket)) {
                        bucket = new PoseBucket {
                            gpu = MakeBucketGpu(pp.mesh),
                            ready = false,
                            meshId = it.meshId,
                            partIdx = it.partIdx,
                            slot = slot,
                            clip = clip,
                            time = (slot + 0.5f) / POSE_BUCKETS * dur,
                            loop = it.animLoop,
                            pbr = pp,
                            asset = it.asset
                        };
                        poseBuckets[bk] = bucket;
                        pendingBuckets.Add(bucket);
                    }
                    if (!ReferenceEquals(it.gpu, bucket.gpu)) {
                        it.gpu = bucket.gpu;
                        tlasDirty = true;
                    }
                    it.animDirty = false;
                } else {
                    bool needInit = it.gpu == null;
                    if (needInit || it.animDirty || it.blendElapsed < it.blendDuration) {
                        if (needInit) { it.gpu = UploadMeshDynamic(pp.mesh); tlasDirty = true; }
                        float dCam = V.Distance(camPos, it.m.Translation);
                        int stride = dCam > 28f ? 4 : dCam > 12f ? 2 : 1;
                        if (!needInit && stride > 1 && ((frameIdx + it.groupId) % stride) != 0 && it.lastEvalTime > -900f) continue;
                        bool blending = it.blendElapsed < it.blendDuration && it.blendFromT != null;
                        bool samePose = !needInit && !blending && it.lastEvalClip == it.animClip && MathF.Abs(it.lastEvalTime - it.animTime) < 0.032f;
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
                                if (blending) it.blendElapsed = MathF.Min(it.blendDuration, it.blendElapsed + 1f / 60f);
                                float alpha = blending ? Math.Clamp(it.blendElapsed / MathF.Max(0.01f, it.blendDuration), 0f, 1f) : 1f;
                                it.asset.EvaluatePose(pp.skinIndex, it.animClip, it.animTime, it.animLoop,
                                    it.jointMats, it.localMats, it.worldMats, it.scratchT, it.scratchR, it.scratchS,
                                    blending ? it.blendFromT : null, blending ? it.blendFromR : null, blending ? it.blendFromS : null, alpha);
                                jm = it.jointMats;
                                groupJoints[gk] = jm;
                            }
                            it.asset.SkinInto(pp, jm, it.skinScratch ??= new Vtx[pp.mesh.nv]);
                            it.skinScratch.AsSpan(0, pp.mesh.nv).CopyTo(it.gpu.v.Span<Vtx>());
                            it.lastEvalClip = it.animClip;
                            it.lastEvalTime = it.animTime;
                            refitList.Add((it, pp));
                            tlasDirty = true;
                        }
                        it.animDirty = false;
                    }
                }
            }

            if (pendingBuckets.Count > 0) {
                Parallel.For(0, pendingBuckets.Count, bIdx => {
                    var b = pendingBuckets[bIdx];
                    var pp = b.pbr;
                    var asset = b.asset;
                    var sk = asset.skins[pp.skinIndex];
                    int nn = asset.nodes.Count;
                    var jm = new Matrix4x4[sk.joints.Length];
                    var lm = new Matrix4x4[nn];
                    var wm = new Matrix4x4[nn];
                    var st = new V[nn];
                    var ss = new V[nn];
                    var sr = new Q[nn];
                    float[] mSnap = null;
                    lock (asset) {
                        asset.EvaluatePose(pp.skinIndex, b.clip, b.time, b.loop, jm, lm, wm, st, sr, ss);
                        if (pp.morphWeights != null) mSnap = (float[])pp.morphWeights.Clone();
                    }
                    var tmpV = new Vtx[pp.mesh.nv];
                    asset.SkinInto(pp, jm, tmpV, parallel: false, morphOverride: mSnap);
                    tmpV.AsSpan(0, pp.mesh.nv).CopyTo(b.gpu.v.Span<Vtx>());
                });
                tlasDirty = true;
            }

            int need = instances.Count + (ocean != null ? 1 : 0);
            if (need > instCap) {
                instCap = (int)BitOperations.RoundUpToPowerOf2((uint)Math.Max(need, 16));
                g.Free(instB); g.Free(tinstB);
                instB = g.Make((ulong)instCap * (ulong)sizeof(InstData), true);
                tinstB = g.Make((ulong)instCap * 64, true);
                g.Bind(2, instB);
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

            // Pre-allocate BLAS structs before recording the single frame command buffer (Wait: Soup2 calls MakeAS/Make safely)
            bool needBindTlas = false;
            int approxCount = instances.Count + (ocean != null ? 1 : 0);
            if (approxCount > 0 && (tlas == null || approxCount > tcap)) {
                if (tlas != null) { g.Free(tlas.buf); g.Free(tlas.scratch); tlas = null; }
                tcap = (int)BitOperations.RoundUpToPowerOf2((uint)Math.Max(approxCount, 16));
                needBindTlas = true;
                tlasDirty = true;
            }

            // SINGLE command buffer submit for the entire frame: BLAS refits -> TLAS -> RT -> temporal -> 1-pass SVGF -> bloom -> resolve -> readStage copy!
            int G8(int v) => (v + 7) / 8;
            g.Begin();
            for (int ri = 0; ri < refitList.Count; ri++) {
                var (it, pp) = refitList[ri];
                it.gpu.blas = g.Soup2(it.gpu.v, pp.mesh.nv, it.gpu.ix, pp.mesh.nt, pp.mesh.nt, it.gpu.blas);
            }
            for (int bi = 0; bi < pendingBuckets.Count; bi++) {
                var b = pendingBuckets[bi];
                b.gpu.blas = g.Soup2(b.gpu.v, b.pbr.mesh.nv, b.gpu.ix, b.pbr.mesh.nt, b.pbr.mesh.nt, b.gpu.blas);
                b.ready = true;
            }
            if (refitList.Count > 0 || pendingBuckets.Count > 0) g.Barrier();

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
                tlasDirty = true;
                PushInst(Matrix4x4.Identity, ocean.gpu, new InstData {
                    vtx = ocean.gpu.v.addr, idx = ocean.gpu.ix.addr, att = ocean.gpu.at.addr,
                    kind = 3, tint = 1f, surface = new(0.01f, 0.05f, 0.09f, 0.02f), finish = new(0f, 0f, 0f, 9f)
                }, 0x20u);
            }

            foreach (var it in instances.Values) {
                if (it.hidden || it.gpu == null) continue;
                if (it.pbr != null) {
                    PushInst(it.m, it.gpu, new InstData {
                        vtx = it.gpu.v.addr, idx = it.gpu.ix.addr, att = it.texBuf.addr,
                        kind = 4, tint = 1f,
                        surface = new(it.pbr.baseColor.X, it.pbr.baseColor.Y, it.pbr.baseColor.Z, it.pbr.roughness),
                        finish = new(it.pbr.metallic, it.pbr.clearcoat, it.pbr.emission, it.pbr.flesh ? 2f : 0f)
                    });
                } else {
                    var mt = mats.GetValueOrDefault(it.matId) ?? new LiveMat();
                    PushInst(it.m, it.gpu, new InstData {
                        vtx = it.gpu.v.addr, idx = it.gpu.ix.addr, att = mt.texBuf?.addr ?? it.gpu.at.addr,
                        kind = 3, tint = mt.tint, seed = mt.seed, surface = mt.surface, finish = mt.finish
                    }, mt.water ? 0x20u : 0x40u);
                }
            }

            if (k > 0 && tlasDirty) {
                tlas = g.Tlas(tinstB, k, tlas);
                tlasDirty = false;
                if (needBindTlas) g.Bind(tlas);
            }

            g.Dispatch(trace, new Push(0, spp, 0, spp), G8(curW), G8(curH));
            g.ComputeBarrier();
            g.Dispatch(post, new Push(4, 0, spp, 0), G8(curW), G8(curH));
            g.ComputeBarrier();
            g.Dispatch(post, new Push(3, 22, spp, 1), G8(curW), G8(curH));
            g.ComputeBarrier();
            int lv = 1;
            while ((Math.Min(curW, curH) >> (lv + 1)) > 16 && lv < 5) lv++;
            for (int i = 1; i <= lv; i++) { g.Dispatch(post, new Push(0, i, spp, 0), G8(curW >> i) + 1, G8(curH >> i) + 1); g.ComputeBarrier(); }
            for (int i = lv - 1; i >= 1; i--) { g.Dispatch(post, new Push(1, i, spp, 0), G8(curW >> i) + 1, G8(curH >> i) + 1); g.ComputeBarrier(); }
            g.Dispatch(post, new Push(2, 0, spp, 0), G8(curW), G8(curH));
            g.Barrier();
            g.Copy(outp, readStage, (ulong)bgra.Length);
            g.End();

            bool needBgra = win != null || captures.ContainsKey(frameIdx) || hudCmds.Count > 0;
            if (needBgra) new Span<byte>(readStage.map, bgra.Length).CopyTo(bgra);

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

        // The studio uses the original pipe protocol. Packaged games pass
        // typed commands to the same renderer without serializing each frame.
        using var stdin = game==null ? new StreamReader(Console.OpenStandardInput()) : null;
        using var stdout = game==null ? new StreamWriter(Console.OpenStandardOutput()) { AutoFlush = true } : null;
        while (win == null || !win.Closed) {
            string line = stdin?.ReadLine();
            if (game==null && line==null) break;
            if (line?.Length==0) continue;
            using var doc = game==null ? JsonDocument.Parse(line) : null;
            var root = doc?.RootElement ?? default;
            game?.Tick();
            bool wantFrame = false;
            if (game!=null || root.ValueKind == JsonValueKind.Array) {
                var iter = game==null ? root.EnumerateArray() : default;
                int commandIndex = 0;
                while (game!=null ? commandIndex<game.Count : iter.MoveNext()) {
                    var cmd = game!=null ? game.Command(commandIndex++) : new FrameCommand(iter.Current);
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
                            if (cmd[2].GetSingle() < 0f) {
                                ocean = null;
                                ep->ocean = new Vector4(-9999f, -1f, 0f, simTime);
                                break;
                            }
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
                            foreach (var pr in asset.parts) {
                                if (!pr.skinned) UploadMesh(pr.mesh);
                                if (pr.table != null) UploadTex(pr.table);
                            }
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
                            float code = preset switch { "wool" => 1f, "skin" => 2f, "steel" => 3f, "leather" => 4f, "water" => 9f, "wood" => 7f, "plaster" => 11f, "basalt" => 12f, "glass" => 13f, "wet_asphalt" => 17f, _ => 0f };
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
                            if (byGroup.TryGetValue(id, out var oldList) && oldList.Count > 0) {
                                int oldMid = oldList[0].meshId;
                                meshInstCounts[oldMid] = Math.Max(0, meshInstCounts.GetValueOrDefault(oldMid) - 1);
                                for (int oi = 0; oi < oldList.Count; oi++) instances.Remove(oldList[oi].id);
                                oldList.Clear();
                            } else {
                                byGroup[id] = oldList = new List<LiveInst>(parts.Count);
                            }
                            meshInstCounts[mid] = meshInstCounts.GetValueOrDefault(mid) + 1;
                            assets.TryGetValue(mid, out var ass);
                            for (int p = 0; p < parts.Count; p++) {
                                var pr = parts[p];
                                int key = p == 0 ? id : id * 1000 + p;
                                var li = new LiveInst {
                                    id = key, groupId = id, meshId = mid, matId = matId, partIdx = p,
                                    asset = ass,
                                    part = pr,
                                    gpu = pr.skinned ? null : UploadMesh(pr.mesh),
                                    pbr = pr.table != null ? pr : null,
                                    texBuf = pr.table != null ? UploadTex(pr.table) : null,
                                    m = mat4,
                                    animDirty = pr.skinned
                                };
                                instances[key] = li;
                                oldList.Add(li);
                            }
                            tlasDirty = true;
                            break;
                        }
                        case "anim": {
                            int id = cmd[1].GetInt32();
                            if (!byGroup.TryGetValue(id, out var gl)) break;
                            string clip = cmd[2].GetString() ?? "";
                            float at = cmd[3].GetSingle();
                            bool loop = cmd[4].GetInt32() != 0;
                            for (int gi = 0; gi < gl.Count; gi++) {
                                var it = gl[gi];
                                // Trigger smooth 0.18s TRS crossfade when switching clips (hero path)
                                if (!string.IsNullOrEmpty(it.animClip) && !string.Equals(it.animClip, clip, StringComparison.OrdinalIgnoreCase) && it.scratchT != null) {
                                    int nn = it.scratchT.Length;
                                    it.blendFromT ??= new V[nn];
                                    it.blendFromS ??= new V[nn];
                                    it.blendFromR ??= new Q[nn];
                                    Array.Copy(it.scratchT, it.blendFromT, nn);
                                    Array.Copy(it.scratchS, it.blendFromS, nn);
                                    Array.Copy(it.scratchR, it.blendFromR, nn);
                                    it.blendElapsed = 0f;
                                }
                                it.animClip = clip;
                                it.animTime = at;
                                it.animLoop = loop;
                                it.animDirty = true;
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
                            if (!byGroup.TryGetValue(id, out var gl)) break;
                            var m4 = Compose(cmd[2].GetSingle(), cmd[3].GetSingle(), cmd[4].GetSingle(),
                                             cmd[5].GetSingle(), cmd[6].GetSingle(), cmd[7].GetSingle(),
                                             cmd[8].GetSingle(), cmd[9].GetSingle(), cmd[10].GetSingle());
                            for (int gi = 0; gi < gl.Count; gi++) gl[gi].m = m4;
                            tlasDirty = true;
                            break;
                        }
                        case "hide": {
                            int id = cmd[1].GetInt32();
                            if (!byGroup.TryGetValue(id, out var gl)) break;
                            bool h = cmd[2].GetInt32() != 0;
                            for (int gi = 0; gi < gl.Count; gi++) gl[gi].hidden = h;
                            tlasDirty = true;
                            break;
                        }
                        case "cam":
                            camPos = new(cmd[1].GetSingle(), cmd[2].GetSingle(), cmd[3].GetSingle());
                            camLook = new(cmd[4].GetSingle(), cmd[5].GetSingle(), cmd[6].GetSingle());
                            camFov = Math.Clamp(cmd[7].GetSingle(), 20f, 110f);
                            camAp = MathF.Max(0f, cmd[8].GetSingle());
                            camFocus = cmd[9].GetSingle();
                            break;
                        case "cam_lens":
                            ep->lensOpt.X = Math.Clamp(cmd[1].GetSingle(), 0f, 0.8f);
                            ep->lensOpt.Y = Math.Clamp(cmd[2].GetSingle(), 0f, 1.5f);
                            ep->lensOpt.Z = Math.Clamp(cmd[3].GetSingle(), 0f, 0.03f);
                            F.grain = Math.Clamp(cmd[4].GetSingle(), 0f, 1f);
                            break;
                        case "wireframe":
                            ep->lensOpt.W = cmd[1].GetInt32() != 0 ? 1f : 0f;
                            break;
                        case "cam_collide": {
                            // Zero-clip spring-arm camera pull-in against world-space instance AABBs
                            V pv = new(cmd[1].GetSingle(), cmd[2].GetSingle(), cmd[3].GetSingle());
                            V ex = new(cmd[4].GetSingle(), cmd[5].GetSingle(), cmd[6].GetSingle());
                            float margin = MathF.Max(0.05f, cmd[7].GetSingle());
                            V dir = ex - pv;
                            float maxT = dir.Length();
                            if (maxT > 1e-4f) {
                                dir /= maxT;
                                V inv = new(MathF.Abs(dir.X) > 1e-6f ? 1f / dir.X : 1e30f, MathF.Abs(dir.Y) > 1e-6f ? 1f / dir.Y : 1e30f, MathF.Abs(dir.Z) > 1e-6f ? 1f / dir.Z : 1e30f);
                                float best = maxT;
                                foreach (var it in instances.Values) {
                                    if (it.hidden || it.pbr == null || it.pbr.skinned) continue;
                                    var loL = it.pbr.mesh.lo; var hiL = it.pbr.mesh.hi;
                                    var cM = it.m;
                                    V bMin = new(float.MaxValue), bMax = new(float.MinValue);
                                    for (int ci = 0; ci < 8; ci++) {
                                        var cr = V.Transform(new((ci&1)==0?loL.X:hiL.X,(ci&2)==0?loL.Y:hiL.Y,(ci&4)==0?loL.Z:hiL.Z), cM);
                                        bMin = V.Min(bMin, cr); bMax = V.Max(bMax, cr);
                                    }
                                    float t1 = (bMin.X - pv.X) * inv.X, t2 = (bMax.X - pv.X) * inv.X;
                                    float t3 = (bMin.Y - pv.Y) * inv.Y, t4 = (bMax.Y - pv.Y) * inv.Y;
                                    float t5 = (bMin.Z - pv.Z) * inv.Z, t6 = (bMax.Z - pv.Z) * inv.Z;
                                    float tmin = MathF.Max(MathF.Max(MathF.Min(t1, t2), MathF.Min(t3, t4)), MathF.Min(t5, t6));
                                    float tmax = MathF.Min(MathF.Min(MathF.Max(t1, t2), MathF.Max(t3, t4)), MathF.Max(t5, t6));
                                    if (tmax >= 0f && tmin <= tmax && tmin > 0.05f && tmin < best) best = tmin;
                                }
                                float finalT = best < maxT ? MathF.Max(0.15f, best - margin) : maxT;
                                camPos = pv + dir * finalT;
                                camLook = pv;
                            }
                            break;
                        }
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
                // Send compact input + telemetry reply back to tools/play.js (zero-alloc fast path headless)
                bool isClosed = win?.Closed ?? (benchFrames > 0 && frameIdx >= benchFrames);
                if (game!=null) {
                    game.Input(win, MathF.Round(lastFps,1));
                } else if (win == null) {
                    stdout.WriteLine($"{{\"closed\":{(isClosed ? "true" : "false")},\"frame\":{frameIdx},\"fps\":{MathF.Round(lastFps, 1)},\"ms\":{Math.Round(frameTimes[^1], 2)},\"keys\":[],\"pressed\":[],\"mdx\":0,\"mdy\":0,\"mx\":0,\"my\":0,\"md\":[],\"mp\":[],\"pads\":[]}}");
                } else {
                    keysOut.Clear(); pressedOut.Clear(); mdOut.Clear(); mpOut.Clear();
                    for (int k = 0; k < 256; k++) {
                        if (win.KeyDown[k]) keysOut.Add(k);
                        if (win.KeyPressed[k]) pressedOut.Add(k);
                    }
                    for (int b = 0; b < 3; b++) {
                        if (win.MouseDown[b]) mdOut.Add(b);
                        if (win.MousePressed[b]) mpOut.Add(b);
                    }
                    var pads = win.Pads.Select((p, i) => new { i, c = p.Connected, a = p.Axes, b = p.Buttons, pr = p.Pressed }).Where(p => p.c).ToArray();
                    stdout.WriteLine(JsonSerializer.Serialize(new {
                        closed = isClosed,
                        frame = frameIdx,
                        fps = MathF.Round(lastFps, 1),
                        ms = Math.Round(frameTimes[^1], 2),
                        keys = keysOut, pressed = pressedOut,
                        mdx = win.MouseDX, mdy = win.MouseDY,
                        mx = win.MouseX, my = win.MouseY,
                        md = mdOut, mp = mpOut, pads
                    }));
                }
                if (benchFrames > 0 && frameIdx >= benchFrames) break;
            }
        }

        if (frameTimes.Count > 0) {
            var sorted = frameTimes.OrderBy(x => x).ToArray();
            double avg = sorted.Average();
            double Quantile(double p) => sorted[(int)Math.Ceiling(p * sorted.Length) - 1];
            double p95 = Quantile(.95), p99 = Quantile(.99);
            Console.Error.WriteLine($"LIVE_STATS frames={sorted.Length} res={curW}x{curH} spp={spp} avg={avg:F2}ms p95={p95:F2}ms p99={p99:F2}ms min={sorted[0]:F2}ms max={sorted[^1]:F2}ms gpu=\"{g.Name}\"");
            if (benchFrames > 0) {
                using var process = Process.GetCurrentProcess();
                Console.Error.WriteLine($"RENDER_STATS median={Quantile(.5):F4}ms managedBytes={GC.GetTotalAllocatedBytes()-allocatedAtStart} privateBytes={process.PrivateMemorySize64} peakWorkingSetBytes={process.PeakWorkingSet64} cpuMs={process.TotalProcessorTime.TotalMilliseconds:F1}");
            }
        }
        hud.Dispose();
        win?.Dispose();
    }
}

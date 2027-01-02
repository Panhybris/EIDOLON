// Full multi-material PBR glTF 2.0 / .glb + HDRI (.hdr) + PNG/JPEG (via WIC) asset loader.
// Zero external NuGet dependencies: pure .NET + built-in PNG decoder + Windows Imaging Component (WIC).
using System.Buffers.Binary;
using System.Numerics;
using System.Runtime.InteropServices;
using System.Text.Json;
using V = System.Numerics.Vector3;
using Q = System.Numerics.Quaternion;

namespace EidolonFilm;

public sealed class GltfSkin {
    public int[] joints = [];
    public Matrix4x4[] invBind = [];
    public bool[] isMuscleJoint;
}
public sealed class GltfChannel {
    public int node;
    public int path; // 0=translation, 1=rotation, 2=scale
    public bool step, cubic;
    public float[] times = [];
    public float[] values = [];
}
public sealed class GltfAnim {
    public string name = "";
    public float duration;
    public List<GltfChannel> channels = [];
}
public sealed class GltfNode {
    public string name = "";
    public int parent = -1;
    public V t = V.Zero;
    public Q r = Q.Identity;
    public V s = V.One;
    public Matrix4x4 restLocal = Matrix4x4.Identity;
}

public sealed class PbrPart {
    public Mesh mesh = new();
    public uint[] table; // Packed header + per-vertex UVs + Albedo/ORM/Normal/Emissive RGBA8 maps (kind==4 GPU layout)
    public Vector4 baseColor = Vector4.One;
    public float roughness = 0.5f, metallic = 0f, clearcoat = 0f, emission = 0f;
    public int tw = 1, th = 1;
    public string name = "";
    // Optional skeletal skinning buffers (bind-pose space)
    public bool skinned;
    // The material is living skin, by its name: BodySkin, FaceSkin.
    public bool flesh;
    public int skinIndex = -1;
    public int nodeIndex = -1;
    public V[] restPos;
    public V[] restNorm;
    public V[] grown;        // where the skin lay when its hair was grown, once a brush has moved it
    public int reach = 4;    // how many joints a point can follow: 4, or 8 in the people of EIDOLON
    public ushort[] joints0; // reach per vertex
    public float[] weights0; // reach per vertex
    // Optional glTF morph targets (FACS facial expressions / blendshapes)
    public V[][] morphPos;
    public V[][] morphNorm;
    public float[] morphWeights;
    public string[] morphNames;
    public bool hasRest; // the model says where each point lies at rest, such as in an eye
    public int weave;    // what cloth, leather or rubber it is, 0 for none
    public float wear;   // how used it is, 0 to 1: scuffed leather, curled wool
    public uint[] far;   // fewer triangles over the same points, for someone far away
}

/// A garment: the net of points that is worked out, and how the drawn points hang on it.
public sealed class Net {
    public int part;
    public PbrPart points;        // places and weights of the net in the model's own pose
    public int[] tri;
    public Vector2[] flat;        // for each corner of a triangle, its place in the flat pattern
    public Fabric[] fabric;       // for each triangle
    public float[] hold, lift;
    public V[] loaded;            // where the net lay when the film was read, once a brush has moved it
    public float[] bind, share;   // three points of the net, their shares and the height above it
    public V[] skin, outward;     // for a game: the place on the body under each point, and the way out of it
}

/// A belt, a strap, a button: drawn points that hang on the net of a garment.
public sealed class Rider { public int part, net; public float[] bind, share; }

public sealed partial class GltfAsset {
    public List<Rider> riders = [];
    public List<Net> nets = [];
    /// The whole body, only to be felt by clothes. It is never drawn.
    public PbrPart under;
    public V[] underCore;
    public int[] underTri;
    public List<PbrPart> parts = [];
    public List<GltfSkin> skins = [];
    public List<GltfNode> nodes = [];
    public Dictionary<string, GltfAnim> anims = new(StringComparer.OrdinalIgnoreCase);
    public V boundsMin, boundsMax;
    public bool ownPaint;
    public V normOffset = V.Zero;
    public float normScale = 1f;
    public float height;
    public bool HasSkin => skins.Count > 0 && parts.Any(p => p.skinned);
    public float ClipDuration(string clipName) {
        if (!string.IsNullOrEmpty(clipName) && anims.TryGetValue(clipName, out var c) && c.duration > 1e-4f) return c.duration;
        foreach (var v in anims.Values) if (v.duration > 1e-4f) return v.duration;
        return 1.6f;
    }

    // Zero-allocation analytic 2-bone Foot/Ground Pitch Adaptation (keeps knees bent and feet planted on rolling decks).
    public void ApplyFootAdaptation(V[] scratchT, Q[] scratchR, float slopeXRad, float maxKneeFlex = 0.35f) {
        if (MathF.Abs(slopeXRad) < 0.002f) return;
        float flex = Math.Clamp(MathF.Abs(slopeXRad) * 1.4f, 0f, maxKneeFlex);
        for (int i = 0; i < nodes.Count; i++) {
            string nm = nodes[i].name;
            if (nm.Contains("Foot", StringComparison.OrdinalIgnoreCase) || nm.Contains("Ankle", StringComparison.OrdinalIgnoreCase)) {
                scratchR[i] = Q.Normalize(scratchR[i] * Q.CreateFromAxisAngle(V.UnitX, -slopeXRad * 0.7f));
            } else if (nm.Contains("Shin", StringComparison.OrdinalIgnoreCase) || nm.Contains("Knee", StringComparison.OrdinalIgnoreCase) || nm.Contains("Calf", StringComparison.OrdinalIgnoreCase)) {
                scratchR[i] = Q.Normalize(scratchR[i] * Q.CreateFromAxisAngle(V.UnitX, flex));
            } else if (nm.Contains("Pelvis", StringComparison.OrdinalIgnoreCase) || nm.Contains("Hips", StringComparison.OrdinalIgnoreCase)) {
                scratchT[i].Y -= flex * 0.14f;
            }
        }
    }

    // Thread-safe Dual Quaternion Skinning (DQS) — eliminates shoulder/elbow/knee volume collapse.
    static bool IsMuscleFlexorName(string nm) =>
        nm.Contains("ForeArm", StringComparison.OrdinalIgnoreCase) ||
        nm.Contains("Arm", StringComparison.OrdinalIgnoreCase) ||
        nm.Contains("Shin", StringComparison.OrdinalIgnoreCase) ||
        nm.Contains("Knee", StringComparison.OrdinalIgnoreCase) ||
        nm.Contains("Calf", StringComparison.OrdinalIgnoreCase) ||
        nm.Contains("Thigh", StringComparison.OrdinalIgnoreCase);
    static void MatrixToDualQuat(in Matrix4x4 m, out Q qr, out Q qd) {
        qr = Q.Normalize(Q.CreateFromRotationMatrix(m));
        // Translation part (M41, M42, M43): qd = 0.5 * (t, 0) * qr
        var qt = new Q(m.M41, m.M42, m.M43, 0f);
        qd = (qt * qr) * 0.5f;
    }
    /// The way out of a closed surface at each of its points. What is moved without it
    /// swells upward where the skin swells outward.
    static V[] Outward(V[] at, int[] tri) {
        var n = new V[at.Length];
        for (int k = 0; k < tri.Length; k += 3) {
            V w = V.Cross(at[tri[k+1]] - at[tri[k]], at[tri[k+2]] - at[tri[k]]);
            n[tri[k]] += w; n[tri[k+1]] += w; n[tri[k+2]] += w;
        }
        for (int i = 0; i < n.Length; i++) { float l = n[i].Length(); n[i] = l > 1e-12f ? n[i] / l : V.UnitY; }
        return n;
    }
    public void SkinInto(PbrPart part, Matrix4x4[] jointMats, Vtx[] dst, bool parallel = true, float[] morphOverride = null) {
        int nv = part.restPos.Length;
        float sc = normScale;
        V off = normOffset;
        var rp = part.restPos;
        var rn = part.restNorm;
        var mPos = part.morphPos;
        var mNorm = part.morphNorm;
        var mW = morphOverride ?? part.morphWeights;
        bool hasMorphs = mPos != null && mW != null;
        var j0 = part.joints0;
        var w0 = part.weights0;
        int nJ = jointMats.Length, reach = part.reach;
        var work = SkinArena.For(nJ);
        var dqReal = work.Real;
        var dqDual = work.Dual;
        var jointFlex = work.Flex;
        bool scaled = false;
        GltfSkin sk = (uint)part.skinIndex < (uint)skins.Count ? skins[part.skinIndex] : null;
        bool[] musFlags = sk?.isMuscleJoint;
        if (sk != null && musFlags == null) {
            var flags = new bool[sk.joints.Length];
            for (int j = 0; j < sk.joints.Length; j++) {
                int ni = sk.joints[j];
                flags[j] = (uint)ni < (uint)nodes.Count && IsMuscleFlexorName(nodes[ni].name);
            }
            sk.isMuscleJoint = musFlags = flags;
        }
        for (int j = 0; j < nJ; j++) {
            // DQ represents rigid transforms only. Keep scale animation and inverse-transpose normals.
            ref readonly var matrix = ref jointMats[j];
            if (HasScale(matrix)) scaled = true;
            MatrixToDualQuat(in matrix, out dqReal[j], out dqDual[j]);
            if (musFlags != null && j < musFlags.Length && musFlags[j]) {
                float angle = 2f * MathF.Acos(Math.Clamp(MathF.Abs(dqReal[j].W), 0f, 1f));
                jointFlex[j] = Math.Clamp((angle - 0.15f) / 1.85f, 0f, 1f);
            } else {
                jointFlex[j] = 0f;
            }
        }
        if (scaled) for (int j = 0; j < nJ; ++j)
            work.Normal[j] = Matrix4x4.Invert(jointMats[j], out var inv) ? Matrix4x4.Transpose(inv) : Matrix4x4.Identity;
        void SkinRange(int start, int end) {
            for (int i = start; i < end; i++) {
                int o = i * reach;
                V p = rp[i], n = rn[i];
                if (hasMorphs) {
                    for (int mt = 0; mt < mW.Length; mt++) {
                        float mw = mW[mt];
                        if (MathF.Abs(mw) <= 1e-4f) continue;
                        if (mPos[mt] != null) p += mPos[mt][i] * mw;
                        if (mNorm != null && mNorm[mt] != null) n += mNorm[mt][i] * mw;
                    }
                }
                if (scaled) {
                    V pos = default, norm = default;
                    float sum = 0;
                    for (int k = o; k < o+reach; k++) {
                        int j = j0[k];
                        float w = w0[k];
                        if (w <= 0 || j >= nJ) continue;
                        pos += w * V.Transform(p, jointMats[j]);
                        norm += w * V.TransformNormal(n, work.Normal[j]);
                        sum += w;
                    }
                    dst[i].p = ((sum > 0 ? pos / sum : p) - off) * sc;
                    dst[i].n = Mesh.Pack(norm.LengthSquared() > 1e-12f ? norm : n);
                    continue;
                }
                float rx = 0f, ry = 0f, rz = 0f, rw = 0f;
                float dx = 0f, dy = 0f, dz = 0f, dw = 0f;
                float wSum = 0f;
                float bulgeAccum = 0f;
                bool hasRef = false;
                Q refQ = default;
                for (int k = 0; k < reach; k++) {
                    float w = w0[o + k];
                    if (w <= 0.0001f) continue;
                    int ji = j0[o + k];
                    if ((uint)ji >= (uint)nJ) continue;
                    float jf = jointFlex[ji];
                    if (jf > 0f && w > 0.12f && w < 0.88f) {
                        // Bell-shaped Pose-Space Deformation (PSD) muscle bulge in flexor transition belly
                        float bell = MathF.Sin((w - 0.12f) / 0.76f * MathF.PI);
                        bulgeAccum += w * bell * jf;
                    }
                    Q qr = dqReal[ji];
                    Q qd = dqDual[ji];
                    if (!hasRef) { refQ = qr; hasRef = true; }
                    else if (Q.Dot(refQ, qr) < 0f) w = -w; // shortest-path antipodal sign alignment
                    rx += qr.X * w; ry += qr.Y * w; rz += qr.Z * w; rw += qr.W * w;
                    dx += qd.X * w; dy += qd.Y * w; dz += qd.Z * w; dw += qd.W * w;
                    wSum += MathF.Abs(w);
                }
                V sp, sn;
                float len = MathF.Sqrt(rx*rx + ry*ry + rz*rz + rw*rw);
                if (wSum < 0.0001f || len < 1e-6f) {
                    sp = p; sn = n;
                } else {
                    float inv = 1f / len;
                    Q br = new(rx * inv, ry * inv, rz * inv, rw * inv);
                    Q bd = new(dx * inv, dy * inv, dz * inv, dw * inv);
                    // Reconstruct translation: t = 2 * bd * conj(br)
                    var conj = new Q(-br.X, -br.Y, -br.Z, br.W);
                    var qt = (bd * conj) * 2f;
                    // Rotate position & normal by normalized unit quaternion br
                    V bvec = new(br.X, br.Y, br.Z);
                    V t1 = V.Cross(bvec, p) * 2f;
                    sp = p + t1 * br.W + V.Cross(bvec, t1) + new V(qt.X, qt.Y, qt.Z);
                    V n1 = V.Cross(bvec, n) * 2f;
                    sn = n + n1 * br.W + V.Cross(bvec, n1);
                }
                float nl = sn.Length();
                V unitN = nl > 1e-6f ? sn / nl : V.UnitY;
                if (bulgeAccum > 0f) {
                    sp += unitN * MathF.Min(0.014f, bulgeAccum * 0.012f);
                }
                dst[i].p = (sp - off) * sc;
                dst[i].n = Mesh.Pack(unitN);
            }
        }
        if (parallel && nv >= 4096) {
            const int chunk = 2048;
            int nChunks = (nv + chunk - 1) / chunk;
            Parallel.For(0, nChunks, ci => SkinRange(ci * chunk, Math.Min(nv, (ci + 1) * chunk)));
        } else {
            SkinRange(0, nv);
        }
    }

    // Header layout for kind == 4 (all uint32 offsets from table start):
    // [0] numVerts
    // [1] uvOffset (numVerts * 2 floats: u,v)
    // [2] albedoW, [3] albedoH, [4] albedoOffset (albedoW * albedoH uint32 RGBA8 sRGB)
    // [5] ormW,    [6] ormH,    [7] ormOffset    (G=roughness, B=metallic)
    // [8] normW,   [9] normH,   [10] normOffset  (tangent-space RGB normal)
    // [11] emiW,   [12] emiH,   [13] emiOffset   (emissive RGBA8 sRGB)
    // [14] hasFlags (bit0=albedo, bit1=orm, bit2=norm, bit3=emi), [15] spare
    public static uint[] PackPbrTable(
        Vector2[] uvs,
        (int w, int h, byte[] px)? albedo,
        (int w, int h, byte[] px)? orm,
        (int w, int h, byte[] px)? norm,
        (int w, int h, byte[] px)? emi)
    {
        int nv = uvs.Length;
        int uvOff = 16;
        int albOff = uvOff + nv * 2;
        int albLen = albedo is { } a ? a.w * a.h : 1;
        int ormOff = albOff + albLen;
        int ormLen = orm is { } o ? o.w * o.h : 1;
        int nrmOff = ormOff + ormLen;
        int nrmLen = norm is { } n ? n.w * n.h : 1;
        int emiOff = nrmOff + nrmLen;
        int emiLen = emi is { } e ? e.w * e.h : 1;

        var tab = new uint[emiOff + emiLen];
        tab[0] = (uint)nv;
        tab[1] = (uint)uvOff;
        uint flags = 0;

        for (int i = 0; i < nv; i++) {
            tab[uvOff + i * 2] = BitConverter.SingleToUInt32Bits(uvs[i].X);
            tab[uvOff + i * 2 + 1] = BitConverter.SingleToUInt32Bits(uvs[i].Y);
        }

        static void CopyRgba(uint[] dst, int off, (int w, int h, byte[] px)? img, uint fallback) {
            if (img is { } im) {
                var src = MemoryMarshal.Cast<byte, uint>(im.px.AsSpan(0, im.w * im.h * 4));
                src.CopyTo(dst.AsSpan(off));
            } else {
                dst[off] = fallback;
            }
        }

        tab[2] = (uint)(albedo?.w ?? 1); tab[3] = (uint)(albedo?.h ?? 1); tab[4] = (uint)albOff;
        if (albedo != null) flags |= 1;
        CopyRgba(tab, albOff, albedo, 0xFFFFFFFFu);

        tab[5] = (uint)(orm?.w ?? 1); tab[6] = (uint)(orm?.h ?? 1); tab[7] = (uint)ormOff;
        if (orm != null) flags |= 2;
        CopyRgba(tab, ormOff, orm, 0xFF00FFFFu); // R=1, G=1, B=0

        tab[8] = (uint)(norm?.w ?? 1); tab[9] = (uint)(norm?.h ?? 1); tab[10] = (uint)nrmOff;
        if (norm != null) flags |= 4;
        CopyRgba(tab, nrmOff, norm, 0xFFFF8080u); // (0.5, 0.5, 1.0)

        tab[11] = (uint)(emi?.w ?? 1); tab[12] = (uint)(emi?.h ?? 1); tab[13] = (uint)emiOff;
        if (emi != null) flags |= 8;
        CopyRgba(tab, emiOff, emi, 0xFF000000u);

        tab[14] = flags;
        return tab;
    }

    public static GltfAsset Load(string path, float targetHeight = 0f, bool body = false) {
        if (!File.Exists(path)) throw new FileNotFoundException("Asset not found: " + path);
        string ext = Path.GetExtension(path).ToLowerInvariant();
        string baseDir = Path.GetDirectoryName(Path.GetFullPath(path)) ?? ".";

        byte[] jsonBytes;
        byte[] binData = [];
        if (ext == ".glb") {
            var f = File.ReadAllBytes(path);
            if (f.Length < 20 || BinaryPrimitives.ReadUInt32LittleEndian(f) != 0x46546C67)
                throw new InvalidDataException(path + " is not a valid .glb file");
            int jl = BinaryPrimitives.ReadInt32LittleEndian(f.AsSpan(12));
            jsonBytes = f.AsSpan(20, jl).ToArray();
            int off = 20 + jl;
            while (off + 8 <= f.Length) {
                int cl = BinaryPrimitives.ReadInt32LittleEndian(f.AsSpan(off));
                uint ct = BinaryPrimitives.ReadUInt32LittleEndian(f.AsSpan(off + 4));
                if (ct == 0x004E4942) { // BIN
                    binData = f.AsSpan(off + 8, Math.Min(cl, f.Length - off - 8)).ToArray();
                    break;
                }
                off += 8 + cl;
            }
        } else if (ext == ".gltf") {
            jsonBytes = File.ReadAllBytes(path);
        } else {
            throw new InvalidDataException("Unsupported 3D asset format: " + ext + " (use .glb or .gltf)");
        }

        using var doc = JsonDocument.Parse(jsonBytes);
        var root = doc.RootElement;
        JsonElement[] Arr(string k) => root.TryGetProperty(k, out var e) ? e.EnumerateArray().ToArray() : [];
        static int IntOf(JsonElement e, string k, int d = -1) => e.TryGetProperty(k, out var x) ? x.GetInt32() : d;
        static float FltOf(JsonElement e, string k, float d = 0f) => e.TryGetProperty(k, out var x) ? x.GetSingle() : d;

        var buffers = Arr("buffers");
        var bufBytes = new byte[buffers.Length][];
        for (int i = 0; i < buffers.Length; i++) {
            if (buffers[i].TryGetProperty("uri", out var uriEl)) {
                string uri = uriEl.GetString() ?? "";
                if (uri.StartsWith("data:", StringComparison.OrdinalIgnoreCase)) {
                    int comma = uri.IndexOf(',');
                    bufBytes[i] = Convert.FromBase64String(uri[(comma + 1)..]);
                } else {
                    bufBytes[i] = File.ReadAllBytes(Path.Combine(baseDir, Uri.UnescapeDataString(uri)));
                }
            } else {
                bufBytes[i] = binData;
            }
        }

        var views = Arr("bufferViews");
        var accessors = Arr("accessors");
        var nodes = Arr("nodes");
        var meshes = Arr("meshes");
        var materials = Arr("materials");
        var textures = Arr("textures");
        var images = Arr("images");

        byte[] ReadView(int bvIdx, out int offset, out int length) {
            var vw = views[bvIdx];
            int bi = IntOf(vw, "buffer", 0);
            offset = IntOf(vw, "byteOffset", 0);
            length = IntOf(vw, "byteLength", 0);
            return bufBytes[bi];
        }

        float[] ReadAcc(int accIdx, out int per) {
            var e = accessors[accIdx];
            per = e.GetProperty("type").GetString() switch {
                "SCALAR" => 1, "VEC2" => 2, "VEC3" => 3, "VEC4" => 4, "MAT4" => 16,
                var t => throw new InvalidDataException("Unsupported accessor type: " + t)
            };
            int n = e.GetProperty("count").GetInt32();
            int ct = e.GetProperty("componentType").GetInt32();
            int sz = ct is 5120 or 5121 ? 1 : ct is 5122 or 5123 ? 2 : 4;
            var o = new float[n * per];
            void Sparse() {
                // Only some of the rows are written down, such as the few points a blink moves.
                if (!e.TryGetProperty("sparse", out var sp)) return;
                int many = sp.GetProperty("count").GetInt32();
                var si = sp.GetProperty("indices"); var sv = sp.GetProperty("values");
                if (ct != 5126) throw new InvalidDataException("Sparse accessors must hold floats");
                int it = si.GetProperty("componentType").GetInt32();
                var ids = ReadView(si.GetProperty("bufferView").GetInt32(), out int io, out _); io += IntOf(si, "byteOffset", 0);
                var vals = ReadView(sv.GetProperty("bufferView").GetInt32(), out int vo, out _); vo += IntOf(sv, "byteOffset", 0);
                for (int i = 0; i < many; i++) {
                    int row = it == 5125 ? (int)BinaryPrimitives.ReadUInt32LittleEndian(ids.AsSpan(io + 4*i)) : it == 5123 ? BinaryPrimitives.ReadUInt16LittleEndian(ids.AsSpan(io + 2*i)) : ids[io + i];
                    for (int k = 0; k < o.Length / n; k++) o[row * (o.Length / n) + k] = BinaryPrimitives.ReadSingleLittleEndian(vals.AsSpan(vo + 4 * (i * (o.Length / n) + k)));
                }
            }
            if (!e.TryGetProperty("bufferView", out var bvEl)) { Sparse(); return o; }
            int bvIdx = bvEl.GetInt32();
            var data = ReadView(bvIdx, out int vOff, out _);
            int at = vOff + IntOf(e, "byteOffset", 0);
            int stride = IntOf(views[bvIdx], "byteStride", sz * per);
            bool nm = e.TryGetProperty("normalized", out var no) && no.GetBoolean();
            int pr = per;
            for (int i = 0; i < n; i++) {
                for (int k = 0; k < pr; k++) {
                    var s = data.AsSpan(at + i * stride + k * sz);
                    o[i * pr + k] = ct switch {
                        5126 => BinaryPrimitives.ReadSingleLittleEndian(s),
                        5125 => BinaryPrimitives.ReadUInt32LittleEndian(s),
                        5123 => BinaryPrimitives.ReadUInt16LittleEndian(s) / (nm ? 65535f : 1f),
                        5121 => s[0] / (nm ? 255f : 1f),
                        5122 => BinaryPrimitives.ReadInt16LittleEndian(s) / (nm ? 32767f : 1f),
                        _ => (sbyte)s[0] / (nm ? 127f : 1f)
                    };
                }
            }
            Sparse();
            return o;
        }

        int[] ReadIdx(int accIdx) {
            var e = accessors[accIdx];
            int n = e.GetProperty("count").GetInt32();
            int ct = e.GetProperty("componentType").GetInt32();
            var data = ReadView(e.GetProperty("bufferView").GetInt32(), out int vOff, out _);
            int at = vOff + IntOf(e, "byteOffset", 0);
            var o = new int[n];
            for (int i = 0; i < n; i++) {
                o[i] = ct == 5125 ? (int)BinaryPrimitives.ReadUInt32LittleEndian(data.AsSpan(at + i * 4))
                     : ct == 5123 ? BinaryPrimitives.ReadUInt16LittleEndian(data.AsSpan(at + i * 2))
                     : data[at + i];
            }
            return o;
        }

        var imgCache = new Dictionary<int, (int w, int h, byte[] px)>();
        (int w, int h, byte[] px)? LoadTex(JsonElement matEl, string parentKey, string texKey) {
            JsonElement target = matEl;
            if (parentKey != null) {
                if (!matEl.TryGetProperty(parentKey, out target)) return null;
            }
            if (!target.TryGetProperty(texKey, out var tiEl)) return null;
            int ti = IntOf(tiEl, "index", -1);
            if (ti < 0 || ti >= textures.Length) return null;
            int ii = IntOf(textures[ti], "source", -1);
            if (ii < 0 || ii >= images.Length) return null;
            if (imgCache.TryGetValue(ii, out var cached)) return cached;
            var im = images[ii];
            byte[] raw;
            if (im.TryGetProperty("bufferView", out var bvEl)) {
                var src = ReadView(bvEl.GetInt32(), out int off, out int len);
                raw = src.AsSpan(off, len).ToArray();
            } else if (im.TryGetProperty("uri", out var uEl)) {
                string uri = uEl.GetString() ?? "";
                if (uri.StartsWith("data:", StringComparison.OrdinalIgnoreCase)) {
                    int comma = uri.IndexOf(',');
                    raw = Convert.FromBase64String(uri[(comma + 1)..]);
                } else {
                    raw = File.ReadAllBytes(Path.Combine(baseDir, Uri.UnescapeDataString(uri)));
                }
            } else return null;
            var decoded = DecodeImage(raw);
            imgCache[ii] = decoded;
            return decoded;
        }

        Matrix4x4 Local(JsonElement e) {
            float[] FArr(string k, float[] d) => e.TryGetProperty(k, out var x) ? x.EnumerateArray().Select(q => q.GetSingle()).ToArray() : d;
            if (e.TryGetProperty("matrix", out _)) {
                var q = FArr("matrix", null);
                return new(q[0],q[1],q[2],q[3],q[4],q[5],q[6],q[7],q[8],q[9],q[10],q[11],q[12],q[13],q[14],q[15]);
            }
            var t = FArr("translation", [0,0,0]);
            var r = FArr("rotation", [0,0,0,1]);
            var s = FArr("scale", [1,1,1]);
            return Matrix4x4.CreateScale(s[0],s[1],s[2])
                 * Matrix4x4.CreateFromQuaternion(new Q(r[0],r[1],r[2],r[3]))
                 * Matrix4x4.CreateTranslation(t[0],t[1],t[2]);
        }

        var parent = Enumerable.Repeat(-1, nodes.Length).ToArray();
        for (int i = 0; i < nodes.Length; i++)
            if (nodes[i].TryGetProperty("children", out var ch))
                foreach (var c in ch.EnumerateArray()) parent[c.GetInt32()] = i;

        Matrix4x4 World(int i) {
            var M = Local(nodes[i]);
            for (int k = parent[i]; k >= 0; k = parent[k]) M *= Local(nodes[k]);
            return M;
        }

        var asset = new GltfAsset { boundsMin = new(1e9f), boundsMax = new(-1e9f) };
        // Parse node hierarchy (TRS) for skeletal animations
        for (int i = 0; i < nodes.Length; i++) {
            var ne = nodes[i];
            var gn = new GltfNode {
                name = ne.TryGetProperty("name", out var nEl) ? nEl.GetString() ?? "" : "",
                parent = parent[i],
                restLocal = Local(ne)
            };
            if (ne.TryGetProperty("translation", out var te)) {
                var a = te.EnumerateArray().Select(q => q.GetSingle()).ToArray();
                gn.t = new V(a[0], a[1], a[2]);
            }
            if (ne.TryGetProperty("rotation", out var re)) {
                var a = re.EnumerateArray().Select(q => q.GetSingle()).ToArray();
                gn.r = Q.Normalize(new Q(a[0], a[1], a[2], a[3]));
            }
            if (ne.TryGetProperty("scale", out var se)) {
                var a = se.EnumerateArray().Select(q => q.GetSingle()).ToArray();
                gn.s = new V(a[0], a[1], a[2]);
            }
            if (ne.TryGetProperty("matrix", out _) && !Matrix4x4.Decompose(gn.restLocal, out gn.s, out gn.r, out gn.t))
                throw new InvalidDataException("Node matrix cannot be decomposed");
            asset.nodes.Add(gn);
        }
        // Parse glTF skins
        foreach (var skEl in Arr("skins")) {
            var skin = new GltfSkin();
            skin.joints = skEl.TryGetProperty("joints", out var je) ? je.EnumerateArray().Select(x => x.GetInt32()).ToArray() : [];
            skin.invBind = new Matrix4x4[skin.joints.Length];
            if (skEl.TryGetProperty("inverseBindMatrices", out var ibmEl)) {
                var fa = ReadAcc(ibmEl.GetInt32(), out _);
                for (int j = 0; j < skin.joints.Length; j++) {
                    int o = j * 16;
                    skin.invBind[j] = new Matrix4x4(
                        fa[o+0], fa[o+1], fa[o+2], fa[o+3],
                        fa[o+4], fa[o+5], fa[o+6], fa[o+7],
                        fa[o+8], fa[o+9], fa[o+10], fa[o+11],
                        fa[o+12], fa[o+13], fa[o+14], fa[o+15]);
                }
            } else {
                for (int j = 0; j < skin.invBind.Length; j++) skin.invBind[j] = Matrix4x4.Identity;
            }
            asset.skins.Add(skin);
        }
        // Parse glTF animations
        int animIdx = 0;
        foreach (var anEl in Arr("animations")) {
            var anim = new GltfAnim {
                name = anEl.TryGetProperty("name", out var nm) ? (nm.GetString() ?? $"clip{animIdx}") : $"clip{animIdx}"
            };
            animIdx++;
            var samplers = anEl.TryGetProperty("samplers", out var smEl) ? smEl.EnumerateArray().ToArray() : [];
            if (anEl.TryGetProperty("channels", out var chEl)) {
                foreach (var c in chEl.EnumerateArray()) {
                    if (!c.TryGetProperty("target", out var tg) || !tg.TryGetProperty("node", out var nd)) continue;
                    int si = IntOf(c, "sampler", -1);
                    if ((uint)si >= (uint)samplers.Length) continue;
                    var sp = samplers[si];
                    string pstr = tg.GetProperty("path").GetString() ?? "";
                    int pathCode = pstr == "translation" ? 0 : pstr == "rotation" ? 1 : pstr == "scale" ? 2 : pstr == "weights" ? 3 : -1;
                    if (pathCode < 0) continue;
                    var times = ReadAcc(sp.GetProperty("input").GetInt32(), out _);
                    var vals = ReadAcc(sp.GetProperty("output").GetInt32(), out _);
                    string mode = sp.TryGetProperty("interpolation", out var ie) ? ie.GetString() : "LINEAR";
                    if (mode is not ("LINEAR" or "STEP" or "CUBICSPLINE"))
                        throw new InvalidDataException("Unknown animation interpolation: " + mode);
                    var ch = new GltfChannel { node = nd.GetInt32(), path = pathCode, step = mode == "STEP",
                        cubic = mode == "CUBICSPLINE", times = times, values = vals };
                    ValidateChannel(ch);
                    if (times.Length > 0 && times[^1] > anim.duration) anim.duration = times[^1];
                    anim.channels.Add(ch);
                }
            }
            asset.anims[anim.name] = anim;
        }

        for (int i = 0; i < nodes.Length; i++) {
            int mi = IntOf(nodes[i], "mesh", -1);
            if (mi < 0) continue;
            int nodeSkin = IntOf(nodes[i], "skin", -1);
            var M = nodeSkin >= 0 ? Matrix4x4.Identity : World(i);
            foreach (var pr in meshes[mi].GetProperty("primitives").EnumerateArray()) {
                var attrs = pr.GetProperty("attributes");
                if (!attrs.TryGetProperty("POSITION", out var posEl)) continue;
                var posArr = ReadAcc(posEl.GetInt32(), out _);
                int n = posArr.Length / 3;
                var nrmArr = attrs.TryGetProperty("NORMAL", out var nrmEl) ? ReadAcc(nrmEl.GetInt32(), out _) : null;
                var uvArr = attrs.TryGetProperty("TEXCOORD_0", out var uvEl) ? ReadAcc(uvEl.GetInt32(), out _) : null;
                var jntArr = nodeSkin >= 0 && attrs.TryGetProperty("JOINTS_0", out var jnEl) ? ReadAcc(jnEl.GetInt32(), out _) : null;
                var wgtArr = nodeSkin >= 0 && attrs.TryGetProperty("WEIGHTS_0", out var wgEl) ? ReadAcc(wgEl.GetInt32(), out _) : null;
                // A second set of four joints. Without it a point would lose its fifth joint and the skin could tear.
                var jntMore = jntArr != null && attrs.TryGetProperty("JOINTS_1", out var j1El) ? ReadAcc(j1El.GetInt32(), out _) : null;
                var wgtMore = wgtArr != null && attrs.TryGetProperty("WEIGHTS_1", out var w1El) ? ReadAcc(w1El.GetInt32(), out _) : null;
                int reach = jntMore != null && wgtMore != null ? 8 : 4;
                var uvs = new Vector2[n];
                var mesh = new Mesh();
                bool hasSkin = nodeSkin >= 0 && jntArr != null && wgtArr != null && nodeSkin < asset.skins.Count;
                var restP = hasSkin ? new V[n] : null;
                var restN = hasSkin ? new V[n] : null;
                var j0 = hasSkin ? new ushort[n * reach] : null;
                var w0 = hasSkin ? new float[n * reach] : null;
                for (int k = 0; k < n; k++) {
                    var lp = new V(posArr[k*3], posArr[k*3+1], posArr[k*3+2]);
                    var ln = nrmArr != null ? new V(nrmArr[k*3], nrmArr[k*3+1], nrmArr[k*3+2]) : V.UnitY;
                    var wp = V.Transform(lp, M);
                    var wn = V.Normalize(V.TransformNormal(ln, M));
                    mesh.Add(wp, wn);
                    if (hasSkin) {
                        restP[k] = lp;
                        restN[k] = wn;
                        for (int c = 0; c < reach; c++) {
                            int at = k*4 + c%4;
                            j0[k*reach + c] = (ushort)Math.Clamp((int)(c < 4 ? jntArr : jntMore)[at], 0, 65535);
                            w0[k*reach + c] = (c < 4 ? wgtArr : wgtMore)[at];
                        }
                    }
                    asset.boundsMin = V.Min(asset.boundsMin, wp);
                    asset.boundsMax = V.Max(asset.boundsMax, wp);
                    uvs[k] = uvArr != null ? new Vector2(uvArr[k*2], uvArr[k*2+1]) : default;
                }
                int mt = IntOf(pr, "material", -1);
                var part = new PbrPart {
                    mesh = mesh, skinned = hasSkin, skinIndex = hasSkin ? nodeSkin : -1, nodeIndex = i,
                    restPos = restP, restNorm = restN, reach = reach, joints0 = j0, weights0 = w0
                };
                if (pr.TryGetProperty("targets", out var tgEl) && tgEl.ValueKind == JsonValueKind.Array) {
                    int tc = tgEl.GetArrayLength();
                    if (tc > 0) {
                        part.morphPos = new V[tc][];
                        part.morphNorm = new V[tc][];
                        part.morphWeights = new float[tc];
                        if ((nodes[i].TryGetProperty("weights", out var dwEl) || meshes[mi].TryGetProperty("weights", out dwEl)) && dwEl.ValueKind == JsonValueKind.Array) {
                            int wi = 0;
                            foreach (var wv in dwEl.EnumerateArray()) { if (wi < tc) part.morphWeights[wi++] = wv.GetSingle(); }
                        }
                        int ti = 0;
                        foreach (var trg in tgEl.EnumerateArray()) {
                            if (trg.TryGetProperty("POSITION", out var tpEl)) {
                                var ta = ReadAcc(tpEl.GetInt32(), out _);
                                var dp = new V[n];
                                for (int k = 0; k < n && k*3+2 < ta.Length; k++) dp[k] = new V(ta[k*3], ta[k*3+1], ta[k*3+2]);
                                part.morphPos[ti] = dp;
                            }
                            if (trg.TryGetProperty("NORMAL", out var tnEl)) {
                                var ta = ReadAcc(tnEl.GetInt32(), out _);
                                var dn = new V[n];
                                for (int k = 0; k < n && k*3+2 < ta.Length; k++) dn[k] = new V(ta[k*3], ta[k*3+1], ta[k*3+2]);
                                part.morphNorm[ti] = dn;
                            }
                            ti++;
                        }
                    }
                }
                (int w, int h, byte[] px)? alb = null, orm = null, nrm = null, emi = null;
                if (mt >= 0 && mt < materials.Length) {
                    var me = materials[mt];
                    part.name = me.TryGetProperty("name", out var mn) ? mn.GetString() ?? "" : "";
                    part.flesh = part.name.Contains("skin", StringComparison.OrdinalIgnoreCase);
                    if (me.TryGetProperty("extras", out var wv) && wv.ValueKind == JsonValueKind.Object) { part.weave = IntOf(wv, "weave", 0); part.wear = wv.TryGetProperty("wear", out var used) && used.ValueKind == JsonValueKind.Number ? Math.Clamp(used.GetSingle(), 0f, 1f) : 0f; }
                    if (me.TryGetProperty("pbrMetallicRoughness", out var pbr)) {
                        if (pbr.TryGetProperty("baseColorFactor", out var cf)) {
                            var c = cf.EnumerateArray().Select(x => x.GetSingle()).ToArray();
                            part.baseColor = new(c[0], c[1], c[2], c[3]);
                        }
                        part.roughness = FltOf(pbr, "roughnessFactor", 1f);
                        part.metallic = FltOf(pbr, "metallicFactor", 0f);
                    }
                    if (me.TryGetProperty("emissiveFactor", out var ef)) {
                        var c = ef.EnumerateArray().Select(x => x.GetSingle()).ToArray();
                        part.emission = MathF.Max(c[0], MathF.Max(c[1], c[2]));
                    }
                    alb = LoadTex(me, "pbrMetallicRoughness", "baseColorTexture");
                    orm = LoadTex(me, "pbrMetallicRoughness", "metallicRoughnessTexture");
                    nrm = LoadTex(me, null, "normalTexture");
                    emi = LoadTex(me, null, "emissiveTexture");
                }
                uint attr = Mesh.Attr(Mat.Model, 1f, 0);
                if (pr.TryGetProperty("indices", out var ixEl)) {
                    var idx = ReadIdx(ixEl.GetInt32());
                    for (int t = 0; t + 2 < idx.Length; t += 3) mesh.Tri(idx[t], idx[t+1], idx[t+2], attr);
                } else {
                    for (int t = 0; t + 2 < n; t += 3) mesh.Tri(t, t+1, t+2, attr);
                }
                part.tw = alb?.w ?? 1;
                part.th = alb?.h ?? 1;
                part.table = PackPbrTable(uvs, alb, orm, nrm, emi);
                if (meshes[mi].TryGetProperty("extras", out var exEl) && exEl.ValueKind == JsonValueKind.Object && exEl.TryGetProperty("targetNames", out var tnames))
                    part.morphNames = tnames.EnumerateArray().Select(x => x.GetString() ?? "").ToArray();
                part.hasRest = attrs.TryGetProperty("_REST", out _);
                if (body && (part.flesh || part.hasRest)) {
                    // Where each point lies at rest, and which kind of skin it is, so that
                    // pores and colour stay on the skin while the body moves.
                    float[] Extra(string k, out int per) { per = 0; return attrs.TryGetProperty(k, out var el) ? ReadAcc(el.GetInt32(), out per) : null; }
                    var still = Extra("_REST", out _);
                    var kinds = new[] { Extra("_REGION0", out int p0), Extra("_REGION1", out int p1) };
                    int at = part.table.Length;
                    var big = new uint[at + n * 5];
                    part.table.CopyTo(big, 0);
                    big[14] |= 16; big[15] = (uint)at;
                    for (int k = 0; k < n; k++) {
                        for (int c = 0; c < 3; c++) big[at + k * 5 + c] = BitConverter.SingleToUInt32Bits(still != null ? still[k * 3 + c] : posArr[k * 3 + c]);
                        for (int b = 0; b < 2; b++) {
                            int per = b == 0 ? p0 : p1; uint word = 0;
                            for (int c = 0; c < per && c < 4; c++) word |= (uint)Math.Clamp((int)MathF.Round(kinds[b][k * per + c] * 255f), 0, 255) << 8 * c;
                            big[at + k * 5 + 3 + b] = word;
                        }
                    }
                    // Colours traced from pictures, as a map around the head: bit 5. The places of
                    // the roughness map, which skin does not use, say how the map lies.
                    if (emi != null && exEl.ValueKind == JsonValueKind.Object && exEl.TryGetProperty("tint", out var te)) {
                        big[14] |= 32; big[5] = BitConverter.SingleToUInt32Bits(FltOf(te, "axis")); big[6] = BitConverter.SingleToUInt32Bits(FltOf(te, "low")); big[7] = BitConverter.SingleToUInt32Bits(FltOf(te, "tall")); big[8] = BitConverter.SingleToUInt32Bits(FltOf(te, "turn"));
                    }
                    part.table = big;
                }
                if (body && exEl.ValueKind == JsonValueKind.Object && exEl.TryGetProperty("cloth", out var ce)) {
                    V[] Places(string k) { var a = ReadAcc(ce.GetProperty(k).GetInt32(), out _); return Enumerable.Range(0, a.Length / 3).Select(o => new V(a[3*o], a[3*o+1], a[3*o+2])).ToArray(); }
                    float[] Numbers(string k) => ReadAcc(ce.GetProperty(k).GetInt32(), out _);
                    var net = new Net { part = asset.parts.Count, tri = ReadIdx(ce.GetProperty("indices").GetInt32()).Select(x => (int)x).ToArray(), hold = Numbers("hold"), lift = ce.TryGetProperty("lift", out _) ? Numbers("lift") : null,
                        bind = ReadAcc(attrs.GetProperty("_BIND").GetInt32(), out _), share = ReadAcc(attrs.GetProperty("_SHARE").GetInt32(), out _) };
                    var at = Places("points");
                    net.points = new PbrPart { skinned = true, skinIndex = nodeSkin, nodeIndex = i, restPos = at, restNorm = Outward(at, net.tri),
                        joints0 = Numbers("joints").Select(x => (ushort)x).ToArray(), weights0 = Numbers("weights") };
                    net.points.reach = net.points.joints0.Length / at.Length;
                    var fl = Numbers("flat"); net.flat = Enumerable.Range(0, fl.Length / 2).Select(o => new Vector2(fl[2*o], fl[2*o+1])).ToArray();
                    net.fabric = new Fabric[net.tri.Length / 3]; int done = 0;
                    foreach (var fe in ce.GetProperty("fabric").EnumerateArray()) {
                        var fab = new Fabric(FltOf(fe,"weight"), FltOf(fe,"warp"), FltOf(fe,"weft"), FltOf(fe,"shear"), FltOf(fe,"bend"), FltOf(fe,"rub"), FltOf(fe,"lift"));
                        for (int c = IntOf(fe, "count", 0); c > 0; c--) net.fabric[done++] = fab;
                    }
                    if (done != net.fabric.Length || net.flat.Length != net.tri.Length) throw new InvalidDataException(path + " has a garment whose pattern does not fit its net");
                    if (ce.TryGetProperty("skin", out _)) (net.skin, net.outward) = (Places("skin"), Places("out"));
                    asset.nets.Add(net);
                }
                if (body && exEl.ValueKind == JsonValueKind.Object && exEl.TryGetProperty("ride", out var re))
                    asset.riders.Add(new Rider { part = asset.parts.Count, net = re.GetInt32(), bind = ReadAcc(attrs.GetProperty("_BIND").GetInt32(), out _), share = ReadAcc(attrs.GetProperty("_SHARE").GetInt32(), out _) });
                if (pr.TryGetProperty("extras", out var px) && px.ValueKind == JsonValueKind.Object && px.TryGetProperty("far", out var fa))
                    part.far = ReadIdx(fa.GetInt32()).Select(x => (uint)x).ToArray();
                asset.parts.Add(part);
            }
        }
        if (body && root.TryGetProperty("extras", out var ux) && ux.ValueKind == JsonValueKind.Object && ux.TryGetProperty("under", out var ue)) {
            V[] Places(string k) { var a = ReadAcc(ue.GetProperty(k).GetInt32(), out _); return Enumerable.Range(0, a.Length / 3).Select(o => new V(a[3*o], a[3*o+1], a[3*o+2])).ToArray(); }
            var at = Places("points");
            asset.under = new PbrPart { skinned = true, skinIndex = 0, restPos = at, restNorm = new V[at.Length], mesh = new Mesh(),
                joints0 = ReadAcc(ue.GetProperty("joints").GetInt32(), out _).Select(x => (ushort)x).ToArray(), weights0 = ReadAcc(ue.GetProperty("weights").GetInt32(), out _) };
            asset.under.reach = asset.under.joints0.Length / at.Length;
            asset.underCore = Places("core");
            asset.underTri = ReadIdx(ue.GetProperty("indices").GetInt32()).Select(x => (int)x).ToArray();
            asset.under.restNorm = Outward(at, asset.underTri);
        }
        if (asset.parts.Count == 0) throw new InvalidDataException(path + " contains no mesh geometry");
        // A person without a body under the clothes still says how tall they stand.
        if (body && root.TryGetProperty("extras", out var rx) && rx.ValueKind == JsonValueKind.Object && rx.TryGetProperty("standing", out var st)) {
            // Shoes lift them off the ground.
            // A body built in the film keeps the paints of the film.
            asset.ownPaint = rx.TryGetProperty("creature", out var made) && made.ValueKind == JsonValueKind.True;
            float sole = FltOf(rx, "sole");
            asset.boundsMin = new V(0, -sole, 0);
            asset.boundsMax = new V(0, st.GetSingle() - sole, 0);
        }
        float h0 = asset.boundsMax.Y - asset.boundsMin.Y;
        float s0 = targetHeight > 0 && h0 > 1e-5f ? targetHeight / h0 : 1f;
        var mid = new V((asset.boundsMin.X + asset.boundsMax.X) * 0.5f, asset.boundsMin.Y, (asset.boundsMin.Z + asset.boundsMax.Z) * 0.5f);
        asset.normOffset = mid;
        asset.normScale = s0;
        if (targetHeight > 0) {
            foreach (var p in asset.parts) {
                for (int k = 0; k < p.mesh.nv; k++) p.mesh.v[k].p = (p.mesh.v[k].p - mid) * s0;
                p.mesh.lo = (p.mesh.lo - mid) * s0;
                p.mesh.hi = (p.mesh.hi - mid) * s0;
            }
            asset.boundsMin = (asset.boundsMin - mid) * s0;
            asset.boundsMax = (asset.boundsMax - mid) * s0;
        }
        asset.height = asset.boundsMax.Y - asset.boundsMin.Y;
        return asset;
    }

    // Loads PNG/JPEG/BMP/TIFF -> RGBA8 via Windows Imaging Component (WIC) with zero extra dependencies.
    public static (int w, int h, byte[] px) DecodeImage(byte[] bytes) => DecodeWithWic(bytes);

    // Loads a Radiance RGBE (.hdr) equirectangular environment into half-float CHW planar array for Renderer.SetHorizon.
    public static Half[] LoadHdr(string path) {
        var bytes = File.ReadAllBytes(path);
        int p = 0;
        while (p < bytes.Length) {
            int nl = Array.IndexOf(bytes, (byte)'\n', p);
            if (nl < 0) throw new InvalidDataException("Invalid HDR header");
            string line = System.Text.Encoding.ASCII.GetString(bytes, p, nl - p).TrimEnd('\r');
            p = nl + 1;
            if (line.Length == 0) break;
        }
        int nl2 = Array.IndexOf(bytes, (byte)'\n', p);
        string resLine = System.Text.Encoding.ASCII.GetString(bytes, p, nl2 - p).Trim();
        p = nl2 + 1;
        var toks = resLine.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        int H = int.Parse(toks[1]), W = int.Parse(toks[3]);
        var rgbe = new byte[W * H * 4];
        var scan = new byte[W * 4];
        for (int y = 0; y < H; y++) {
            if (W < 8 || W > 0x7fff || bytes[p] != 2 || bytes[p+1] != 2 || ((bytes[p+2] << 8) | bytes[p+3]) != W) {
                Array.Copy(bytes, p, rgbe, y * W * 4, W * 4);
                p += W * 4;
                continue;
            }
            p += 4;
            for (int c = 0; c < 4; c++) {
                int x = 0;
                while (x < W) {
                    int b = bytes[p++];
                    if (b > 128) {
                        int count = b - 128;
                        byte val = bytes[p++];
                        for (int k = 0; k < count && x < W; k++) scan[x++ * 4 + c] = val;
                    } else {
                        for (int k = 0; k < b && x < W; k++) scan[x++ * 4 + c] = bytes[p++];
                    }
                }
            }
            Array.Copy(scan, 0, rgbe, y * W * 4, W * 4);
        }
        // Resample upper hemisphere into 2048x512 CHW Half[] (matching Renderer.SetHorizon)
        const int TW = 2048, TH = 512;
        var outH = new Half[3 * TW * TH];
        for (int ty = 0; ty < TH; ty++) {
            int sy = Math.Clamp((int)((ty + 0.5f) / TH * (H * 0.5f)), 0, H - 1);
            for (int tx = 0; tx < TW; tx++) {
                int sx = Math.Clamp((int)((tx + 0.5f) / TW * W), 0, W - 1);
                int si = (sy * W + sx) * 4;
                int e = rgbe[si + 3];
                float scale = e == 0 ? 0f : MathF.ScaleB(1f / 256f, e - 128);
                int di = ty * TW + tx;
                outH[di] = (Half)(rgbe[si + 1] * scale);              // G
                outH[di + TW * TH] = (Half)(rgbe[si + 2] * scale);    // B
                outH[di + 2 * TW * TH] = (Half)(rgbe[si + 0] * scale);// R
            }
        }
        return outH;
    }

    // Minimal Windows Imaging Component (WIC) JPEG/PNG/BMP/TIFF -> RGBA8 decoder.
    static readonly Guid CLSID_WICImagingFactory = new("cacaf262-9370-4615-a13b-9f5539da4c0a");
    static readonly Guid IID_IWICImagingFactory = new("ec5ec8a9-c395-4314-9c77-54d7a935ff70");
    static readonly Guid GUID_WICPixelFormat32bppRGBA = new("f5c7ad2d-6a8d-43dd-a7a8-a29935261ae9");

    [DllImport("ole32.dll")] static extern int CoInitializeEx(nint reserved, uint coInit);
    [DllImport("ole32.dll")] static extern int CoCreateInstance(in Guid rclsid, nint pUnkOuter, uint dwClsContext, in Guid riid, out nint ppv);
    [DllImport("shlwapi.dll")] static extern nint SHCreateMemStream(byte[] pInit, uint cbInit);

    static unsafe (int w, int h, byte[] px) DecodeWithWic(byte[] bytes) {
        CoInitializeEx(0, 0);
        int hr = CoCreateInstance(CLSID_WICImagingFactory, 0, 1, IID_IWICImagingFactory, out nint factory);
        if (hr < 0 || factory == 0) throw new InvalidOperationException("WIC unavailable (hr=" + hr + ")");
        nint stream = SHCreateMemStream(bytes, (uint)bytes.Length);
        if (stream == 0) throw new InvalidOperationException("Failed to create memory stream for image");
        try {
            // IWICImagingFactory::CreateDecoderFromStream (vtable slot 4)
            var fvt = *(nint**)factory;
            var createDec = (delegate* unmanaged[Stdcall]<nint, nint, nint, uint, out nint, int>)fvt[4];
            hr = createDec(factory, stream, 0, 0, out nint decoder);
            if (hr < 0) throw new InvalidDataException("WIC could not decode image (hr=" + hr + ")");
            try {
                // IWICBitmapDecoder::GetFrame (vtable slot 13)
                var dvt = *(nint**)decoder;
                var getFrame = (delegate* unmanaged[Stdcall]<nint, uint, out nint, int>)dvt[13];
                hr = getFrame(decoder, 0, out nint frame);
                if (hr < 0) throw new InvalidDataException("WIC GetFrame failed");
                try {
                    // IWICImagingFactory::CreateFormatConverter (vtable slot 10)
                    var createConv = (delegate* unmanaged[Stdcall]<nint, out nint, int>)fvt[10];
                    hr = createConv(factory, out nint conv);
                    if (hr < 0) throw new InvalidDataException("WIC CreateFormatConverter failed");
                    try {
                        // IWICFormatConverter::Initialize (vtable slot 8)
                        var cvt = *(nint**)conv;
                        Guid fmt = GUID_WICPixelFormat32bppRGBA;
                        var init = (delegate* unmanaged[Stdcall]<nint, nint, in Guid, uint, nint, double, uint, int>)cvt[8];
                        hr = init(conv, frame, fmt, 0, 0, 0.0, 0);
                        if (hr < 0) throw new InvalidDataException("WIC Initialize converter failed");
                        // IWICBitmapSource::GetSize (vtable slot 3)
                        var getSize = (delegate* unmanaged[Stdcall]<nint, out uint, out uint, int>)cvt[3];
                        getSize(conv, out uint w, out uint h);
                        uint stride = w * 4;
                        var px = new byte[stride * h];
                        // IWICBitmapSource::CopyPixels (vtable slot 7)
                        var copyPx = (delegate* unmanaged[Stdcall]<nint, nint, uint, uint, byte*, int>)cvt[7];
                        fixed (byte* p = px) {
                            hr = copyPx(conv, 0, stride, (uint)px.Length, p);
                        }
                        if (hr < 0) throw new InvalidDataException("WIC CopyPixels failed");
                        return ((int)w, (int)h, px);
                    } finally { ReleaseCom(conv); }
                } finally { ReleaseCom(frame); }
            } finally { ReleaseCom(decoder); }
        } finally { ReleaseCom(stream); ReleaseCom(factory); }
    }

    static unsafe void ReleaseCom(nint p) {
        if (p == 0) return;
        var vt = *(nint**)p;
        var rel = (delegate* unmanaged[Stdcall]<nint, uint>)vt[2];
        rel(p);
    }
}

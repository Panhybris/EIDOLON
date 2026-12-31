// Meshes and noise. All detail is computed from integer hashes, so the same seed always builds the same stone.
using System.Numerics; using System.Runtime.CompilerServices; using V = System.Numerics.Vector3;
namespace EidolonFilm;
public enum Mat : uint { Paving, Wall, Cloth, Steel, Leather, Brass, Pigment, Flame, Wood, Plain, Iron, Hair, Wool, Window, Water, Screen, Shell, Model }
public struct Vtx { public V p; public uint n; }
public class Mesh {
    public Vtx[] v = new Vtx[1024]; public uint[] ix = new uint[3072], at = new uint[1024]; public int nv, nt; public V lo = new(1e9f), hi = new(-1e9f);
    public int Add(V p, V n = default) { if (nv == v.Length) Array.Resize(ref v, nv * 2); v[nv] = new Vtx { p = p, n = Pack(n) }; lo = V.Min(lo, p); hi = V.Max(hi, p); return nv++; }
    public void Tri(int a, int b, int c, uint attr) { if (nt == at.Length) { Array.Resize(ref at, nt * 2); Array.Resize(ref ix, nt * 6); } ix[nt * 3] = (uint)a; ix[nt * 3 + 1] = (uint)b; ix[nt * 3 + 2] = (uint)c; at[nt++] = attr; }
    public void Quad(int a, int b, int c, int d, uint attr) { Tri(a, b, c, attr); Tri(a, c, d, attr); }
    public void Quad(V a, V b, V c, V d, uint attr) => Quad(Add(a), Add(b), Add(c), Add(d), attr);
    public void Tri(V a, V b, V c, uint attr) => Tri(Add(a), Add(b), Add(c), attr);
    public static uint Attr(Mat m, float tint, uint seed) => (uint)m << 27 | (uint)Math.Clamp((int)(tint * 100), 0, 255) << 19 | seed & 0x7ffff;
    public static uint Pack(V n) { float l = MathF.Abs(n.X) + MathF.Abs(n.Y) + MathF.Abs(n.Z); if (l < 1e-9f) return 0; float x = n.X / l, y = n.Z / l; if (n.Y < 0) (x, y) = ((1 - MathF.Abs(y)) * (x >= 0 ? 1 : -1), (1 - MathF.Abs(x)) * (y >= 0 ? 1 : -1)); uint a = (uint)Math.Clamp((int)MathF.Round((x * .5f + .5f) * 65535), 0, 65535), b = (uint)Math.Clamp((int)MathF.Round((y * .5f + .5f) * 65535), 0, 65535); uint r = a | b << 16; return r == 0 ? 1 : r; }
    /// fingerprint of a stretch of the shape: only points and materials, so it does not depend on what was built before it
    public string Print(int v0, int t0) { using var h = System.Security.Cryptography.IncrementalHash.CreateHash(System.Security.Cryptography.HashAlgorithmName.SHA256); h.AppendData(System.Runtime.InteropServices.MemoryMarshal.AsBytes(v.AsSpan(v0, nv - v0))); h.AppendData(System.Runtime.InteropServices.MemoryMarshal.AsBytes(at.AsSpan(t0, nt - t0))); return Convert.ToHexString(h.GetHashAndReset())[..8].ToLower(); }
    public string Print() { using var h = System.Security.Cryptography.IncrementalHash.CreateHash(System.Security.Cryptography.HashAlgorithmName.SHA256); h.AppendData(System.Runtime.InteropServices.MemoryMarshal.AsBytes(v.AsSpan(0, nv))); h.AppendData(System.Runtime.InteropServices.MemoryMarshal.AsBytes(ix.AsSpan(0, nt * 3))); h.AppendData(System.Runtime.InteropServices.MemoryMarshal.AsBytes(at.AsSpan(0, nt))); return Convert.ToHexString(h.GetHashAndReset())[..16].ToLower(); }
}
public class Rng(uint seed) { public uint n = seed; public float F() => N.R(n++); public float R(float a, float b) => a + (b - a) * F(); public uint U() => N.H(n++); }
public static class N {
    public static uint seed = 1; public const float PI = MathF.PI, TAU = 2 * MathF.PI;
    [MethodImpl(MethodImplOptions.AggressiveInlining)] public static uint H(uint x) { x ^= x >> 16; x *= 0x7feb352d; x ^= x >> 15; x *= 0x846ca68b; return x ^ x >> 16; }
    [MethodImpl(MethodImplOptions.AggressiveInlining)] public static float R(uint u) => (H(u) >> 8) * (1f / 16777216);
    public static float Mix(float a, float b, float t) => a + (b - a) * t; public static float Sat(float v) => Math.Clamp(v, 0, 1); public static float Fr(float v) => v - MathF.Floor(v); static float Cu(float f) => f * f * (3 - 2 * f);
    public static float Smooth(float a, float b, float v) => Cu(Sat((v - a) / (b - a)));
    public static float Noise(float x, float y) { float fx = MathF.Floor(x), fy = MathF.Floor(y); uint k = seed + (uint)(int)fx * 1597334677u + (uint)(int)fy * 3812015801u; float a = Cu(x - fx), b = Cu(y - fy); return Mix(Mix(R(k), R(k + 1597334677u), a), Mix(R(k + 3812015801u), R(k + 1597334677u + 3812015801u), a), b); }
    public static float Fbm(float x, float y, int oct = 6, float gain = .52f) { float s = 0, w = 1, t = 0; for (int k = 0; k < oct; k++) { s += (Noise(x, y) - .5f) * w; t += w; w *= gain; float xx = x * 1.654f - y * 1.226f + 18; y = x * 1.226f + y * 1.654f - 22; x = xx; } return s / t; }
    public static float Ridge(float x, float z, int oct) { float w = 1, sum = 0; for (int i = 0; i < oct; i++) { float a = 1 - MathF.Abs(2 * Noise(x, z) - 1); sum += w * (a * a - .35f); float q = 1.65f * x + 1.23f * z; z = -1.23f * x + 1.65f * z + 5; x = q + 3; w *= .49f; } return sum; }
    public static float Noise3(V p) { float fx = MathF.Floor(p.X), fy = MathF.Floor(p.Y), fz = MathF.Floor(p.Z); uint k = seed + (uint)(int)fx * 1597334677u + (uint)(int)fy * 3812015801u + (uint)(int)fz * 2798796415u; float a = Cu(p.X - fx), b = Cu(p.Y - fy), c = Cu(p.Z - fz); const uint X = 1597334677u, Y = 3812015801u, Z = 2798796415u; return Mix(Mix(Mix(R(k), R(k + X), a), Mix(R(k + Y), R(k + X + Y), a), b), Mix(Mix(R(k + Z), R(k + X + Z), a), Mix(R(k + Y + Z), R(k + X + Y + Z), a), b), c); }
    public static float Ridge3(V p, int oct) { float s = 0, w = .5f; for (int i = 0; i < oct; i++) { float a = 1 - MathF.Abs(2 * Noise3(p) - 1); s += w * a * a; p = new V(p.X * 1.7f + p.Z * 1.1f, p.Y * 2.03f + 7.1f, p.Z * 1.7f - p.X * 1.1f); w *= .5f; } return s; }
    public static V Polar(float a) => new(MathF.Cos(a), 0, MathF.Sin(a));
}

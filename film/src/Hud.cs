// Crisp, anti-aliased native BGRA8 desktop HUD compositor drawn post-tonemap in <0.5 ms.
// Renders rounded translucent panels, progress bars, crisp crosshair/radar lines, and TrueType Segoe UI text via Win32 GDI.
using System.Runtime.InteropServices;

namespace EidolonFilm;

public sealed class HudCmd {
    public string Kind; // rect, bar, text, line
    public float X, Y, W, H, A, B;
    public uint Color, Color2;
    public string Text = "";
    public int Align;
}

public sealed unsafe class DesktopHud : IDisposable {
    nint memDc, dib, oldBmp;
    byte* bits;
    int W, H;
    readonly Dictionary<int, nint> fontCache = [];

    public void Ensure(int w, int h) {
        if (W == w && H == h && memDc != 0) return;
        Dispose();
        W = w; H = h;
        memDc = CreateCompatibleDC(0);
        var bi = new BITMAPINFOHEADER {
            biSize = (uint)sizeof(BITMAPINFOHEADER),
            biWidth = w, biHeight = -h, biPlanes = 1, biBitCount = 32, biCompression = 0
        };
        dib = CreateDIBSection(memDc, ref bi, 0, out nint ptr, 0, 0);
        bits = (byte*)ptr;
        oldBmp = SelectObject(memDc, dib);
    }

    public static uint ParseHex(string hex) {
        if (string.IsNullOrEmpty(hex)) return 0xFFFFFFu;
        hex = hex.TrimStart('#');
        if (hex.Length == 3) hex = $"{hex[0]}{hex[0]}{hex[1]}{hex[1]}{hex[2]}{hex[2]}";
        if (uint.TryParse(hex, System.Globalization.NumberStyles.HexNumber, null, out uint v)) return v & 0xFFFFFFu;
        return 0xFFFFFFu;
    }

    nint FontFor(int px) {
        px = Math.Clamp(px, 8, 96);
        if (fontCache.TryGetValue(px, out var f)) return f;
        f = CreateFontW(-px, 0, 0, 0, 600, 0, 0, 0, 1, 0, 0, 5, 0, "Segoe UI"); // 5 = CLEARTYPE_QUALITY
        fontCache[px] = f;
        return f;
    }

    public void Draw(byte[] bgra, int w, int h, List<HudCmd> cmds) {
        if (cmds.Count == 0) return;
        float sx = w / 1280f, sy = h / 720f;
        // 1) Alpha-blended anti-aliased rounded rects, bars & lines straight in BGRA8
        foreach (var c in cmds) {
            if (c.Kind == "rect") {
                FillRoundedRect(bgra, w, h, c.X * sx, c.Y * sy, c.W * sx, c.H * sy, c.B * sy, c.Color, c.A);
            } else if (c.Kind == "bar") {
                float x = c.X * sx, y = c.Y * sy, bw = c.W * sx, bh = c.H * sy;
                FillRoundedRect(bgra, w, h, x, y, bw, bh, bh * 0.45f, c.Color2, 0.85f);
                float fw = MathF.Max(0f, bw * Math.Clamp(c.A, 0f, 1f));
                if (fw > 1f) FillRoundedRect(bgra, w, h, x, y, fw, bh, bh * 0.45f, c.Color, 1.0f);
            } else if (c.Kind == "line") {
                DrawLine(bgra, w, h, c.X * sx, c.Y * sy, c.W * sx, c.H * sy, MathF.Max(1f, c.B * sy), c.Color, c.A);
            }
        }
        // 2) Crisp GDI Segoe UI text blended over BGRA8
        bool hasText = cmds.Any(c => c.Kind == "text" && !string.IsNullOrEmpty(c.Text));
        if (!hasText) return;
        Ensure(w, h);
        Marshal.Copy(bgra, 0, (nint)bits, bgra.Length);
        SetBkMode(memDc, 1); // TRANSPARENT
        foreach (var c in cmds) {
            if (c.Kind != "text" || string.IsNullOrEmpty(c.Text)) continue;
            int px = (int)MathF.Round(c.W * sy);
            SelectObject(memDc, FontFor(px));
            uint rgb = c.Color;
            // COLORREF is 0x00BBGGRR
            uint colRef = ((rgb & 0xFF) << 16) | (rgb & 0xFF00) | ((rgb >> 16) & 0xFF);
            SetTextColor(memDc, colRef);
            uint fmt = 0x00000100u | 0x00000020u; // DT_NOCLIP | DT_SINGLELINE
            int tx = (int)MathF.Round(c.X * sx), ty = (int)MathF.Round(c.Y * sy);
            GetTextExtentPoint32W(memDc, c.Text, c.Text.Length, out var sz);
            if (c.Align == 1) tx -= sz.cx / 2;
            else if (c.Align == 2) tx -= sz.cx;
            // Subtle dark shadow for rock-solid readability over sky or sea
            SetTextColor(memDc, 0x00000000u);
            var rcS = new RECT { left = tx + 1, top = ty + 1, right = tx + sz.cx + 4, bottom = ty + sz.cy + 4 };
            DrawTextW(memDc, c.Text, c.Text.Length, ref rcS, fmt);
            SetTextColor(memDc, colRef);
            var rc = new RECT { left = tx, top = ty, right = tx + sz.cx + 4, bottom = ty + sz.cy + 4 };
            DrawTextW(memDc, c.Text, c.Text.Length, ref rc, fmt);
        }
        GdiFlush();
        Marshal.Copy((nint)bits, bgra, 0, bgra.Length);
    }

    static void FillRoundedRect(byte[] bgra, int w, int h, float x, float y, float rw, float rh, float rad, uint rgb, float alpha) {
        if (alpha <= 0.001f || rw <= 0 || rh <= 0) return;
        float b = (rgb & 0xFF), g = ((rgb >> 8) & 0xFF), r = ((rgb >> 16) & 0xFF);
        rad = MathF.Min(rad, MathF.Min(rw, rh) * 0.5f);
        int x0 = Math.Max(0, (int)MathF.Floor(x - 1)), x1 = Math.Min(w - 1, (int)MathF.Ceiling(x + rw + 1));
        int y0 = Math.Max(0, (int)MathF.Floor(y - 1)), y1 = Math.Min(h - 1, (int)MathF.Ceiling(y + rh + 1));
        float cx = x + rw * 0.5f, cy = y + rh * 0.5f;
        float hx = rw * 0.5f - rad, hy = rh * 0.5f - rad;
        for (int py = y0; py <= y1; py++) {
            float dy = MathF.Abs(py + 0.5f - cy) - hy;
            int row = py * w * 4;
            for (int px = x0; px <= x1; px++) {
                float dx = MathF.Abs(px + 0.5f - cx) - hx;
                float d = MathF.Sqrt(MathF.Max(dx, 0) * MathF.Max(dx, 0) + MathF.Max(dy, 0) * MathF.Max(dy, 0)) + MathF.Min(MathF.Max(dx, dy), 0) - rad;
                float cov = Math.Clamp(0.5f - d, 0f, 1f) * alpha;
                if (cov <= 0.002f) continue;
                int i = row + px * 4;
                float inv = 1f - cov;
                bgra[i + 0] = (byte)(bgra[i + 0] * inv + b * cov);
                bgra[i + 1] = (byte)(bgra[i + 1] * inv + g * cov);
                bgra[i + 2] = (byte)(bgra[i + 2] * inv + r * cov);
            }
        }
    }

    static void DrawLine(byte[] bgra, int w, int h, float x0, float y0, float x1, float y1, float thick, uint rgb, float alpha) {
        if (alpha <= 0.001f) return;
        float b = (rgb & 0xFF), g = ((rgb >> 8) & 0xFF), r = ((rgb >> 16) & 0xFF);
        float dx = x1 - x0, dy = y1 - y0, len2 = dx * dx + dy * dy;
        float hr = thick * 0.5f;
        int minX = Math.Max(0, (int)MathF.Floor(MathF.Min(x0, x1) - hr - 1));
        int maxX = Math.Min(w - 1, (int)MathF.Ceiling(MathF.Max(x0, x1) + hr + 1));
        int minY = Math.Max(0, (int)MathF.Floor(MathF.Min(y0, y1) - hr - 1));
        int maxY = Math.Min(h - 1, (int)MathF.Ceiling(MathF.Max(y0, y1) + hr + 1));
        for (int py = minY; py <= maxY; py++) {
            int row = py * w * 4;
            for (int px = minX; px <= maxX; px++) {
                float t = len2 > 1e-4f ? Math.Clamp(((px - x0) * dx + (py - y0) * dy) / len2, 0f, 1f) : 0f;
                float ex = x0 + dx * t - px, ey = y0 + dy * t - py;
                float d = MathF.Sqrt(ex * ex + ey * ey) - hr;
                float cov = Math.Clamp(0.5f - d, 0f, 1f) * alpha;
                if (cov <= 0.002f) continue;
                int i = row + px * 4;
                float inv = 1f - cov;
                bgra[i + 0] = (byte)(bgra[i + 0] * inv + b * cov);
                bgra[i + 1] = (byte)(bgra[i + 1] * inv + g * cov);
                bgra[i + 2] = (byte)(bgra[i + 2] * inv + r * cov);
            }
        }
    }

    public void Dispose() {
        foreach (var f in fontCache.Values) DeleteObject(f);
        fontCache.Clear();
        if (memDc != 0 && oldBmp != 0) SelectObject(memDc, oldBmp);
        if (dib != 0) DeleteObject(dib);
        if (memDc != 0) DeleteDC(memDc);
        memDc = dib = oldBmp = 0; bits = null;
    }

    [StructLayout(LayoutKind.Sequential)] struct BITMAPINFOHEADER {
        public uint biSize; public int biWidth, biHeight; public ushort biPlanes, biBitCount;
        public uint biCompression, biSizeImage; public int biXPelsPerMeter, biYPelsPerMeter; public uint biClrUsed, biClrImportant;
    }
    [StructLayout(LayoutKind.Sequential)] struct RECT { public int left, top, right, bottom; }
    [StructLayout(LayoutKind.Sequential)] struct SIZE { public int cx, cy; }
    [DllImport("gdi32.dll")] static extern nint CreateCompatibleDC(nint hdc);
    [DllImport("gdi32.dll")] static extern bool DeleteDC(nint hdc);
    [DllImport("gdi32.dll")] static extern nint CreateDIBSection(nint hdc, ref BITMAPINFOHEADER bmi, uint usage, out nint bits, nint section, uint offset);
    [DllImport("gdi32.dll")] static extern nint SelectObject(nint hdc, nint obj);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(nint obj);
    [DllImport("gdi32.dll")] static extern int SetBkMode(nint hdc, int mode);
    [DllImport("gdi32.dll")] static extern uint SetTextColor(nint hdc, uint color);
    [DllImport("gdi32.dll", CharSet = CharSet.Unicode)] static extern nint CreateFontW(int h, int w, int esc, int ori, int weight, uint ital, uint under, uint strike, uint cs, uint outP, uint clip, uint qual, uint pf, string face);
    [DllImport("gdi32.dll", CharSet = CharSet.Unicode)] static extern bool GetTextExtentPoint32W(nint hdc, string text, int len, out SIZE sz);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int DrawTextW(nint hdc, string text, int len, ref RECT rc, uint fmt);
    [DllImport("gdi32.dll")] static extern bool GdiFlush();
}

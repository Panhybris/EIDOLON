// Pure Win32 native desktop window, raw mouse input, keyboard, XInput gamepad, and fast BGRA8 DIB present.
// Zero browser, zero WebView, zero external NuGet dependencies.
using System.Runtime.InteropServices;

namespace EidolonFilm;

public sealed class PadState {
    public bool Connected;
    public float[] Axes = new float[6]; // LX, LY, RX, RY, LT, RT
    public ushort Buttons, Pressed;
    ushort prevButtons;
    public float RumbleEnd;

    public void Update(bool conn, ushort btns, byte lt, byte rt, short lx, short ly, short rx, short ry) {
        Connected = conn;
        if (!conn) { Buttons = Pressed = 0; Array.Clear(Axes); prevButtons = 0; return; }
        Buttons = btns;
        Pressed = (ushort)(btns & ~prevButtons);
        prevButtons = btns;
        static float Dz(short v, short dz) {
            int iv = v;
            if (Math.Abs(iv) <= dz) return 0f;
            float s = MathF.Sign(iv);
            return s * (MathF.Min(32767f, MathF.Abs(iv)) - dz) / (32767f - dz);
        }
        Axes[0] = Dz(lx, 7849);
        Axes[1] = Dz(ly, 7849);
        Axes[2] = Dz(rx, 8689);
        Axes[3] = Dz(ry, 8689);
        Axes[4] = lt / 255f;
        Axes[5] = rt / 255f;
    }
}

public sealed unsafe class DesktopWindow : IDisposable {
    public int Width { get; private set; }
    public int Height { get; private set; }
    public bool Closed { get; private set; }
    public bool Fullscreen { get; private set; }
    public nint Hwnd { get; private set; }
    public nint HInstance { get; private set; }

    public readonly bool[] KeyDown = new bool[256];
    public readonly bool[] KeyPressed = new bool[256];
    public readonly bool[] MouseDown = new bool[3];
    public readonly bool[] MousePressed = new bool[3];
    public float MouseX, MouseY, MouseDX, MouseDY;
    public bool CaptureCursor = false;
    public readonly PadState[] Pads = [new(), new(), new(), new()];

    nint hdc;
    BITMAPINFO bmi;
    readonly WndProcDelegate wndProcKeep;
    bool altDown;
    RECT savedRect;
    long savedStyle;

    public DesktopWindow(string title, int width, int height, bool fullscreen = false) {
        Width = width; Height = height;
        try { SetProcessDpiAwarenessContext((nint)(-4)); } catch { }
        nint hInst = GetModuleHandleW(null);
        HInstance = hInst;
        string clsName = "EidolonDesktop3D";
        wndProcKeep = WndProc;
        var wc = new WNDCLASSEXW {
            cbSize = (uint)sizeof(WNDCLASSEXW),
            style = 0x0023, // CS_HREDRAW | CS_VREDRAW | CS_OWNDC
            lpfnWndProc = Marshal.GetFunctionPointerForDelegate(wndProcKeep),
            hInstance = hInst,
            hCursor = LoadCursorW(0, (nint)32512), // IDC_ARROW
            lpszClassName = clsName
        };
        RegisterClassExW(ref wc);

        uint style = 0x00CF0000u; // WS_OVERLAPPEDWINDOW
        var rc = new RECT { right = width, bottom = height };
        AdjustWindowRect(ref rc, style, false);
        Hwnd = CreateWindowExW(
            0, clsName, title, style,
            unchecked((int)0x80000000), unchecked((int)0x80000000),
            rc.right - rc.left, rc.bottom - rc.top,
            0, 0, hInst, 0);
        if (Hwnd == 0) throw new InvalidOperationException("Failed to create Win32 desktop window");
        hdc = GetDC(Hwnd);
        ShowWindow(Hwnd, 5); // SW_SHOW
        UpdateWindow(Hwnd);

        // Register raw mouse input for silky lag-free FPS camera look
        var rid = new RAWINPUTDEVICE { usUsagePage = 0x01, usUsage = 0x02, dwFlags = 0, hwndTarget = Hwnd };
        RegisterRawInputDevices(&rid, 1, (uint)sizeof(RAWINPUTDEVICE));

        bmi.bmiHeader.biSize = (uint)sizeof(BITMAPINFOHEADER);
        bmi.bmiHeader.biPlanes = 1;
        bmi.bmiHeader.biBitCount = 32;
        bmi.bmiHeader.biCompression = 0; // BI_RGB

        if (fullscreen) ToggleFullscreen();
    }

    public void ToggleFullscreen() {
        Fullscreen = !Fullscreen;
        if (Fullscreen) {
            savedStyle = GetWindowLongPtrW(Hwnd, -16);
            GetWindowRect(Hwnd, out savedRect);
            var mi = new MONITORINFO { cbSize = (uint)sizeof(MONITORINFO) };
            GetMonitorInfoW(MonitorFromWindow(Hwnd, 2), ref mi);
            SetWindowLongPtrW(Hwnd, -16, (nint)(savedStyle & ~0x00CF0000L));
            SetWindowPos(Hwnd, 0, mi.rcMonitor.left, mi.rcMonitor.top,
                mi.rcMonitor.right - mi.rcMonitor.left, mi.rcMonitor.bottom - mi.rcMonitor.top, 0x0020 | 0x0040);
        } else {
            SetWindowLongPtrW(Hwnd, -16, (nint)savedStyle);
            SetWindowPos(Hwnd, 0, savedRect.left, savedRect.top,
                savedRect.right - savedRect.left, savedRect.bottom - savedRect.top, 0x0020 | 0x0040);
        }
    }

    public void PumpEvents(float timeNow) {
        Array.Clear(KeyPressed);
        Array.Clear(MousePressed);
        MouseDX = 0f; MouseDY = 0f;
        while (PeekMessageW(out var msg, 0, 0, 0, 1)) {
            if (msg.message == 0x0012) { Closed = true; return; } // WM_QUIT
            TranslateMessage(ref msg);
            DispatchMessageW(ref msg);
        }
        // Poll XInput gamepads 0..3
        for (uint i = 0; i < 4; i++) {
            try {
                int r = XInputGetState(i, out var st);
                if (r == 0) {
                    var g = st.Gamepad;
                    Pads[i].Update(true, g.wButtons, g.bLeftTrigger, g.bRightTrigger, g.sThumbLX, g.sThumbLY, g.sThumbRX, g.sThumbRY);
                    if (Pads[i].RumbleEnd > 0 && timeNow >= Pads[i].RumbleEnd) {
                        Pads[i].RumbleEnd = 0;
                        var vib = new XINPUT_VIBRATION();
                        XInputSetState(i, ref vib);
                    }
                } else {
                    Pads[i].Update(false, 0, 0, 0, 0, 0, 0, 0);
                }
            } catch { break; }
        }
    }

    public void SetRumble(int pad, float low, float high, float dur, float timeNow) {
        if ((uint)pad >= 4) return;
        try {
            var vib = new XINPUT_VIBRATION {
                wLeftMotorSpeed = (ushort)(Math.Clamp(low, 0f, 1f) * 65535f),
                wRightMotorSpeed = (ushort)(Math.Clamp(high, 0f, 1f) * 65535f)
            };
            XInputSetState((uint)pad, ref vib);
            Pads[pad].RumbleEnd = timeNow + dur;
        } catch { }
    }

    public void Present(byte[] bgra, int srcW, int srcH) {
        if (Closed || hdc == 0) return;
        GetClientRect(Hwnd, out var rc);
        int dstW = Math.Max(1, rc.right - rc.left);
        int dstH = Math.Max(1, rc.bottom - rc.top);
        bmi.bmiHeader.biWidth = srcW;
        bmi.bmiHeader.biHeight = -srcH; // top-down DIB
        fixed (byte* p = bgra) {
            if (dstW == srcW && dstH == srcH) {
                SetDIBitsToDevice(hdc, 0, 0, (uint)srcW, (uint)srcH, 0, 0, 0, (uint)srcH, p, ref bmi, 0);
            } else {
                SetStretchBltMode(hdc, 3); // COLORONCOLOR
                StretchDIBits(hdc, 0, 0, dstW, dstH, 0, 0, srcW, srcH, p, ref bmi, 0, 0x00CC0020);
            }
        }
    }

    public void SetTitle(string title) { if (Hwnd != 0) SetWindowTextW(Hwnd, title); }

    nint WndProc(nint hWnd, uint msg, nuint wParam, nint lParam) {
        switch (msg) {
            case 0x0010: // WM_CLOSE
            case 0x0002: // WM_DESTROY
                Closed = true;
                PostQuitMessage(0);
                return 0;
            case 0x0100: // WM_KEYDOWN
            case 0x0104: // WM_SYSKEYDOWN
                int vk = (int)(wParam & 0xFF);
                if (vk == 0x12) altDown = true;
                if (vk == 0x0D && altDown) { ToggleFullscreen(); return 0; }
                if (!KeyDown[vk]) KeyPressed[vk] = true;
                KeyDown[vk] = true;
                return 0;
            case 0x0101: // WM_KEYUP
            case 0x0105: // WM_SYSKEYUP
                int vku = (int)(wParam & 0xFF);
                if (vku == 0x12) altDown = false;
                KeyDown[vku] = false;
                return 0;
            case 0x00FF: // WM_INPUT (raw mouse delta)
                uint sz = 0;
                GetRawInputData(lParam, 0x10000003, null, ref sz, (uint)sizeof(RAWINPUTHEADER));
                if (sz > 0 && sz <= 128) {
                    byte* buf = stackalloc byte[(int)sz];
                    if (GetRawInputData(lParam, 0x10000003, buf, ref sz, (uint)sizeof(RAWINPUTHEADER)) == sz) {
                        var hdr = *(RAWINPUTHEADER*)buf;
                        if (hdr.dwType == 0) { // RIM_TYPEMOUSE
                            var rm = *(RAWMOUSE*)(buf + sizeof(RAWINPUTHEADER));
                            if ((rm.usFlags & 1) == 0) {
                                MouseDX += rm.lLastX;
                                MouseDY += rm.lLastY;
                            }
                        }
                    }
                }
                return 0;
            case 0x0200: // WM_MOUSEMOVE
                MouseX = (short)(lParam & 0xFFFF);
                MouseY = (short)((lParam >> 16) & 0xFFFF);
                return 0;
            case 0x0201: MouseDown[0] = true; MousePressed[0] = true; return 0;
            case 0x0202: MouseDown[0] = false; return 0;
            case 0x0204: MouseDown[1] = true; MousePressed[1] = true; return 0;
            case 0x0205: MouseDown[1] = false; return 0;
            case 0x0207: MouseDown[2] = true; MousePressed[2] = true; return 0;
            case 0x0208: MouseDown[2] = false; return 0;
        }
        return DefWindowProcW(hWnd, msg, wParam, lParam);
    }

    public void Dispose() {
        if (hdc != 0 && Hwnd != 0) ReleaseDC(Hwnd, hdc);
        if (Hwnd != 0) DestroyWindow(Hwnd);
        hdc = 0; Hwnd = 0;
    }

    delegate nint WndProcDelegate(nint hWnd, uint msg, nuint wParam, nint lParam);
    [StructLayout(LayoutKind.Sequential)] struct POINT { public int x, y; }
    [StructLayout(LayoutKind.Sequential)] struct RECT { public int left, top, right, bottom; }
    [StructLayout(LayoutKind.Sequential)] struct MSG { public nint hwnd; public uint message; public nuint wParam; public nint lParam; public uint time; public POINT pt; }
    [StructLayout(LayoutKind.Sequential)] struct MONITORINFO { public uint cbSize; public RECT rcMonitor, rcWork; public uint dwFlags; }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct WNDCLASSEXW {
        public uint cbSize, style; public nint lpfnWndProc; public int cbClsExtra, cbWndExtra;
        public nint hInstance, hIcon, hCursor, hbrBackground;
        public string lpszMenuName, lpszClassName; public nint hIconSm;
    }
    [StructLayout(LayoutKind.Sequential)] struct BITMAPINFOHEADER {
        public uint biSize; public int biWidth, biHeight; public ushort biPlanes, biBitCount;
        public uint biCompression, biSizeImage; public int biXPelsPerMeter, biYPelsPerMeter; public uint biClrUsed, biClrImportant;
    }
    [StructLayout(LayoutKind.Sequential)] struct BITMAPINFO { public BITMAPINFOHEADER bmiHeader; public uint bmiColors; }
    [StructLayout(LayoutKind.Sequential)] struct RAWINPUTDEVICE { public ushort usUsagePage, usUsage; public uint dwFlags; public nint hwndTarget; }
    [StructLayout(LayoutKind.Sequential)] struct RAWINPUTHEADER { public uint dwType, dwSize; public nint hDevice; public nuint wParam; }
    [StructLayout(LayoutKind.Sequential)] struct RAWMOUSE {
        public ushort usFlags; public uint ulButtons; public uint ulRawButtons;
        public int lLastX, lLastY; public uint ulExtraInformation;
    }
    [StructLayout(LayoutKind.Sequential)] struct XINPUT_GAMEPAD {
        public ushort wButtons; public byte bLeftTrigger, bRightTrigger;
        public short sThumbLX, sThumbLY, sThumbRX, sThumbRY;
    }
    [StructLayout(LayoutKind.Sequential)] struct XINPUT_STATE { public uint dwPacketNumber; public XINPUT_GAMEPAD Gamepad; }
    [StructLayout(LayoutKind.Sequential)] struct XINPUT_VIBRATION { public ushort wLeftMotorSpeed, wRightMotorSpeed; }

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern nint GetModuleHandleW(string name);
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(nint value);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern ushort RegisterClassExW(ref WNDCLASSEXW lpwcx);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern nint CreateWindowExW(uint ex, string cls, string win, uint style, int x, int y, int w, int h, nint parent, nint menu, nint inst, nint param);
    [DllImport("user32.dll")] static extern bool DestroyWindow(nint hwnd);
    [DllImport("user32.dll")] static extern bool ShowWindow(nint hwnd, int cmd);
    [DllImport("user32.dll")] static extern bool UpdateWindow(nint hwnd);
    [DllImport("user32.dll")] static extern bool AdjustWindowRect(ref RECT rc, uint style, bool menu);
    [DllImport("user32.dll")] static extern nint DefWindowProcW(nint hwnd, uint msg, nuint w, nint l);
    [DllImport("user32.dll")] static extern bool PeekMessageW(out MSG msg, nint hwnd, uint min, uint max, uint remove);
    [DllImport("user32.dll")] static extern bool TranslateMessage(ref MSG msg);
    [DllImport("user32.dll")] static extern nint DispatchMessageW(ref MSG msg);
    [DllImport("user32.dll")] static extern void PostQuitMessage(int code);
    [DllImport("user32.dll")] static extern nint LoadCursorW(nint inst, nint name);
    [DllImport("user32.dll")] static extern nint GetDC(nint hwnd);
    [DllImport("user32.dll")] static extern int ReleaseDC(nint hwnd, nint hdc);
    [DllImport("user32.dll")] static extern bool GetClientRect(nint hwnd, out RECT rc);
    [DllImport("user32.dll")] static extern bool GetWindowRect(nint hwnd, out RECT rc);
    [DllImport("user32.dll")] static extern nint GetWindowLongPtrW(nint hwnd, int idx);
    [DllImport("user32.dll")] static extern nint SetWindowLongPtrW(nint hwnd, int idx, nint val);
    [DllImport("user32.dll")] static extern bool SetWindowPos(nint hwnd, nint after, int x, int y, int cx, int cy, uint flags);
    [DllImport("user32.dll")] static extern nint MonitorFromWindow(nint hwnd, uint flags);
    [DllImport("user32.dll")] static extern bool GetMonitorInfoW(nint hmon, ref MONITORINFO mi);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool SetWindowTextW(nint hwnd, string text);
    [DllImport("user32.dll")] static extern bool RegisterRawInputDevices(RAWINPUTDEVICE* devs, uint num, uint size);
    [DllImport("user32.dll")] static extern uint GetRawInputData(nint hRawInput, uint uiCommand, void* pData, ref uint pcbSize, uint cbSizeHeader);
    [DllImport("gdi32.dll")] static extern int SetDIBitsToDevice(nint hdc, int xD, int yD, uint w, uint h, int xS, int yS, uint start, uint lines, void* bits, ref BITMAPINFO bmi, uint usage);
    [DllImport("gdi32.dll")] static extern int SetStretchBltMode(nint hdc, int mode);
    [DllImport("gdi32.dll")] static extern int StretchDIBits(nint hdc, int xD, int yD, int wD, int hD, int xS, int yS, int wS, int hS, void* bits, ref BITMAPINFO bmi, uint usage, uint rop);
    [DllImport("xinput1_4.dll")] static extern int XInputGetState(uint index, out XINPUT_STATE state);
    [DllImport("xinput1_4.dll")] static extern int XInputSetState(uint index, ref XINPUT_VIBRATION vib);
}

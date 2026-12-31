// Native 48 kHz stereo desktop audio engine with bus layout, dB sliders, sidechain ducking,
// 3D stereo panning + distance attenuation, procedural SFX, WAV loading, and offline WAV dump.
using System.Numerics;
using System.Runtime.InteropServices;
using V = System.Numerics.Vector3;

namespace EidolonFilm;

public sealed unsafe class DesktopAudio : IDisposable {
    const int SR = 48000, CH = 2, BLOCK = 1024;
    readonly object gate = new();
    readonly Dictionary<string, float> busGain = new() {
        ["master"] = 0.85f, ["music"] = 0.55f, ["sfx"] = 0.90f, ["ambience"] = 0.45f, ["ui"] = 0.70f, ["voice"] = 0.95f
    };
    float duckTarget = 1f, duckNow = 1f, duckRelease = 0.35f;
    V lisPos, lisFwd = V.UnitZ;
    readonly Dictionary<int, float[]> wavBank = [];
    sealed class Voice { public float[] data; public double pos, rate; public float gainL, gainR; public string bus; }
    readonly List<Voice> voices = [];
    int musicTrack = 0; float musicIntensity = 0f; double musicPhase = 0.0, surfPhase = 0.0;
    uint rng = 1234567u;
    readonly List<short> dumpPcm;
    readonly string dumpPath;
    nint hwo;
    readonly byte[][] bufs = new byte[3][];
    readonly GCHandle[] pins = new GCHandle[3];
    readonly WAVEHDR[] hdrs = new WAVEHDR[3];
    readonly Thread worker;
    volatile bool running = true;

    float Rand() { rng ^= rng << 13; rng ^= rng >> 17; rng ^= rng << 5; return (rng & 0xFFFF) / 32768f - 1f; }

    public DesktopAudio(bool liveOutput, string dumpWavPath = null) {
        dumpPath = dumpWavPath;
        if (!string.IsNullOrEmpty(dumpPath)) dumpPcm = new List<short>(SR * CH * 10);
        // Pre-synthesize a small procedural SFX bank (slots 0..10)
        wavBank[0] = SynthNoise(0.14f, 240, 85, 7f, 0.55f);    // Short impact
        wavBank[1] = SynthNoise(0.08f, 640, 220, 10f, 0.35f);  // Click
        wavBank[2] = SynthNoise(0.20f, 180, 52, 5.5f, 0.78f);  // Mid impact
        wavBank[3] = SynthNoise(0.17f, 140, 48, 5.2f, 0.85f);  // Heavy impact
        wavBank[4] = SynthNoise(0.55f, 340, 80, 3.0f, 0.82f);  // Whoosh
        wavBank[5] = SynthNoise(1.10f, 95, 22, 2.5f, 0.95f);   // Boom
        wavBank[6] = SynthTone(1.20f, 74, 65, 2.0f, 0.55f);    // Low horn
        wavBank[7] = SynthTone(0.14f, 1840, 1520, 6f, 0.25f);  // Chirp
        wavBank[8] = SynthTone(0.10f, 1380, 1380, 9f, 0.28f);  // Beep
        wavBank[9] = SynthTone(0.07f, 680, 310, 10f, 0.32f);   // Tick
        wavBank[10] = SynthTone(0.20f, 520, 1040, 6f, 0.40f);  // Rising chime

        if (liveOutput) {
            var fmt = new WAVEFORMATEX {
                wFormatTag = 1, nChannels = CH, nSamplesPerSec = SR,
                wBitsPerSample = 16, nBlockAlign = CH * 2, nAvgBytesPerSec = SR * CH * 2
            };
            if (waveOutOpen(out hwo, -1, ref fmt, 0, 0, 0) == 0) {
                for (int i = 0; i < 3; i++) {
                    bufs[i] = new byte[BLOCK * CH * 2];
                    pins[i] = GCHandle.Alloc(bufs[i], GCHandleType.Pinned);
                    hdrs[i] = new WAVEHDR { lpData = pins[i].AddrOfPinnedObject(), dwBufferLength = (uint)bufs[i].Length };
                    fixed (WAVEHDR* hp = &hdrs[i]) waveOutPrepareHeader(hwo, hp, (uint)sizeof(WAVEHDR));
                    hdrs[i].dwFlags |= 1; // WHDR_DONE initially
                }
                worker = new Thread(AudioLoop) { IsBackground = true, Name = "EidolonAudio" };
                worker.Start();
            }
        }
    }

    float[] SynthNoise(float dur, float f0, float f1, float decay, float amp) {
        int n = (int)(dur * SR);
        var o = new float[n];
        float lp = 0f;
        for (int i = 0; i < n; i++) {
            float t = (float)i / n;
            float f = f0 * MathF.Pow(MathF.Max(20f, f1) / f0, t);
            float c = 1f - MathF.Exp(-MathF.Tau * f / SR);
            lp += (Rand() - lp) * c;
            float env = MathF.Min(1f, i / (SR * 0.004f)) * MathF.Exp(-t * decay);
            o[i] = lp * env * amp * 2.2f;
        }
        return o;
    }

    float[] SynthTone(float dur, float f0, float f1, float decay, float amp) {
        int n = (int)(dur * SR);
        var o = new float[n];
        double ph = 0.0;
        for (int i = 0; i < n; i++) {
            float t = (float)i / n;
            ph += (f0 + (f1 - f0) * t) / SR;
            float env = MathF.Min(1f, i / (SR * 0.006f)) * MathF.Exp(-t * decay);
            o[i] = (float)(Math.Sin(ph * Math.Tau) + 0.25 * Math.Sin(ph * Math.Tau * 2.0)) * env * amp;
        }
        return o;
    }

    public void SetBusVolume(string bus, float slider01) {
        float s = Math.Clamp(slider01, 0f, 1f);
        lock (gate) busGain[bus.ToLowerInvariant()] = s * s; // squared perceptual curve
    }

    public void Duck(string bus, float targetDb, float releaseSec) {
        lock (gate) {
            duckTarget = MathF.Pow(10f, Math.Clamp(targetDb, -40f, 0f) / 20f);
            duckNow = MathF.Min(duckNow, duckTarget);
            duckRelease = MathF.Max(0.05f, releaseSec);
        }
    }

    public void SetListener(V pos, V fwd) {
        lock (gate) { lisPos = pos; lisFwd = fwd.LengthSquared() > 1e-4f ? V.Normalize(fwd) : V.UnitZ; }
    }

    public void SetMusic(int track, float intensity) {
        lock (gate) { musicTrack = track; musicIntensity = Math.Clamp(intensity, 0f, 1f); }
    }

    public void LoadWav(int slot, string path) {
        if (!File.Exists(path)) return;
        var b = File.ReadAllBytes(path);
        if (b.Length < 44) return;
        int n = (b.Length - 44) / 2;
        var pcm = new float[n];
        for (int i = 0; i < n; i++) pcm[i] = BitConverter.ToInt16(b, 44 + i * 2) / 32768f;
        lock (gate) wavBank[slot] = pcm;
    }

    public void Play3D(int id, V pos, float vol, float pitchVar) {
        lock (gate) {
            if (!wavBank.TryGetValue(id, out var data)) return;
            V d = pos - lisPos;
            float dist = d.Length();
            float att = 1f / (1f + dist * 0.045f);
            V right = V.Normalize(V.Cross(V.UnitY, lisFwd));
            float pan = dist > 0.25f ? Math.Clamp(V.Dot(V.Normalize(d), right), -1f, 1f) : 0f;
            float ang = (pan + 1f) * 0.25f * MathF.PI;
            float g = Math.Clamp(vol, 0f, 2f) * att;
            if (voices.Count >= 32) voices.RemoveAt(0);
            voices.Add(new Voice {
                data = data, pos = 0, rate = 1.0 + Rand() * Math.Clamp(pitchVar, 0f, 0.25f),
                gainL = g * MathF.Cos(ang), gainR = g * MathF.Sin(ang),
                bus = id == 10 ? "ui" : "sfx"
            });
        }
    }

    public void MixBlock(byte[] dst, int frames) {
        lock (gate) {
            float master = busGain.GetValueOrDefault("master", 0.85f);
            float musG = busGain.GetValueOrDefault("music", 0.5f) * duckNow;
            float sfxG = busGain.GetValueOrDefault("sfx", 0.9f);
            float ambG = busGain.GetValueOrDefault("ambience", 0.45f);
            float uiG = busGain.GetValueOrDefault("ui", 0.7f);
            float duckRate = 1f / (duckRelease * SR);

            for (int i = 0; i < frames; i++) {
                float l = 0f, r = 0f;
                // Gentle ocean surf ambience bed (filtered low rumble + swell)
                surfPhase += 1.0 / SR;
                float swell = 0.55f + 0.45f * MathF.Sin((float)(surfPhase * 0.85));
                float surf = Rand() * 0.08f * swell * ambG;
                l += surf * 0.92f; r += surf * 1.05f;
                // Subtle adaptive music drone
                musicPhase += 1.0 / SR;
                float baseHz = musicIntensity > 0.5f ? 73.42f : 55.0f;
                float pulse = musicIntensity > 0.5f ? (0.5f + 0.5f * MathF.Sin((float)(musicPhase * 8.0))) : 0.45f;
                float mus = (MathF.Sin((float)(musicPhase * Math.Tau * baseHz)) * 0.14f +
                             MathF.Sin((float)(musicPhase * Math.Tau * baseHz * 1.5)) * 0.08f * pulse) * musG;
                l += mus; r += mus;

                for (int v = voices.Count - 1; v >= 0; v--) {
                    var vc = voices[v];
                    int idx = (int)vc.pos;
                    if (idx >= vc.data.Length) { voices.RemoveAt(v); continue; }
                    float s = vc.data[idx];
                    float bg = vc.bus == "ui" ? uiG : sfxG;
                    l += s * vc.gainL * bg;
                    r += s * vc.gainR * bg;
                    vc.pos += vc.rate;
                }
                duckNow = MathF.Min(1f, duckNow + duckRate);
                // Soft safety limiter at -1.0 dBTP (0.891 linear)
                l = MathF.Tanh(l * master) * 0.89f;
                r = MathF.Tanh(r * master) * 0.89f;
                short sl = (short)(Math.Clamp(l, -1f, 1f) * 32767f);
                short sr = (short)(Math.Clamp(r, -1f, 1f) * 32767f);
                int o = i * 4;
                dst[o] = (byte)(sl & 0xFF); dst[o + 1] = (byte)((sl >> 8) & 0xFF);
                dst[o + 2] = (byte)(sr & 0xFF); dst[o + 3] = (byte)((sr >> 8) & 0xFF);
                if (dumpPcm != null) { dumpPcm.Add(sl); dumpPcm.Add(sr); }
            }
        }
    }

    public void PumpOffline(int frames) {
        if (dumpPcm == null) return;
        var tmp = new byte[frames * 4];
        MixBlock(tmp, frames);
    }

    void AudioLoop() {
        while (running) {
            bool queued = false;
            for (int i = 0; i < 3; i++) {
                if ((hdrs[i].dwFlags & 1) != 0) {
                    MixBlock(bufs[i], BLOCK);
                    fixed (WAVEHDR* hp = &hdrs[i]) waveOutWrite(hwo, hp, (uint)sizeof(WAVEHDR));
                    queued = true;
                }
            }
            if (!queued) Thread.Sleep(4);
        }
    }

    public void Dispose() {
        running = false;
        worker?.Join(200);
        if (hwo != 0) {
            waveOutReset(hwo);
            for (int i = 0; i < 3; i++) {
                if (pins[i].IsAllocated) {
                    fixed (WAVEHDR* hp = &hdrs[i]) waveOutUnprepareHeader(hwo, hp, (uint)sizeof(WAVEHDR));
                    pins[i].Free();
                }
            }
            waveOutClose(hwo);
            hwo = 0;
        }
        if (dumpPcm != null && dumpPcm.Count > 0 && !string.IsNullOrEmpty(dumpPath)) {
            using var fs = File.Create(dumpPath);
            using var bw = new BinaryWriter(fs);
            int dataBytes = dumpPcm.Count * 2;
            bw.Write("RIFF"u8); bw.Write(36 + dataBytes); bw.Write("WAVEfmt "u8);
            bw.Write(16); bw.Write((short)1); bw.Write((short)CH); bw.Write(SR);
            bw.Write(SR * CH * 2); bw.Write((short)(CH * 2)); bw.Write((short)16);
            bw.Write("data"u8); bw.Write(dataBytes);
            foreach (short s in dumpPcm) bw.Write(s);
        }
    }

    [StructLayout(LayoutKind.Sequential)] struct WAVEFORMATEX {
        public ushort wFormatTag, nChannels; public uint nSamplesPerSec, nAvgBytesPerSec;
        public ushort nBlockAlign, wBitsPerSample, cbSize;
    }
    [StructLayout(LayoutKind.Sequential)] struct WAVEHDR {
        public nint lpData; public uint dwBufferLength, dwBytesRecorded; public nuint dwUser;
        public uint dwFlags, dwLoops; public nint lpNext; public nuint reserved;
    }
    [DllImport("winmm.dll")] static extern int waveOutOpen(out nint phwo, int uDeviceID, ref WAVEFORMATEX pwfx, nint dwCallback, nint dwInstance, uint fdwOpen);
    [DllImport("winmm.dll")] static extern int waveOutPrepareHeader(nint hwo, WAVEHDR* pwh, uint cbwh);
    [DllImport("winmm.dll")] static extern int waveOutUnprepareHeader(nint hwo, WAVEHDR* pwh, uint cbwh);
    [DllImport("winmm.dll")] static extern int waveOutWrite(nint hwo, WAVEHDR* pwh, uint cbwh);
    [DllImport("winmm.dll")] static extern int waveOutReset(nint hwo);
    [DllImport("winmm.dll")] static extern int waveOutClose(nint hwo);
}

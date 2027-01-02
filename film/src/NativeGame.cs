// An AOT game and the Film renderer share one thread and one command queue.
// The game owns linear memory. Commands take copies of transient text.
using System.Buffers.Binary;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;

namespace EidolonFilm;

readonly struct FrameValue {
    readonly JsonElement json;
    public readonly string Text;
    public readonly double Number;
    public FrameValue(JsonElement value) => json=value;
    public FrameValue(double n) => Number=n;
    public FrameValue(string s) => Text=s;
    public int GetInt32() => json.ValueKind==JsonValueKind.Undefined ? checked((int)Number) : json.GetInt32();
    public float GetSingle() => json.ValueKind==JsonValueKind.Undefined ? (float)Number : json.GetSingle();
    public string GetString() => json.ValueKind==JsonValueKind.Undefined ? Text : json.GetString();
}

readonly struct FrameCommand {
    readonly JsonElement json;
    readonly FrameValue[] args;
    readonly int offset;
    public FrameCommand(JsonElement value) => json=value;
    public FrameCommand(FrameValue[] buffer,int start) => (args,offset)=(buffer,start);
    public FrameValue this[int i] => args==null ? new FrameValue(json[i]) : args[offset+i];
}

sealed unsafe partial class NativeGame : IDisposable {
    record Import(string op,string[] args);
    record Contract(string file,int line,string message);
    record Info(int version,string title,Import[] calls,string[] letters,int keys,int[] codes,int full,
        int start,int end,int[][] keep,string[] files,Contract[] contracts,int bytes,int textLayout=1);
    readonly Info info;
    public string Title => info.title;
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    delegate int Callback(int id,double* args,int count,double* result);
    readonly Callback callback;
    readonly delegate* unmanaged[Cdecl]<nint,int,nint> call;
    readonly delegate* unmanaged[Cdecl]<nint,void> destroy;
    nint library,instance;
    byte* memory;
    Span<byte> Memory => new(memory,info.bytes);
    int Int(int address) => BinaryPrimitives.ReadInt32LittleEndian(Memory.Slice(address,4));
    Exception failure;
    long began;

    // Keep the delegate rooted until the last native call has returned.
    public NativeGame(string script) {
        ParseScript(script);
        library=NativeLibrary.Load(Path.Combine(AppContext.BaseDirectory,"game.dll"));
        try {
            nint Symbol(string name) => NativeLibrary.GetExport(library,name);
            var describe=(delegate* unmanaged[Cdecl]<nint>)Symbol("game_info");
            info=JsonSerializer.Deserialize<Info>(Marshal.PtrToStringUTF8(describe()));
            if (info.version!=1) throw new InvalidDataException("Incompatible game library");
            hasRaycast=info.calls.Any(x=>x.op=="raycast");
            var create=(delegate* unmanaged[Cdecl]<nint,byte**,int*,nint>)Symbol("game_create");
            call=(delegate* unmanaged[Cdecl]<nint,int,nint>)Symbol("game_call");
            destroy=(delegate* unmanaged[Cdecl]<nint,void>)Symbol("game_destroy");
            callback=Dispatch;
            byte* data=null;
            int length=0;
            instance=create(Marshal.GetFunctionPointerForDelegate(callback),&data,&length);
            if (instance==0 || data==null || length<=0 || length!=info.bytes)
                throw new InvalidDataException("Cannot initialize game memory");
            memory=data;
            Call(0);
        } catch { Dispose(); throw; }
    }
    public void Dispose() {
        if (instance!=0) { destroy(instance); instance=0; memory=null; }
        if (library!=0) { NativeLibrary.Free(library); library=0; }
        GC.KeepAlive(callback);
    }
    void Call(int op) {
        began=Stopwatch.GetTimestamp();
        nint trap=call(instance,op);
        if (failure!=null) throw failure;
        if (trap!=0) throw new InvalidOperationException(Marshal.PtrToStringUTF8(trap));
        if (Int(info.full)!=0) throw new InvalidOperationException("Entity capacity exceeded");
    }

    // Addresses in the text store are reusable. Validate bytes before reusing
    // decoded strings and bound the cache even when HUD text changes every tick.
    readonly (byte[] bytes,string text)[] cache=new (byte[],string)[256];
    string Text(int p) {
        if (p==0) return "";
        var bytes=Memory.Slice(checked(p+4),Int(p));
        ref var slot=ref cache[(p>>2)&255];
        if (slot.bytes!=null && bytes.SequenceEqual(slot.bytes)) return slot.text;
        string s;
        if (bytes.IndexOfAnyInRange((byte)128,byte.MaxValue)<0) s=Encoding.ASCII.GetString(bytes);
        else if (info.textLayout==2) s=Encoding.UTF8.GetString(bytes);
        else {
            var b=new StringBuilder(bytes.Length);
            foreach (byte ch in bytes) {
                if (ch<128) b.Append((char)ch);
                else b.Append(ch-128<info.letters.Length ? info.letters[ch-128] : "?");
            }
            s=b.ToString();
        }
        if (bytes.Length<=256) {
            if (slot.bytes?.Length!=bytes.Length) slot.bytes=new byte[bytes.Length];
            bytes.CopyTo(slot.bytes);
            slot.text=s;
        }
        return s;
    }

    FrameValue[] values=new FrameValue[512];
    int[] offsets=new int[64];
    int used;
    bool framed;
    public int Count { get; private set; }
    public FrameCommand Command(int index) => new(values,offsets[index]);
    void Enqueue(string op,Span<double> a,string[] types) {
        if (Count==offsets.Length) Array.Resize(ref offsets,Count*2);
        if (used+1+a.Length>values.Length) Array.Resize(ref values,values.Length*2);
        offsets[Count++]=used;
        values[used++]=new FrameValue(op);
        for (int i=0;i<a.Length;i++)
            values[used++]=types[i]=="text" ? new FrameValue(Text((int)a[i])) :
                new FrameValue(types[i]=="bool" ? (a[i]!=0?1:0) : a[i]);
        if (op=="frame") framed=true;
    }
    int Dispatch(int id,double* ptr,int count,double* result) {
        try {
            var import=info.calls[id];
            if (import.args.Length!=count) throw new InvalidDataException("Game argument count mismatch");
            *result=Invoke(import,new Span<double>(ptr,count));
            return 1;
        } catch (Exception e) {
            // Report the error once the C trap has unwound to Call().
            failure=e;
            return 0;
        }
    }
    readonly HashSet<int> warned=new();
    double Invoke(Import import,Span<double> a) {
        int n=a.IsEmpty?0:(int)a[0];
        switch (import.op) {
            case "busy":
                if (Stopwatch.GetElapsedTime(began).TotalSeconds>60)
                    throw new TimeoutException($"Loop at line {n%1000000} exceeded 60 seconds");
                return 0;
            case "contract":
                var c=info.contracts[n];
                throw new InvalidOperationException($"{c.file ?? Title}:{c.line}: {c.message}");
            case "past":
                if (a[2]==-2) throw new InvalidOperationException("A function keeps calling itself and never comes back");
                if (a[2]<0) throw new InvalidOperationException($"{info.files[n/1000000]}:{n%1000000}: There is no room for a text of {a[1]} bytes");
                if (warned.Add(n)) Console.Error.WriteLine($"{info.files[n/1000000]}:{n%1000000}: position {a[1]} outside array of length {a[2]}");
                return 0;
            case "numbers": throw new NotSupportedException("Unsupported numeric asset import");
            case "print": Console.Error.WriteLine(Text(n)); return 0;
            case "saved": return slots.ContainsKey(Text(n))?1:0;
            case "save": case "load": requests.Add((import.op,Text(n))); return 0;
            case "dt": return 1.0/60;
            case "fps": return fps;
            case "key_down": return (uint)n<256 && down[n]?1:0;
            case "key_pressed": return (uint)n<256 && pressed[n]?1:0;
            case "mouse_dx": return win?.MouseDX??0;
            case "mouse_dy": return win?.MouseDY??0;
            case "mouse_x": return win?.MouseX??0;
            case "mouse_y": return win?.MouseY??0;
            case "mouse_down": return (uint)n<3 && win?.MouseDown[n]==true?1:0;
            case "mouse_pressed": return (uint)n<3 && win?.MousePressed[n]==true?1:0;
            case "pad_connected": case "pad_axis": case "pad_down": case "pad_pressed":
                if (win==null || (uint)n>=win.Pads.Length || !win.Pads[n].Connected) return 0;
                var pad=win.Pads[n];
                if (import.op=="pad_connected") return 1;
                int index=(int)a[1];
                if (import.op=="pad_axis") return (uint)index<pad.Axes.Length ? pad.Axes[index] : 0;
                return ((import.op=="pad_down"?pad.Buttons:pad.Pressed)&(1<<index))!=0?1:0;
            case "raycast": return Raycast(a);
            case "begin": a[3]=Math.Clamp(a[3],1,4); break;
            case "rumble": a[1]=Math.Clamp(a[1],0,1);a[2]=Math.Clamp(a[2],0,1);a[3]=Math.Max(0,a[3]);break;
            case "audio_music": case "audio_bus": a[1]=Math.Clamp(a[1],0,1);break;
            case "audio_duck": a[2]=Math.Max(.05,a[2]);break;
            case "glb": case "mesh_preset": case "inst": case "move": case "hide":
                if (hasRaycast) UpdateBounds(import.op,n,a);
                break;
        }
        Enqueue(import.op,a,import.args);
        return 0;
    }

    DesktopWindow win;
    double fps=60;
    readonly bool[] down=new bool[256], pressed=new bool[256];
    readonly HashSet<int> held=new();
    readonly Dictionary<int,List<(int vk,string act)>> events=new();
    int tick;
    void ParseScript(string script) {
        foreach (var part in script.Split(',',StringSplitOptions.RemoveEmptyEntries)) {
            var fields=part.Trim().Split(':');
            int frame=int.Parse(fields[0]), vk=int.Parse(fields[1]);
            if ((uint)vk>=256) throw new ArgumentException("Expected a key code between 0 and 255");
            if (!events.TryGetValue(frame,out var list)) events.Add(frame,list=new());
            list.Add((vk,fields.Length<3?"tap":fields[2].ToLowerInvariant()));
        }
    }
    public void Input(DesktopWindow window,double rate) {
        win=window;
        fps=rate>0?rate:60;
        if (win!=null) { win.KeyDown.CopyTo(down,0); win.KeyPressed.CopyTo(pressed,0); }
        else { Array.Clear(down); Array.Clear(pressed); }
    }
    public void Tick() {
        if (tick!=0) {
            Array.Clear(values,0,used);
            Count=used=0;
            framed=false;
        }
        if (events.TryGetValue(tick++,out var list)) foreach (var (vk,act) in list) {
            if (act=="up") { held.Remove(vk); down[vk]=false; }
            else {
                if (act=="down" || act=="hold") held.Add(vk);
                down[vk]=pressed[vk]=true;
            }
        }
        foreach (var vk in held) down[vk]=true;
        var keys=MemoryMarshal.Cast<byte,int>(Memory.Slice(info.keys,info.codes.Length*4));
        for (int i=0;i<keys.Length;i++) {
            int k=info.codes[i];
            keys[i]=pressed[k]?3:down[k]?1:(keys[i]&1)!=0?4:0;
        }
        Call(1);
        Checkpoints();
        Call(2);
        if (!framed) Enqueue("frame",[],[]);
    }

    // In-session saves are tied to this exact library. Only persistent
    // memory is snapshotted. Leave current input and display settings alone.
    sealed class Checkpoint {
        const int Page=4096;
        readonly int[] blocks;
        byte[] bytes=[];
        public long Capacity => bytes.Length+4L*blocks.Length;
        public Checkpoint(int length) => blocks=new int[(length-1)/Page+1];
        public void Save(ReadOnlySpan<byte> state) {
            int count=0;
            for (int i=0;i<state.Length;i+=Page) {
                var span=state.Slice(i,Math.Min(Page,state.Length-i));
                if (span.ContainsAnyExcept((byte)0)) blocks[count++]=i;
            }
            if (count<blocks.Length) blocks[count]=-1;
            int size=checked(count*Page);
            if (bytes.Length<size) bytes=new byte[size];
            for (int i=0;i<count;i++) {
                int start=blocks[i];
                state.Slice(start,Math.Min(Page,state.Length-start)).CopyTo(bytes.AsSpan(i*Page));
            }
        }
        public void Restore(Span<byte> state) {
            int cursor=0;
            for (int i=0;i<blocks.Length && blocks[i]>=0;i++) {
                int start=blocks[i], size=Math.Min(Page,state.Length-start);
                ClearGap(state[cursor..start]);
                bytes.AsSpan(i*Page,size).CopyTo(state[start..]);
                cursor=start+size;
            }
            ClearGap(state[cursor..]);
        }
        static void ClearGap(Span<byte> gap) {
            // A saved zero page may have become nonzero since the save.
            if (gap.ContainsAnyExcept((byte)0)) gap.Clear();
        }
    }
    readonly Dictionary<string,Checkpoint> slots=new();
    byte[] current;
    readonly List<(string op,string name)> requests=new();
    int saves,loads;
    void Checkpoints() {
        if (requests.Count==0) return;
        var state=Memory[info.start..info.end];
        foreach (var (op,name) in requests) {
            slots.TryGetValue(name,out var image);
            if (op=="save") {
                if (image==null) slots.Add(name,image=new Checkpoint(state.Length));
                image.Save(state);
                saves++;
            } else if (image==null) Console.Error.WriteLine($"There is no save called \"{name}\"");
            else {
                current??=new byte[info.keep.Sum(field=>field[1])];
                int at=0;
                foreach (var field in info.keep) {
                    Memory.Slice(field[0],field[1]).CopyTo(current.AsSpan(at));
                    at+=field[1];
                }
                image.Restore(state);
                at=0;
                foreach (var field in info.keep) {
                    current.AsSpan(at,field[1]).CopyTo(Memory[field[0]..]);
                    at+=field[1];
                }
                loads++;
            }
        }
        requests.Clear();
    }

    public void Replay(int frames,bool trace,bool state) {
        if (frames<1) throw new ArgumentException("Expected a positive frame count");
        var samples=trace ? null : new double[frames];
        if (!trace) for (int i=0;i<60;i++) { Tick(); Input(null,60); }
        using var process=Process.GetCurrentProcess();
        double cpuStart=process.TotalProcessorTime.TotalMilliseconds;
        long startTime=Stopwatch.GetTimestamp();
        long bytes=GC.GetAllocatedBytesForCurrentThread();
        long previous=bytes;
        int allocatingFrames=0;
        for (int i=0;i<frames;i++) {
            long start=Stopwatch.GetTimestamp();
            Tick();
            Input(null,60);
            if (trace) {
                var commands=new List<object[]>();
                for (int j=0;j<Count;j++) {
                    int first=offsets[j],end=j+1<Count?offsets[j+1]:used;
                    var row=new object[end-first];
                    for (int k=first;k<end;k++) row[k-first]=(object)values[k].Text??values[k].Number;
                    commands.Add(row);
                }
                Console.WriteLine(JsonSerializer.Serialize(new {commands,saves,loads}));
            } else {
                samples[i]=Stopwatch.GetElapsedTime(start).TotalMilliseconds;
                long now=GC.GetAllocatedBytesForCurrentThread();
                if (now!=previous) allocatingFrames++;
                previous=now;
            }
        }
        if (trace) {
            if (state) Console.WriteLine(Convert.ToBase64String(Memory));
            return;
        }
        long allocatedBytes=GC.GetAllocatedBytesForCurrentThread()-bytes;
        double elapsedMs=Stopwatch.GetElapsedTime(startTime).TotalMilliseconds;
        process.Refresh();
        double measuredCpuMs=process.TotalProcessorTime.TotalMilliseconds-cpuStart;
        Array.Sort(samples);
        double Pick(double p) => samples[(int)Math.Ceiling(p*frames)-1];
        long checkpointBytes=slots.Values.Sum(s=>s.Capacity);
        Console.WriteLine(JsonSerializer.Serialize(new {frames,medianMs=Pick(.5),p95Ms=Pick(.95),allocatedBytes,checkpointBytes,
            allocatingFrames,elapsedMs,measuredCpuMs,corePercent=100*measuredCpuMs/elapsedMs,
            linearBytes=info.bytes,peakWorkingSetBytes=process.PeakWorkingSet64,privateBytes=process.PrivateMemorySize64,
            cpuMs=process.TotalProcessorTime.TotalMilliseconds}));
    }
}

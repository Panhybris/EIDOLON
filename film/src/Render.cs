// Turns one moment into a picture: solids to triangles, triangles to a ray tracing structure, light, lens, film.
using System.Numerics; using System.Runtime.InteropServices; using V = System.Numerics.Vector3;
namespace EidolonFilm;
[StructLayout(LayoutKind.Sequential, Pack = 4)] public struct FrameData { public V cam; public float time; public V right; public float lens; public V up; public float focus; public V fwd; public float aperture; public int W, H, spp, seed; public V keyDir; public float keySoft; public V keyCol; public float fog; public V skyLow; public float fogHeight; public V skyHigh; public int nLamps; public float exposure, bloom, grain, vignette; public int frame, people, set, bounces; public V fogCol; public float wet; public V boxA; public float stainOn; public V boxB; public float rain; public float bend, clay; public ulong glowList, glowDensity; public int nGlow, nSplat; public ulong dust, shots, clouds;
    public ulong lantern; }
[StructLayout(LayoutKind.Sequential, Pack = 4)] struct InstData { public ulong vtx, idx, att; public float tint; public uint seed; public int kind, who; public Vector4 surface, finish; }
[StructLayout(LayoutKind.Sequential, Pack = 4)] unsafe struct TInst { public fixed float m[12]; public uint idMask, sbt; public ulong blas; }
record struct Push(int a, int b, int c, int d);
[StructLayout(LayoutKind.Sequential, Pack = 4)] struct GlowData { public float upTo; public uint thing, triangles; public ulong areas; public V x, y, z, at; }
public class GMesh { public Buf areas; public float area; public Buf v, ix, at; public Accel blas; public int nt, cap; }
// Each material instance references one uploaded mesh.
public class Thing { public bool hidden, flesh; public int kind=3;
    public int unseen; // 1: not by the camera, 2: nor in a mirror
    public ulong textureAddress;
    public float[] splats;
    public Vector4 surface, finish;
    public Mesh mesh;
    public GMesh g;
    public Matrix4x4 m=Matrix4x4.Identity;
    public float tint=1;
    public uint seed;
}
public record struct Light(V p, float r, V c, V across=default, V vertical=default, float beam=0);
public class Shot { public V cam, look; public float fov = 40, focus = 0, aperture = 0, roll = 0, lens = 0; public V rt, up; public Vector2 shift; /* a picture cut out of a wider one: how far its middle lies from where the lens points */ public Shot() { } public Shot(V c, V l, float f) { cam = c; look = l; fov = f; } }
/// everything the picture needs for one moment
public class Moment {
    public Matrix4x4[] transforms;
    public float time;
    public List<Light> lights=[];
}
public unsafe class Renderer {
    public Action<float> UpdateWater;
    public readonly Gpu g=new();
    readonly Pipe post;
    Pipe trace;
    Pipe shoot, glassy, cloudy, folk;
    public bool people; double perRow=8;
    bool Layered => people || Environment.GetEnvironmentVariable("EIDOLON_PEOPLE") == "1";
    Buf frameB, instB, tinst, horizonB, lampB, acc, aux, aux2, outp, pyr, hairB;
    Accel tlas;
    int W,H,tcap,instanceCapacity=256;
    public FrameData F;
    public List<Thing> things=[];
    public bool denoise=true;
    // Milliseconds for one line of one sample, as measured so far.
    double perLine=.2;
    // An editor may not want a picture any more while it is still being drawn. Then there is none.
    public Func<bool> Unwanted; public double piece=300;
    // Masters carry 16 bits for each colour instead of 8. Set it before the first picture.
    public bool deep;
    // Programs for films with fog, darkness, night or many lamps, each made when it is first needed.
    readonly Dictionary<string,Pipe> lit=[];
    public const int LAMPS=1024;
    Pipe Lit(string name)=>lit.TryGetValue(name,out var p)?p:lit[name]=g.Shader(Path.Combine(AppContext.BaseDirectory,"shaders",name+".spv"));
    public Renderer() {
        string sh = Path.Combine(AppContext.BaseDirectory, "shaders");
        post=g.Shader(Path.Combine(sh,"post.spv"));
        frameB=g.Make((ulong)sizeof(FrameData),true);
        instB=g.Make((ulong)instanceCapacity*(ulong)sizeof(InstData),true);
        lampB=g.Make(2*LAMPS*32,true);
        tinst=g.Make((ulong)instanceCapacity*64,true);
    }
    // For an editor: the next film comes to the same renderer, which keeps its programs.
    public void Forget() {
        g.Leave(horizonB);g.scene=[];
        acc=aux=aux2=outp=pyr=hairB=glowB=densityB=shotsB=chanceB=headsB=raysB=null;tlas=null;tcap=0;W=H=0;
        balls.Clear();things=[];UpdateWater=null;people=false;perRow=8;perLine=.2;F=default;
        if(instB.h==0){instB=g.Make((ulong)instanceCapacity*(ulong)sizeof(InstData),true);g.Bind(2,instB);}
        if(tinst.h==0)tinst=g.Make((ulong)instanceCapacity*64,true);
    }
    void Size(int w, int h) { if (w == W && h == H) return; foreach (var b in new[] { acc, aux, aux2, outp, pyr }) g.Free(b); W = w; H = h; ulong n = (ulong)(w * h); acc = g.Make(n * 16); aux = g.Make(n * 16); aux2 = g.Make(n * 16); outp = g.Make(n * (deep ? 8u : 4u)); pyr = g.Make(n * 16 * 5 / 2); g.Bind(1, frameB); g.Bind(2, instB); g.Bind(3,horizonB??frameB);
        g.Bind(4,lampB); g.Bind(5,acc); g.Bind(6,aux); g.Bind(7,aux2); g.Bind(8,outp); g.Bind(9,pyr); g.Bind(14,frameB); g.Bind(15,frameB);
        // Films with people keep hair in a layer of its own.
        g.Free(hairB);hairB=null;
        if(Layered){hairB=g.Make(n*64);g.Bind(14,hairB);}
    }
    void Build(Moment o) {
        int required=things.Count;
        if (required > instanceCapacity) {
            if (required > 0xffffff) throw new InvalidOperationException("Too many ray tracing instances");
            instanceCapacity = checked((int)BitOperations.RoundUpToPowerOf2((uint)required));
            g.Free(instB); g.Free(tinst);
            instB = g.Make((ulong)instanceCapacity * (ulong)sizeof(InstData), true);
            tinst = g.Make((ulong)instanceCapacity * 64, true);
            g.Bind(2, instB);
        }
        int k = 0; var TI = (TInst*)tinst.map; var ID = (InstData*)instB.map;
        void Add(Matrix4x4 m, ulong blas, InstData d, uint mask) { TInst* t = TI + k; t->m[0] = m.M11; t->m[1] = m.M21; t->m[2] = m.M31; t->m[3] = m.M41; t->m[4] = m.M12; t->m[5] = m.M22; t->m[6] = m.M32; t->m[7] = m.M42; t->m[8] = m.M13; t->m[9] = m.M23; t->m[10] = m.M33; t->m[11] = m.M43; t->idMask = (uint)k | mask << 24; t->sbt = 0; t->blas = blas; ID[k++] = d; }
        foreach(var t in things){
            bool wet=t.finish.W==7 && (t.seed & 0x40000000u)!=0;
            Add(t.m,t.g.blas.addr,new InstData {
                vtx=t.g.v.addr,idx=t.g.ix.addr,
                att=t.textureAddress!=0?t.textureAddress:t.g.at.addr,
                tint=t.tint,seed=t.seed,kind=t.kind,who=k,surface=t.surface,finish=t.finish
            },t.hidden?0u:t.unseen>0?(t.unseen==1?2u:1u)|(wet?0x10u:t.flesh?4u:0u):t.splats!=null?0x80u:wet?0x50u:t.flesh?0x44u:0x40u);
        }
        Glows();
        if (tlas != null && k > tcap) { g.Free(tlas.buf); g.Free(tlas.scratch); tlas = null; } bool fresh = tlas == null; if (fresh) tcap = k; g.Begin(); tlas = g.Tlas(tinst, k, tlas); g.End(); g.Bind(tlas);
        F.nLamps = Math.Min(F.lantern!=0 ? LAMPS : 24, o.lights.Count); int second = Math.Max(24, F.nLamps); float* lp = (float*)lampB.map; for (int i = 0; i < F.nLamps; i++) { var q = o.lights[i]; lp[i * 8] = q.p.X; lp[i * 8 + 1] = q.p.Y; lp[i * 8 + 2] = q.p.Z; lp[i * 8 + 3] = q.r; lp[i * 8 + 4] = q.c.X; lp[i * 8 + 5] = q.c.Y; lp[i * 8 + 6] = q.c.Z; lp[i * 8 + 7] = q.beam<0 ? 3f : q.beam==2 ? 4f : q.beam==3 ? 5f : q.across==default ? 0f : q.beam>0 ? 2f : 1f;
            // Each light has a second slot for the full edge vectors of the emitter.
            if(q.across!=default) {
                int extra=(i+second)*8;
                *(V*)(lp+extra)=q.across;
                *(V*)(lp+extra+4)=q.vertical;
                lp[extra+3]=q.beam;
                if(q.beam==2){lp[extra+3]=q.vertical.X;lp[extra+4]=q.vertical.Y;}
            }
        }
    }
    // Light sent out from the lamps towards glass, for the bright patterns it throws.
    const int RAYS=1<<22;
    Buf shotsB, chanceB, headsB, raysB;
    readonly Dictionary<Mesh,(V mid,float radius)> balls=[];
    static float Reach(Matrix4x4 m)=>MathF.Sqrt(MathF.Max(new V(m.M11,m.M12,m.M13).LengthSquared(),MathF.Max(new V(m.M21,m.M22,m.M23).LengthSquared(),new V(m.M31,m.M32,m.M33).LengthSquared())));
    void Aim() {
        F.shots=0;
        // The photon pass is compiled for triangle hits only. A hair hit in a
        // people scene has a strand index and cannot be decoded as a triangle.
        // The people shader still traces transmission and reflection in glass.
        if(F.set!=3||F.nLamps==0||people)return;
        var glass=new List<Vector4>();
        foreach(var t in things)if(t.finish.W==13&&!t.hidden&&t.mesh!=null){
            if(!balls.TryGetValue(t.mesh,out var ball)){
                V mid=(t.mesh.lo+t.mesh.hi)/2;float r=0;
                for(int i=0;i<t.mesh.nv;i++)r=MathF.Max(r,V.DistanceSquared(mid,t.mesh.v[i].p));
                balls[t.mesh]=ball=(mid,MathF.Sqrt(r));
            }
            glass.Add(new(V.Transform(ball.mid,t.m),ball.radius*Reach(t.m)*1.0001f));
        }
        if(glass.Count==0)return;
        if(glass.Count>64){
            // One ball around all the smaller pieces takes the last place.
            glass=[..glass.OrderByDescending(b=>b.W)];V mid=default;float r=0;
            foreach(var b in glass.Skip(63))mid+=new V(b.X,b.Y,b.Z);mid/=glass.Count-63;
            foreach(var b in glass.Skip(63))r=MathF.Max(r,V.Distance(mid,new(b.X,b.Y,b.Z))+b.W);
            glass=[..glass.Take(63),new(mid,r)];
        }
        // Pick a lamp and a piece of glass by the light the one sends the other.
        int n=glass.Count;var chance=new float[Math.Max(24,F.nLamps)*64];double sum=0;float* lamp=(float*)lampB.map;
        for(int j=0;j<F.nLamps;j++)for(int i=0;i<n;i++){
            // The sun (3) is aimed straight at the glass. Its own width does not count.
            float* l=lamp+8*j;float power=MathF.Max(l[4],MathF.Max(l[5],l[6])),r=glass[i].W+(l[7]==3?0:l[3]);
            double d2=V.DistanceSquared(new(l[0],l[1],l[2]),new(glass[i].X,glass[i].Y,glass[i].Z));
            sum+=power*(d2<=r*r?2:1-Math.Sqrt(Math.Max(0,1-(double)r*r/d2)));chance[j*n+i]=(float)sum;
            if(!(sum>=0))return;
        }
        if(!(sum>0))return;
        double total=sum;for(int k=0;k<F.nLamps*n;k++)chance[k]=(float)(chance[k]/total);
        if(F.lantern==0)shoot??=g.Shader(Path.Combine(AppContext.BaseDirectory,"shaders","photons.spv"));
        if(F.lantern==0)glassy??=g.Shader(Path.Combine(AppContext.BaseDirectory,"shaders","glass.spv"));
        shotsB??=g.Make(2048,true);if(chanceB!=null&&chanceB.size<(ulong)chance.Length*4){g.Free(chanceB);chanceB=null;}chanceB??=g.Make((ulong)chance.Length*4,true);headsB??=g.Make(8UL<<20);raysB??=g.Make(32UL*RAYS);
        chance.AsSpan().CopyTo(new Span<float>(chanceB.map,chance.Length));
        float spread=1.5f*F.lens/W,far=glass.Max(b=>V.Distance(F.cam,new(b.X,b.Y,b.Z))+MathF.Min(b.W,V.Distance(F.cam,new(b.X,b.Y,b.Z))));
        var head=(ulong*)shotsB.map;head[0]=headsB.addr;head[1]=raysB.addr;head[2]=chanceB.addr;
        var f=(float*)shotsB.map+9;f[0]=MathF.Max(.001f,3*spread*far);f[1]=spread;((int*)f)[2]=n;
        for(int i=0;i<n;i++)((Vector4*)(f+3))[i]=glass[i];
        F.shots=shotsB.addr;
    }
    void Shoot(int pass) {
        g.Begin();g.Fill(headsB,0);g.Barrier();
        g.Dispatch(F.lantern!=0?Lit("photons_lights"):shoot,new Push(pass,0,0,RAYS),256,256);g.Barrier();g.End();
    }
    Buf glowB, densityB;
    // List every glowing object so the kernel can aim at it. Objects are picked
    // by emitted power and triangles by area. The kernel divides by the exact
    // chance of each pick, so a stretched object only adds noise, never error.
    void Glows() {
        F.nGlow=0;
        var lit=new List<(int index,float power)>();
        double total=0;
        for(int i=0;i<things.Count;i++){
            var t=things[i];
            if(t.finish.Z<=0||t.mesh==null)continue;
            if(t.g.areas==null){
                var m=t.mesh;var sums=new float[m.nt];double sum=0;
                for(int j=0;j<m.nt;j++){
                    V a=m.v[m.ix[3*j]].p;
                    sum+=.5*V.Cross(m.v[m.ix[3*j+1]].p-a,m.v[m.ix[3*j+2]].p-a).Length();
                    sums[j]=(float)sum;
                }
                t.g.area=(float)sum;
                for(int j=0;j<m.nt;j++)sums[j]/=t.g.area;
                t.g.areas=g.Upload<float>(sums);
            }
            float power=MathF.Max(t.surface.X,MathF.Max(t.surface.Y,t.surface.Z))*t.finish.Z
                *t.g.area*MathF.Pow(MathF.Abs(t.m.GetDeterminant()),2f/3);
            if(!(power>0)||!float.IsFinite(power))continue;
            lit.Add((i,power));total+=power;
        }
        if(lit.Count==0)return;
        ulong list=(ulong)(lit.Count*sizeof(GlowData)),chance=(ulong)things.Count*4;
        if(glowB==null||glowB.size<list){g.Free(glowB);glowB=g.Make(list*2,true);}
        if(densityB==null||densityB.size<chance){g.Free(densityB);densityB=g.Make(chance*2,true);}
        var row=(GlowData*)glowB.map;var density=(float*)densityB.map;
        new Span<float>(density,things.Count).Clear();
        double upTo=0;
        for(int i=0;i<lit.Count;i++){
            var (index,power)=lit[i];var mesh=things[index].g;var m=things[index].m;
            upTo+=power/total;
            row[i]=new GlowData{upTo=(float)upTo,thing=(uint)index,triangles=(uint)things[index].mesh.nt,areas=mesh.areas.addr,
                x=new(m.M11,m.M12,m.M13),y=new(m.M21,m.M22,m.M23),z=new(m.M31,m.M32,m.M33),at=m.Translation};
            density[index]=(float)(power/total)/mesh.area;
        }
        F.nGlow=lit.Count;F.glowList=glowB.addr;F.glowDensity=densityB.addr;
    }
    // Binding 3 carries the linear upper hemisphere when present.
    public void SetHorizon(Half[] channels) {
        const int area=2048*512;
        if(channels.Length!=3*area)throw new InvalidDataException("Invalid horizon dimensions");
        horizonB ??= g.Make(area*16,true);
        var pixels=new Span<Vector4>(horizonB.map,area);
        for(int i=0;i<area;i++) pixels[i]=new Vector4((float)channels[i+2*area],
            (float)channels[i],(float)channels[i+area],1);
    }
    /// A drawn look for the finished picture, 0 for none, and its numbers: how strong, how
    /// bold the lines, how large dots and strokes, and how many frames a line keeps still
    /// before it is drawn anew, 0 for lines that never move by themselves.
    /// The picture drawn last, once more in another look. The light is not worked out again.
    public byte[] Again(int look,int spp,int frame) {
        int had=style;style=look;g.Begin();g.Dispatch(post,new Push(2,look,spp,StyleNumbers(frame)),(W+7)/8,(H+7)/8);g.End();style=had;var o=new byte[W*H*4];g.Read<byte>(outp,o);return o;
    }
    public int style; public float styleMuch=1, styleBold=1, styleSize=1; public int boil;
    public static readonly string[] Styles=["","anime","cartoon","comic","manga","pencil","watercolour","oil","pixel","cutout","charcoal","cel"];
    int StyleNumbers(int frame) {
        static int Byte(float v)=>Math.Clamp((int)MathF.Round(v),0,255);
        return style==0?0:Byte(styleMuch*127)|Byte(styleBold*64)<<8|Byte(styleSize*64)<<16|(boil>0?1+frame/boil%126:0)<<24|(Layered?1<<31:0);
    }
    // Resolve true scene-linear radiance before the display transform.
    public Vector4[] Radiance(int spp) {
        var pixels = new Vector4[W*H];
        g.Read<Vector4>(acc, pixels);
        for (int i=0; i<pixels.Length; i++) pixels[i] /= spp;
        return pixels;
    }
    /// draws a frame; giving several moments blurs what moves between them, as an open shutter does
    public byte[] Draw(IReadOnlyList<Moment> ms, IReadOnlyList<Shot> cams, int w, int h, int spp, int frame = 0) { if (W > 0) perLine *= (double)w / W; else perLine *= Math.Max(1, w / 1920.0); Size(w, h); int per = Math.Max(1, spp / ms.Count); spp = per * ms.Count; int G8(int v) => (v + 7) / 8;
        for (int i = 0; i < ms.Count; i++) { var c = cams[Math.Min(i, cams.Count - 1)]; V fw = V.Normalize(c.look - c.cam), rt = V.Normalize(V.Cross(fw, V.UnitY)), up = V.Cross(rt, fw); if (c.roll != 0) { (rt, up) = (rt * MathF.Cos(c.roll) + up * MathF.Sin(c.roll), up * MathF.Cos(c.roll) - rt * MathF.Sin(c.roll)); } F.lens = 2 * MathF.Tan(c.fov * MathF.PI / 360); if (c.lens > 0) { F.lens = c.lens; rt = c.rt; up = c.up; fw += rt * c.shift.X + up * c.shift.Y; } F.cam = c.cam; F.fwd = fw; F.right = rt; F.up = up; F.focus = c.focus > 0 ? c.focus : V.Distance(c.cam, c.look); F.aperture = c.aperture; F.W = w; F.H = h; F.spp = spp; F.time = ms[i].time; F.frame = frame;
            if (ms[i].transforms is {} matrices)
                for(int j=0;j<things.Count;j++) things[j].m=matrices[j];
            UpdateWater?.Invoke(ms[i].time);
            Build(ms[i]); Aim(); *(FrameData*)frameB.map = F;
            if (F.clouds != 0 && F.lantern == 0) cloudy ??= g.Shader(Path.Combine(AppContext.BaseDirectory, "shaders", "clouds.spv"));
            if (Layered) { if (!Patient(i * per, per, spp, w, h)) return null; continue; }
            if (F.lantern == 0) trace??=g.Shader(Path.Combine(AppContext.BaseDirectory,"shaders","studio.spv"));
            // Always the same share of samples at once, so that a film comes out the same every time.
            // Only the number of lines at once follows the speed of the card.
            for (int s = 0, n; s < per; s += n) {
                n = Math.Min(F.shots != 0 ? 4 : 16, per - s); if (F.shots != 0) Shoot(i * per + s);
                for (int y = 0, rows = 32; y < h; y += rows) {
                    if (Unwanted?.Invoke() == true) return null;
                    rows = Math.Clamp((int)(piece / Math.Max(1e-5, perLine * n)) / 8 * 8, 8, Math.Min(rows * 4, (h + 7) / 8 * 8));
                    g.Begin(); g.Dispatch(F.lantern != 0 ? Lit(F.clouds != 0 ? "lights_clouds" : "lights") : F.clouds != 0 ? cloudy : F.shots != 0 ? glassy : trace, new Push(i * per + s, n, y, spp), G8(w), G8(rows)); g.Barrier(); g.End();
                    double cost = g.lastMs / (rows * n); perLine = cost > perLine ? cost : perLine * .8 + cost * .2;
                }
            } }
        g.Begin(); g.Dispatch(post, new Push(4, Layered?23:0, spp, denoise?0:1), G8(w), G8(h)); g.Barrier(); int it = 0; if (denoise) for (; it < 3; it++) { g.Dispatch(post, new Push(3, people?23:22, spp, it), G8(w), G8(h)); g.Barrier(); } if (Layered && denoise) foreach (var (mode, turn) in new[] { (12, 0), (10, 0), (10, 1), (11, 0) }) { g.Dispatch(post, new Push(mode, 23, spp, turn), G8(w), G8(h)); g.Barrier(); }
        else g.Dispatch(post, new Push(5, 0, spp, it), G8(w), G8(h)); g.Barrier(); g.End();
        if ((it & 1) == 1) { } int lv = 1; while ((Math.Min(w, h) >> (lv + 1)) > 6 && lv < 8) lv++; g.Begin(); for (int i = 1; i <= lv; i++) { g.Dispatch(post, new Push(0, i, spp, 0), G8(w >> i) + 1, G8(h >> i) + 1); g.Barrier(); }
        // Diffraction reads the untouched highlight pyramid before upsampling.
        // Reuse the denoiser's spare ping-pong plane for both quarter-size maps.
        if(F.set==3 && F.bloom>0 && F.bend>0 && Math.Min(w,h)>=128){
            int qw=w/4,qh=h/4,tilesX=(qw+15)/16,tilesY=(qh+15)/16;
            void Pass(int mode,int x,int y){
                g.Dispatch(post,new Push(mode,2,0,0),G8(x),G8(y));
                g.Barrier();
            }
            Pass(6,qw,qh);                 // bright cores
            Pass(8,tilesX,tilesY);         // nonempty tiles
            Pass(9,tilesX,tilesY);         // expand by the longest ray
            Pass(7,qw,qh);                 // diffraction in affected tiles
        }
        for (int i = lv - 1; i >= 1; i--) { g.Dispatch(post, new Push(1, i, spp, 0), G8(w >> i) + 1, G8(h >> i) + 1); g.Barrier(); } g.Dispatch(post, new Push(2, style, spp, style == 0 ? (deep ? 1 : 0) : StyleNumbers(frame)), G8(w), G8(h)); g.End(); var o = new byte[w * h * (deep ? 8 : 4)]; g.Read<byte>(outp, o); return o; }
    // Light in skin and hair takes many steps. Keep each piece of work far below
    // the two seconds after which Windows restarts the graphics card.
    bool Patient(int from, int per, int spp, int w, int h) {
        if (F.lantern == 0) folk ??= g.Shader(Path.Combine(AppContext.BaseDirectory, "shaders", "people" + (g.roundStrands ? "_round" : "") + (F.clouds != 0 ? "_clouds" : "") + ".spv"));
        double most = Math.Min(250, piece);
        for (int s = 0; s < per;) {
            int n = Math.Min(4, per - s);
            if (F.shots != 0) Shoot(from + s);
            for (int y = 0, rows = 32; y < h; y += rows) {
                if (Unwanted?.Invoke() == true) return false;
                rows = Math.Clamp((int)(most / Math.Max(.0001, perRow * n)) / 8 * 8, 8, Math.Min(rows * 4, (h + 7) / 8 * 8));
                g.Begin(); g.Dispatch(F.lantern != 0 ? Lit("people" + (g.roundStrands ? "_round" : "") + "_lights" + (F.clouds != 0 ? "_clouds" : "")) : folk, new Push(from + s, n, y, spp), (w + 7) / 8, (rows + 7) / 8); g.Barrier(); g.End();
                double cost = g.lastMs / (rows * n);
                if (Environment.GetEnvironmentVariable("EIDOLON_TIMES") != null) Console.Error.WriteLine($"sample {from + s}+{n} row {y}+{rows}: {g.lastMs:0.0} ms");
                perRow = cost > perRow ? cost : perRow * .8 + cost * .2;
            }
            s += n;
        }
        return true;
    }
    public static void Png(string path, byte[] rgba, int w, int h, bool fast=false) { // written by hand so no imaging library is involved
        var raw = new byte[h * (w * 3 + 1)]; for (int y = 0; y < h; y++) { int o = y * (w * 3 + 1); raw[o++] = 1; int pr = 0, pg = 0, pb = 0; for (int x = 0; x < w; x++) { int i = (y * w + x) * 4; int r = rgba[i], gg = rgba[i + 1], b = rgba[i + 2]; raw[o++] = (byte)(r - pr); raw[o++] = (byte)(gg - pg); raw[o++] = (byte)(b - pb); pr = r; pg = gg; pb = b; } } using var ms = new MemoryStream(); using (var z = new System.IO.Compression.ZLibStream(ms, fast ? System.IO.Compression.CompressionLevel.Fastest : System.IO.Compression.CompressionLevel.Optimal, true)) z.Write(raw);
        using var fs = File.Create(path); fs.Write([137, 80, 78, 71, 13, 10, 26, 10]); void Chunk(string n, byte[] d) { var t = System.Text.Encoding.ASCII.GetBytes(n); Span<byte> b = stackalloc byte[4]; System.Buffers.Binary.BinaryPrimitives.WriteInt32BigEndian(b, d.Length); fs.Write(b); fs.Write(t); fs.Write(d); uint c = 0xffffffff; foreach (var q in t) c = Tab[(c ^ q) & 255] ^ c >> 8; foreach (var q in d) c = Tab[(c ^ q) & 255] ^ c >> 8; System.Buffers.Binary.BinaryPrimitives.WriteUInt32BigEndian(b, ~c); fs.Write(b); } var hd = new byte[13]; System.Buffers.Binary.BinaryPrimitives.WriteInt32BigEndian(hd, w); System.Buffers.Binary.BinaryPrimitives.WriteInt32BigEndian(hd.AsSpan(4), h); hd[8] = 8; hd[9] = 2; Chunk("IHDR", hd); Chunk("IDAT", ms.ToArray()); Chunk("IEND", []); }
    /// The same with 16 bits for each colour, from the deep picture of Draw.
    public static void Png16(string path, byte[] deep, int w, int h) {
        var raw = new byte[h * (w * 6 + 1)];
        Parallel.For(0, h, y => {
            int o = y * (w * 6 + 1); raw[o++] = 1; Span<byte> before = stackalloc byte[6]; before.Clear();
            for (int x = 0; x < w; x++) { int i = (y * w + x) * 8; for (int c = 0; c < 3; c++) { byte hi = deep[i + 2 * c + 1], lo = deep[i + 2 * c]; raw[o++] = (byte)(hi - before[2 * c]); raw[o++] = (byte)(lo - before[2 * c + 1]); before[2 * c] = hi; before[2 * c + 1] = lo; } }
        });
        using var ms = new MemoryStream(); using (var z = new System.IO.Compression.ZLibStream(ms, System.IO.Compression.CompressionLevel.Fastest, true)) z.Write(raw);
        using var fs = File.Create(path); fs.Write([137, 80, 78, 71, 13, 10, 26, 10]);
        void Chunk(string n, byte[] d) { var t = System.Text.Encoding.ASCII.GetBytes(n); Span<byte> b = stackalloc byte[4]; System.Buffers.Binary.BinaryPrimitives.WriteInt32BigEndian(b, d.Length); fs.Write(b); fs.Write(t); fs.Write(d); uint c = 0xffffffff; foreach (var q in t) c = Tab[(c ^ q) & 255] ^ c >> 8; foreach (var q in d) c = Tab[(c ^ q) & 255] ^ c >> 8; System.Buffers.Binary.BinaryPrimitives.WriteUInt32BigEndian(b, ~c); fs.Write(b); }
        var hd = new byte[13]; System.Buffers.Binary.BinaryPrimitives.WriteInt32BigEndian(hd, w); System.Buffers.Binary.BinaryPrimitives.WriteInt32BigEndian(hd.AsSpan(4), h); hd[8] = 16; hd[9] = 2; Chunk("IHDR", hd); Chunk("IDAT", ms.ToArray()); Chunk("IEND", []);
    }
    /// The open light itself, before the print: an OpenEXR picture with half floats, packed sixteen lines at a time.
    public static void Exr(string path, Vector4[] px, int w, int h) {
        using var fs = File.Create(path); using var o = new BinaryWriter(fs);
        void Text(string t) { o.Write(System.Text.Encoding.ASCII.GetBytes(t)); o.Write((byte)0); }
        void Entry(string name, string kind, int size) { Text(name); Text(kind); o.Write(size); }
        o.Write(20000630); o.Write(2);
        Entry("channels", "chlist", 3 * 18 + 1); foreach (var c in new[] { "B", "G", "R" }) { Text(c); o.Write(1); o.Write(0); o.Write(1); o.Write(1); } o.Write((byte)0);
        Entry("compression", "compression", 1); o.Write((byte)3);
        foreach (var box in new[] { "dataWindow", "displayWindow" }) { Entry(box, "box2i", 16); o.Write(0); o.Write(0); o.Write(w - 1); o.Write(h - 1); }
        Entry("lineOrder", "lineOrder", 1); o.Write((byte)0); Entry("pixelAspectRatio", "float", 4); o.Write(1f); Entry("screenWindowCenter", "v2f", 8); o.Write(0f); o.Write(0f); Entry("screenWindowWidth", "float", 4); o.Write(1f); o.Write((byte)0);
        int blocks = (h + 15) / 16; var data = new byte[blocks][];
        Parallel.For(0, blocks, b => {
            int y0 = b * 16, rows = Math.Min(16, h - y0), n = rows * w * 6; var plain = new byte[n]; int at = 0;
            for (int y = y0; y < y0 + rows; y++) for (int c = 2; c >= 0; c--) for (int x = 0; x < w; x++) { var p = px[y * w + x]; BitConverter.TryWriteBytes(plain.AsSpan(at), (Half)Math.Clamp(c == 0 ? p.X : c == 1 ? p.Y : p.Z, -65504f, 65504f)); at += 2; }
            // The format wants low and high bytes apart, and then the steps from one byte to the next.
            var apart = new byte[n]; for (int i = 0, lo = 0, hi = (n + 1) / 2; i < n; i++) { if ((i & 1) == 0) apart[lo++] = plain[i]; else apart[hi++] = plain[i]; }
            for (int i = n - 1; i > 0; i--) apart[i] = (byte)(apart[i] - apart[i - 1] + 128);
            using var ms = new MemoryStream(); using (var z = new System.IO.Compression.ZLibStream(ms, System.IO.Compression.CompressionLevel.Fastest, true)) z.Write(apart);
            data[b] = ms.Length < n ? ms.ToArray() : plain;
        });
        long place = fs.Position + 8L * blocks; foreach (var d in data) { o.Write(place); place += 8 + d.Length; }
        for (int b = 0; b < blocks; b++) { o.Write(b * 16); o.Write(data[b].Length); o.Write(data[b]); }
    }
    static readonly uint[] Tab = Enumerable.Range(0, 256).Select(i => { uint c = (uint)i; for (int k = 0; k < 8; k++) c = (c & 1) != 0 ? 0xedb88320 ^ c >> 1 : c >> 1; return c; }).ToArray();
}

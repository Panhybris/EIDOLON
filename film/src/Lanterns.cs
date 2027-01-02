using System.Runtime.InteropServices;
using V = System.Numerics.Vector3;
namespace EidolonFilm;
// Spotlights, flames, fog, darkness, things that are not seen, lamps for chosen things and the
// night sky. Films that use one of them, or more than 24 lamps, are drawn by programs of their own
// (lights.spv and its family), so every other film keeps its exact pictures and its speed.
public sealed unsafe class Lanterns {
    public const uint Tag=0x4554494C;
    [StructLayout(LayoutKind.Sequential,Pack=4)] struct Head {
        public int darks,fogs,flames,span,linked,stars,side,moon;
        public ulong dark,fog,flame,kin,link,cell,star,face;
        public V east,north,toward;public float wide;public V shine;public float gain;public V ground;public float own;
    }
    const int DARK=5,BANK=12,TONGUE=9,MOST=256;
    readonly record struct Flame(int light,int thing,V at,float tall,float seed,float[] track);
    float[] darks,banks;float[][] darkLevels,bankLevels;
    Flame[] flames;
    readonly List<(Thing thing,int how)> unseen=[];
    readonly List<(int light,V way,float outer,float inner)> spots=[];
    uint[] kin,link,cells;float[] stars,face;
    Head head=new(){moon=-1};
    Buf headB,darkB,bankB,flameB;int frames;float gain;
    public static Lanterns Read(BinaryReader rdr,Stream stream,List<Thing> objects,int lights,int frames){
        static void Check(bool ok,string why){if(!ok)throw new InvalidDataException("EID1: "+why);}
        int Count(int min,int max){int n=rdr.ReadInt32();Check(n>=min&&n<=max,$"value {n} outside {min}..{max}");return n;}
        float F(){float x=rdr.ReadSingle();Check(float.IsFinite(x),"nonfinite light");return x;}
        V Vec()=>new(F(),F(),F());
        float[] Row(int n){var a=new float[n];for(int i=0;i<n;i++)a[i]=F();return a;}
        float[] Long(int n){Check(stream.Length-stream.Position>=4L*n,"truncated lights");var a=new float[n];stream.ReadExactly(MemoryMarshal.AsBytes(a.AsSpan()));foreach(float x in a)Check(float.IsFinite(x),"nonfinite light");return a;}
        uint[] Words(int n){Check(stream.Length-stream.Position>=4L*n,"truncated lights");var a=new uint[n];stream.ReadExactly(MemoryMarshal.AsBytes(a.AsSpan()));return a;}
        float[] Level()=>Count(0,1)==1?Long(frames):null;
        var l=new Lanterns{frames=frames};
        int nd=Count(0,MOST),nf=Count(0,64),nt=Count(0,MOST),ns=Count(0,lights),nu=Count(0,objects.Count);bool linked=Count(0,1)==1,sky=Count(0,1)==1;
        l.gain=F();
        l.darks=new float[nd*DARK];l.darkLevels=new float[nd][];
        for(int i=0;i<nd;i++){Row(DARK).CopyTo(l.darks,i*DARK);l.darkLevels[i]=Level();Check(l.darks[i*DARK+3]>0&&l.darks[i*DARK+4]>=0,"invalid darkness");}
        l.banks=new float[nf*BANK];l.bankLevels=new float[nf][];
        for(int i=0;i<nf;i++){Row(BANK).CopyTo(l.banks,i*BANK);l.bankLevels[i]=Level();for(int k=3;k<8;k++)Check(l.banks[i*BANK+k]>=(k==3?0:1e-6f),"invalid fog");}
        l.flames=new Flame[nt];
        for(int i=0;i<nt;i++)l.flames[i]=new(Count(0,lights-1),Count(0,objects.Count-1),Vec(),F(),F(),Long(frames*4));
        for(int i=0;i<ns;i++)l.spots.Add((Count(0,lights-1),Vec(),F(),F()));
        for(int i=0;i<nu;i++)l.unseen.Add((objects[Count(0,objects.Count-1)],Count(1,2)));
        if(linked){l.kin=Words(objects.Count);l.link=Words(2*lights);}
        if(sky){
            l.head.own=1;l.head.moon=Count(-1,lights-1);l.head.east=Vec();l.head.north=Vec();l.head.toward=Vec();l.head.wide=F();l.head.shine=Vec();l.head.ground=Vec();
            l.head.side=Count(1,1024);int n=Count(0,2_000_000);l.head.stars=n>0?1:0;
            if(n>0){l.cells=Words(l.head.side*l.head.side+1);Check(l.cells[^1]==n,"invalid stars");for(int i=1;i<l.cells.Length;i++)Check(l.cells[i]>=l.cells[i-1],"invalid stars");l.stars=Long(n*8);}
            if(l.head.moon>=0)l.face=Long(512*512);
        }
        return l;
    }
    /// What the film itself says about its lamps. The next block of the packet must not overwrite it.
    public void Lamps(Moment moment){foreach(var (i,way,outer,inner) in spots)moment.lights[i]=moment.lights[i] with {across=way,vertical=new(outer,inner,0),beam=2};foreach(var f in flames)moment.lights[f.light]=moment.lights[f.light] with {beam=3};}
    public void Upload(Renderer r){
        foreach(var (thing,how) in unseen)thing.unseen=how;
        ulong Keep<T>(T[] a) where T:unmanaged=>a is {Length:>0}?r.g.Upload<T>(a).addr:0;
        headB=r.g.Make((ulong)sizeof(Head),true);
        if(darks.Length>0)darkB=r.g.Make((ulong)darks.Length*4,true);
        if(banks.Length>0)bankB=r.g.Make((ulong)banks.Length*4,true);
        if(flames.Length>0)flameB=r.g.Make((ulong)flames.Length*TONGUE*4,true);
        head.darks=darkLevels.Length;head.fogs=bankLevels.Length;head.flames=flames.Length;head.gain=gain;
        head.dark=darkB?.addr??0;head.fog=bankB?.addr??0;head.flame=flameB?.addr??0;
        if(kin!=null){head.linked=1;head.kin=Keep(kin);head.link=Keep(link);}
        head.cell=Keep(cells);head.star=Keep(stars);head.face=Keep(face);
        r.F.lantern=headB.addr;
    }
    static float At(float[] level,float at){if(level==null)return 1;int a=(int)at,b=Math.Min(a+1,level.Length-1);return level[a]+(level[b]-level[a])*(at-a);}
    /// Runs for every moment of an open shutter, after the things have moved there.
    public void Update(Renderer r,Moment moment,float at){
        at=Math.Clamp(at,0,frames-1);int a=(int)at,b=Math.Min(a+1,frames-1);float mix=at-a;
        head.span=Math.Max(24,moment.lights.Count);
        if(darkB!=null){var v=new Span<float>(darkB.map,darks.Length);darks.CopyTo(v);for(int i=0;i<darkLevels.Length;i++)v[i*DARK+4]*=At(darkLevels[i],at);}
        if(bankB!=null){var v=new Span<float>(bankB.map,banks.Length);banks.CopyTo(v);for(int i=0;i<bankLevels.Length;i++)v[i*BANK+3]*=At(bankLevels[i],at);}
        for(int i=0;i<flames.Length;i++){
            var f=flames[i];var v=new Span<float>((float*)flameB.map+i*TONGUE,TONGUE);var t=f.track;
            float Of(int k)=>t[a*4+k]+(t[b*4+k]-t[a*4+k])*mix;
            // A flame is carried along with its candle, but it always burns upwards.
            V foot=V.Transform(f.at,r.things[f.thing].m);float tall=f.tall*Of(3);
            v[0]=foot.X;v[1]=foot.Y;v[2]=foot.Z;v[3]=tall;v[4]=Of(1)*tall;v[5]=Of(2)*tall;v[6]=Of(0);v[7]=f.seed;
            moment.lights[f.light]=moment.lights[f.light] with {p=foot+new V(.3f*v[4],.52f*tall,.3f*v[5])};
        }
        *(Head*)headB.map=head;
    }
}

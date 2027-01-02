// The clothes of one person, from the net that is worked out to the cloth that is
// drawn. The body underneath is the whole body of the model. Only clothes feel it.
using System.Diagnostics;
using System.Globalization;
using System.Numerics;
using System.Runtime.InteropServices;
using V = System.Numerics.Vector3;

namespace EidolonFilm;

public sealed class Dress {
    public readonly GltfAsset asset;
    public readonly Cloth cloth;
    readonly int[] first;                 // where each garment's points begin
    readonly Vtx[] skin, held;
    readonly PbrPart holds;               // the points that keep to the body
    readonly int[] holdAt=[];
    readonly float scale;
    /// Fills the joint matrices at a moment in frames. The share of the model's own
    /// pose is for the time before the film, when the clothes settle.
    public Action<float,float,Matrix4x4[]> pose;
    public Func<float,Matrix4x4> place;
    public int fps=24;
    const float Before=1.7f,Turning=.85f;  // seconds to get into the first pose and come to rest
    long done,began;int sub=5;bool ready;
    V[] before, after;
    Matrix4x4[] joints;
    public Dress(GltfAsset a) {
        asset=a;scale=a.normScale;
        int n=a.nets.Sum(k=>k.points.restPos.Length);first=new int[a.nets.Count];
        var x=new List<V>(n);var tri=new List<int>();var flat=new List<Vector2>();var fabric=new List<Fabric>();var hold=new List<float>();
        for(int k=0;k<a.nets.Count;k++) {
            var net=a.nets[k];first[k]=x.Count;
            foreach(int i in net.tri)tri.Add(i+x.Count);
            foreach(V p in net.points.restPos)x.Add((p-a.normOffset)*scale);
            foreach(var f in net.flat)flat.Add(f*scale);
            fabric.AddRange(net.fabric);hold.AddRange(net.hold);
        }
        cloth=new Cloth([..x],[..tri],[..flat],[..fabric],[..hold]);
        for(int k=0;k<first.Length;k++) a.nets[k].lift?.CopyTo(cloth.lift,first[k]);
        for(int k=0;k<first.Length;k++) Array.Fill(cloth.coat,k,first[k],a.nets[k].points.restPos.Length);
        skin=new Vtx[a.under.restPos.Length];
        cloth.body.tri=a.underTri;cloth.body.now=new V[skin.Length];cloth.body.was=new V[skin.Length];
        // Only the held points need to know where the body would carry them.
        holdAt=Enumerable.Range(0,x.Count).Where(i=>hold[i]>0).ToArray();
        PbrPart Of(int i,out int at){int k=first.Length-1;while(first[k]>i)k--;at=i-first[k];return a.nets[k].points;}
        int reach=a.nets[0].points.reach;
        holds=new PbrPart{skinned=true,skinIndex=0,mesh=new Mesh(),restPos=new V[holdAt.Length],restNorm=new V[holdAt.Length],reach=reach,joints0=new ushort[reach*holdAt.Length],weights0=new float[reach*holdAt.Length]};
        for(int i=0;i<holdAt.Length;i++){var p=Of(holdAt[i],out int at);holds.restPos[i]=p.restPos[at];holds.restNorm[i]=p.restNorm[at];for(int c=0;c<reach;c++){holds.joints0[reach*i+c]=p.joints0[reach*at+c];holds.weights0[reach*i+c]=p.weights0[reach*at+c];}}
        held=new Vtx[holdAt.Length];
        before=new V[x.Count];after=new V[x.Count];
    }
    void Stand(float at,float rest) {
        joints??=new Matrix4x4[asset.skins[0].joints.Length];
        pose(at,rest,joints);var m=place(at);
        var b=cloth.body;(b.now,b.was)=(b.was,b.now);
        asset.SkinInto(asset.under,joints,skin);
        for(int i=0;i<skin.Length;i++) b.now[i]=V.Transform(skin[i].p,m);
        if(holdAt.Length>0) {
            asset.SkinInto(holds,joints,held);
            for(int i=0;i<holdAt.Length;i++) cloth.goal[holdAt[i]]=V.Transform(held[i].p,m);
        }
    }
    float Rest(long step) {
        float t=(step-began)/(float)(fps*sub)/Turning;
        if(t>=1) return 0;
        t=Math.Max(0,t);return 1-t*t*t*(10+t*(6*t-15));
    }
    void Start(float at) {
        sub=Math.Max(1,(int)MathF.Ceiling(Cloth.Hertz/(float)fps-.01f));
        began=done=(long)MathF.Floor((at-Before*fps)*sub);
        float now=done/(float)sub;
        Stand(now-1f/sub,1);Stand(now,1);cloth.body.Sort();
        // The clothes lie as they were draped, on a body in the model's own pose.
        Matrix4x4 m=place(now),was=place(now-1f/sub);float h=1f/(fps*sub);
        for(int k=0;k<first.Length;k++) {
            var p=asset.nets[k].points.restPos;
            for(int i=0;i<p.Length;i++) {
                V q=(p[i]-asset.normOffset)*scale,w=V.Transform(q,m);int o=first[k]+i;
                cloth.x[o]=w;cloth.v[o]=(w-V.Transform(q,was))/h;
            }
        }
        cloth.x.CopyTo(before,0);cloth.x.CopyTo(after,0);ready=true;
    }
    /// The net at a moment in frames, in the room.
    public void At(float at,V[] x) {
        long want=ready?(long)MathF.Ceiling(at*sub-1e-4f):0;
        if(!ready||want<done-1||want>done+(long)(4*fps*sub)) {Start(at);want=(long)MathF.Ceiling(at*sub-1e-4f);}
        while(done<want) {
            done++;
            Stand(done/(float)sub,Rest(done));cloth.body.Sort();
            (before,after)=(after,before);
            // Knots come out fast while nobody looks yet, and gently in the film.
            cloth.pull=Math.Clamp((-done/(float)(fps*sub)-.25f)*4,0,1)*(3-Cloth.Gentle)+Cloth.Gentle;
            cloth.Step(1f/(fps*sub));
            // Only the last two steps are ever drawn.
            if(done>=want-1) cloth.Show(after);else cloth.x.CopyTo(after,0);
        }
        float part=Math.Clamp(at*sub-(done-1),0,1);
        for(int i=0;i<x.Length;i++) x[i]=V.Lerp(before[i],after[i],part);
    }
    V[] normal;
    /// Hangs the drawn points of a garment on its net.
    public void Cover(int garment,V[] x,Matrix4x4 back,Vtx[] to,Rider ride=null) {
        var net=asset.nets[garment];int o=first[garment],n=net.points.restPos.Length;var t=net.tri;
        normal??=new V[cloth.count];Array.Clear(normal,o,n);
        for(int k=0;k<t.Length;k+=3) {
            V a=x[o+t[k]],b=x[o+t[k+1]],c=x[o+t[k+2]],w=V.Cross(b-a,c-a);
            normal[o+t[k]]+=w;normal[o+t[k+1]]+=w;normal[o+t[k+2]]+=w;
        }
        for(int i=o;i<o+n;i++){float l=normal[i].Length();normal[i]=l>1e-12f?normal[i]/l:V.UnitY;}
        int m=to.Length;
        var mesh=asset.parts[ride?.part??net.part].mesh;float[] bind=ride?.bind??net.bind,share=ride?.share??net.share;
        var own=new V[m];
        Parallel.For(0,m,i=>{
            int a=o+(int)bind[3*i],b=o+(int)bind[3*i+1],c=o+(int)bind[3*i+2];float u=share[4*i],v=share[4*i+1],w=share[4*i+2];
            V q=V.Normalize(normal[a]*u+normal[b]*v+normal[c]*w),p=x[a]*u+x[b]*v+x[c]*w;
            // Between the points of the net the cloth is curved, not flat (Boubekeur and
            // Alexa, "Phong tessellation", 2008).
            if(a!=b&&ride==null) p-=(normal[a]*(u*V.Dot(p-x[a],normal[a]))+normal[b]*(v*V.Dot(p-x[b],normal[b]))+normal[c]*(w*V.Dot(p-x[c],normal[c])))*.75f;
            to[i].p=V.Transform(p+q*(share[4*i+3]*scale),back);own[i]=V.TransformNormal(q,back);
        });
        // The folded edges have their own shape.
        var edge=new V[m];
        for(int k=0;k<3*mesh.nt;k+=3) {
            int a=(int)mesh.ix[k],b=(int)mesh.ix[k+1],c=(int)mesh.ix[k+2];
            if(ride==null&&bind[3*a]==bind[3*a+1]&&bind[3*b]==bind[3*b+1]&&bind[3*c]==bind[3*c+1]) continue;
            V w=V.Cross(to[b].p-to[a].p,to[c].p-to[a].p);edge[a]+=w;edge[b]+=w;edge[c]+=w;
        }
        for(int i=0;i<m;i++) {
            V q=ride==null&&bind[3*i]==bind[3*i+1]||edge[i].LengthSquared()<1e-24f?own[i]:edge[i];
            to[i].n=Mesh.Pack(V.Normalize(q));
        }
    }
    /// The command that lets new clothes settle: the body starts thin inside them and
    /// grows, then they hang. Writes the net's places as plain numbers.
    public static void Drape(Func<string,string,string> opt) {
        string from=opt("in",""),to=opt("out","");
        float grow=float.Parse(opt("grow",".9"),CultureInfo.InvariantCulture),hang=float.Parse(opt("hang","2.2"),CultureInfo.InvariantCulture),thin=float.Parse(opt("thin",".3"),CultureInfo.InvariantCulture);
        var a=GltfAsset.Load(from,0,body:true);
        if(a.nets.Count==0||a.under==null) throw new InvalidDataException(from+" has no clothes with a net");
        var d=new Dress(a);var c=d.cloth;var b=c.body;
        c.turns=int.Parse(opt("turns","70"));c.fine=double.Parse(opt("fine","1e-5"),CultureInfo.InvariantCulture);float small=float.Parse(opt("small",".92"),CultureInfo.InvariantCulture);
        const float h=1f/Cloth.Hertz;int g=(int)(grow/h),n=g+(int)(hang/h);
        void Size(float s){(b.now,b.was)=(b.was,b.now);for(int i=0;i<b.now.Length;i++)b.now[i]=V.Lerp(a.underCore[i],a.under.restPos[i],s)*a.normScale-a.normOffset*a.normScale;}
        Size(thin);Size(thin);
        var held=(float[])c.hold.Clone();Array.Clear(c.hold);
        var clock=Stopwatch.StartNew();double rounds=0;
        for(int k=1;k<=n;k++) {
            float u=Math.Min(1,k/(float)g);u=u*u*(3-2*u);
            Size(thin+(1-thin)*u);b.Sort();
            if(k<=g) c.Size(small+(1-small)*u);
            c.gravity=9.81f*Math.Clamp((k-g*.8f)/(g*.2f),0,1);
            c.Step(h);rounds+=c.rounds;
            // While the body grows the cloth may not pick up speed.
            if(k<g) for(int i=0;i<c.count;i++) c.v[i]*=.90f;
            else if(k>n-60) for(int i=0;i<c.count;i++) c.v[i]*=.97f;
            if(k%40==0||k==n) {
                var (stretch,worst,deep,middle,fast,touch)=c.Look();
                Console.WriteLine(FormattableString.Invariant($"{k,4} of {n}  stretch {stretch*100:F2}% (worst {worst*100:F0}%)  in the body {deep*1000:F1} mm  speed {middle*1000:F1} / {fast*1000:F0} mm/s  touching {touch}  rounds {rounds/k:F0}  {clock.ElapsedMilliseconds/k} ms a step"));
            }
        }
        using var w=new BinaryWriter(File.Create(to));
        foreach(V p in c.x){V q=p/a.normScale+a.normOffset;w.Write(q.X);w.Write(q.Y);w.Write(q.Z);}
    }
}

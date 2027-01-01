// Clothes that hang, fold and move with the body. A garment is a net of points
// with the flat pattern it was cut from. Threads resist being stretched, the
// weave gives way on the bias, and the cloth bends but hardly stretches.
//
// Each step solves for all points together, so long steps stay calm: Baraff and
// Witkin, "Large steps in cloth simulation", 1998, with the constant bending
// matrix of Bergou and others, "A quadratic bending model for inextensible
// surfaces", 2006. Friction follows Coulomb, with the pressure of the step
// before. Written from the papers.
using System.Numerics;
using V = System.Numerics.Vector3;
using V2 = System.Numerics.Vector2;

namespace EidolonFilm;

/// The skin that clothes lie on: a surface that moves, sorted into cells.
public sealed class Flesh {
    public int[] tri;
    public V[] now, was, normal;
    const float Cell=.02f;
    public float Margin=.016f;       // everything nearer than this is found
    V low;int nx,ny,nz;int[] first=[],list=[];
    public void Sort() {
        int nt=tri.Length/3;
        normal??=new V[now.Length];Array.Clear(normal);
        V a=new(1e9f),b=new(-1e9f);
        for(int i=0;i<tri.Length;i+=3) {
            V p=now[tri[i]],q=now[tri[i+1]],r=now[tri[i+2]],n=V.Cross(q-p,r-p);
            normal[tri[i]]+=n;normal[tri[i+1]]+=n;normal[tri[i+2]]+=n;
            a=V.Min(a,V.Min(p,V.Min(q,r)));b=V.Max(b,V.Max(p,V.Max(q,r)));
        }
        for(int i=0;i<normal.Length;i++){float l=normal[i].Length();normal[i]=l>1e-12f?normal[i]/l:V.UnitY;}
        low=a-new V(Margin);V size=(b-a+new V(2*Margin))/Cell;nx=(int)size.X+1;ny=(int)size.Y+1;nz=(int)size.Z+1;
        int cells=nx*ny*nz;
        if(first.Length<cells+1) first=new int[cells+1];else Array.Clear(first);
        for(int turn=0;turn<2;turn++) {
            for(int t=0;t<nt;t++) {
                V p=now[tri[3*t]],q=now[tri[3*t+1]],r=now[tri[3*t+2]];
                V lo=(V.Min(p,V.Min(q,r))-new V(Margin)-low)/Cell,hi=(V.Max(p,V.Max(q,r))+new V(Margin)-low)/Cell;
                int x0=Math.Max(0,(int)lo.X),y0=Math.Max(0,(int)lo.Y),z0=Math.Max(0,(int)lo.Z),x1=Math.Min(nx-1,(int)hi.X),y1=Math.Min(ny-1,(int)hi.Y),z1=Math.Min(nz-1,(int)hi.Z);
                for(int z=z0;z<=z1;z++)for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++) {
                    int c=(z*ny+y)*nx+x;
                    if(turn==0) first[c]++;else list[--first[c]]=t;
                }
            }
            if(turn==0) {
                int sum=0;for(int c=0;c<cells;c++){sum+=first[c];first[c]=sum;}
                first[cells]=sum;if(list.Length<sum) list=new int[sum*5/4];
            }
        }
    }
    public static V Closest(V p,V a,V b,V c,out float u,out float v) {
        // Nearest place on a triangle (Ericson, Real-Time Collision Detection, 2005).
        V ab=b-a,ac=c-a,ap=p-a;float d1=V.Dot(ab,ap),d2=V.Dot(ac,ap);
        if(d1<=0&&d2<=0){u=0;v=0;return a;}
        V bp=p-b;float d3=V.Dot(ab,bp),d4=V.Dot(ac,bp);
        if(d3>=0&&d4<=d3){u=1;v=0;return b;}
        float vc=d1*d4-d3*d2;
        if(vc<=0&&d1>=0&&d3<=0){u=d1/(d1-d3);v=0;return a+ab*u;}
        V cp=p-c;float d5=V.Dot(ab,cp),d6=V.Dot(ac,cp);
        if(d6>=0&&d5<=d6){u=0;v=1;return c;}
        float vb=d5*d2-d1*d6;
        if(vb<=0&&d2>=0&&d6<=0){u=0;v=d2/(d2-d6);return a+ac*v;}
        float va=d3*d6-d5*d4;
        if(va<=0&&d4-d3>=0&&d5-d6>=0){float w=(d4-d3)/(d4-d3+d5-d6);u=1-w;v=w;return b+(c-b)*w;}
        float den=1/(va+vb+vc);u=vb*den;v=vc*den;return a+ab*u+ac*v;
    }
    Vector4[] ball;               // around each triangle
    /// Balls around the triangles let a search for many places leave out most of them.
    public void Wrap() {
        ball??=new Vector4[tri.Length/3];
        for(int t=0;t<ball.Length;t++) {
            V a=now[tri[3*t]],b=now[tri[3*t+1]],c=now[tri[3*t+2]],m=(a+b+c)/3;
            ball[t]=new(m,MathF.Sqrt(MathF.Max(V.DistanceSquared(a,m),MathF.Max(V.DistanceSquared(b,m),V.DistanceSquared(c,m))))+1e-6f);
        }
    }
    /// The same as Near after Wrap, for one place after another. guess is the triangle
    /// that was nearest to the last place, or -1.
    public bool Near(V p,ref int guess,out V at,out V n) {
        V q=(p-low)/Cell;at=n=V.Zero;
        if(q.X<0||q.Y<0||q.Z<0||q.X>=nx||q.Y>=ny||q.Z>=nz) return false;
        int c=((int)q.Z*ny+(int)q.Y)*nx+(int)q.X,best=-1;float near=1e9f,reach=1e4f,bu=0,bv=0;
        if(first[c]==first[c+1]) return false;
        for(int k=guess<0?first[c]:first[c]-1;k<first[c+1];k++) {
            int t=k<first[c]?guess:list[k];var w=ball[t];float far=w.W+reach;
            if(V.DistanceSquared(new V(w.X,w.Y,w.Z),p)>far*far) continue;
            V s=Closest(p,now[tri[3*t]],now[tri[3*t+1]],now[tri[3*t+2]],out float u,out float v);
            float d=V.DistanceSquared(s,p);
            if(d<near){near=d;reach=MathF.Sqrt(d);best=t;at=s;bu=u;bv=v;}
        }
        guess=best;
        n=V.Normalize(normal[tri[3*best]]*(1-bu-bv)+normal[tri[3*best+1]]*bu+normal[tri[3*best+2]]*bv);
        return true;
    }
    /// The nearest place on the skin, the way out of it there, and how far the
    /// skin itself went since the step before.
    public bool Near(V p,out V at,out V n,out V went) {
        V q=(p-low)/Cell;at=n=went=V.Zero;
        if(q.X<0||q.Y<0||q.Z<0||q.X>=nx||q.Y>=ny||q.Z>=nz) return false;
        int c=((int)q.Z*ny+(int)q.Y)*nx+(int)q.X,best=-1;float near=1e9f,bu=0,bv=0;
        for(int k=first[c];k<first[c+1];k++) {
            int t=3*list[k];V s=Closest(p,now[tri[t]],now[tri[t+1]],now[tri[t+2]],out float u,out float v);
            float d=V.DistanceSquared(s,p);
            if(d<near){near=d;best=t;at=s;bu=u;bv=v;}
        }
        if(best<0) return false;
        int i=tri[best],j=tri[best+1],l=tri[best+2];float bw=1-bu-bv;
        n=V.Normalize(normal[i]*bw+normal[j]*bu+normal[l]*bv);
        went=at-(was[i]*bw+was[j]*bu+was[l]*bv);
        return true;
    }
}

/// What a garment is made of.
public record struct Fabric(float weight,float warp,float weft,float shear,float bend,float rub,float lift);

public sealed class Cloth {
    struct Block {public Vector4 a,b,c;}
    struct Touch {public int i,a,b,c;public float u,v,k,rub;public V n;public float gap;}
    public int count;
    public V[] x, v;                  // places and speeds of the points
    public int[] tri;                 // three points for each triangle
    public V[] goal;                  // where the body alone would carry a point
    public float[] hold;              // how strongly a point keeps to that place
    public int[] coat;                // 0 for the clothes nearest the skin, 1 for those over them
    public Flesh body=new();
    public V wind;
    public float gravity=9.81f;
    public int turns=60;              // rounds of the solver in each step
    public double fine=1e-5;          // how exactly each step is solved
    public const int Hertz=120;
    readonly Fabric[] cloth;          // for each triangle
    public readonly float[] lift;     // how far a point keeps from the skin
    readonly float[] mass, area, a1, a2, b1, b2, size;
    readonly int[] row, col, bendRow, bendCol, fans, fan;
    readonly float[] bendBy;
    readonly Block[] net;
    readonly Block[] diag, inverse;
    readonly V[] step, rhs, r, z, p, Ap, press, wu, wv;
    readonly Vector4[] tension;       // stretch along the threads, and their softness across
    readonly float[] load, sheared;
    readonly V[] aside;
    readonly List<Touch> touches=[];
    readonly int[] self;              // where each point's own block is
    static readonly int Threads=Math.Max(1,Environment.ProcessorCount/2);
    static readonly ParallelOptions Half=new(){MaxDegreeOfParallelism=Threads};
    static void Each(int n,Action<int,int> work) {
        int parts=Math.Min(Threads,Math.Max(1,n/2048));
        if(parts==1){work(0,n);return;}
        Parallel.For(0,parts,Half,k=>work((int)((long)n*k/parts),(int)((long)n*(k+1)/parts)));
    }
    public Cloth(V[] places,int[] triangles,V2[] flat,Fabric[] fabric,float[] held) {
        count=places.Length;x=[..places];v=new V[count];coat=new int[count];tri=triangles;cloth=fabric;hold=held;goal=[..places];
        int nt=tri.Length/3;
        mass=new float[count];area=new float[count];lift=new float[count];load=new float[count];
        a1=new float[nt];a2=new float[nt];b1=new float[nt];b2=new float[nt];size=new float[nt];wu=new V[nt];wv=new V[nt];tension=new Vector4[nt];sheared=new float[nt];
        for(int t=0;t<nt;t++) {
            V2 e=flat[3*t+1]-flat[3*t],f=flat[3*t+2]-flat[3*t];float d=e.X*f.Y-f.X*e.Y;
            if(MathF.Abs(d)<1e-10f) throw new InvalidDataException("A pattern piece has an empty triangle");
            a1[t]=f.Y/d;a2[t]=-e.Y/d;b1[t]=-f.X/d;b2[t]=e.X/d;size[t]=MathF.Abs(d)/2;
            for(int k=0;k<3;k++){int i=tri[3*t+k];mass[i]+=size[t]*cloth[t].weight/3;area[i]+=size[t]/3;lift[i]+=size[t]/3*cloth[t].lift;}
        }
        for(int i=0;i<count;i++) lift[i]/=Math.Max(1e-12f,area[i]);
        // The triangles around each point.
        fans=new int[count+1];foreach(int i in tri)fans[i+1]++;
        for(int i=0;i<count;i++)fans[i+1]+=fans[i];
        fan=new int[tri.Length];var fill=(int[])fans.Clone();
        for(int k=0;k<tri.Length;k++)fan[fill[tri[k]]++]=k;
        // Which points feel each other through the weave.
        row=new int[count+1];var cols=new List<int>();self=new int[count];var around=new SortedSet<int>();
        for(int i=0;i<count;i++) {
            around.Clear();around.Add(i);
            for(int k=fans[i];k<fans[i+1];k++){int t=fan[k]/3*3;around.Add(tri[t]);around.Add(tri[t+1]);around.Add(tri[t+2]);}
            foreach(int j in around){if(j==i)self[i]=cols.Count;cols.Add(j);}
            row[i+1]=cols.Count;
        }
        col=[..cols];net=new Block[col.Length];
        // Bending: every edge between two triangles, in the flat pattern.
        var edges=new Dictionary<long,int>();var bends=new Dictionary<long,float>();
        float Cot(int t,int at){V2 o=flat[3*t+at],q=flat[3*t+(at+1)%3]-o,s=flat[3*t+(at+2)%3]-o;return V2.Dot(q,s)/Math.Max(1e-12f,MathF.Abs(q.X*s.Y-q.Y*s.X));}
        void Add(int i,int j,float w){long key=(long)i*count+j;bends[key]=bends.GetValueOrDefault(key)+w;}
        Span<int> id=stackalloc int[4];Span<float> kk=stackalloc float[4];
        for(int k=0;k<tri.Length;k++) {
            int t=k/3,at=k%3,i=tri[k],j=tri[3*t+(at+1)%3];long key=i<j?(long)i*count+j:(long)j*count+i;
            if(!edges.TryGetValue(key,out int other)){edges[key]=k;continue;}
            int s=other/3,o=other%3;
            // Cotangents beside the shared edge in both triangles.
            int i0=tri[other],i1=tri[3*s+(o+1)%3],i2=tri[3*s+(o+2)%3],i3=tri[3*t+(at+2)%3];
            bool same=i==i0;
            float c03=Cot(s,o),c01=Cot(s,(o+1)%3),c04=same?Cot(t,at):Cot(t,(at+1)%3),c02=same?Cot(t,(at+1)%3):Cot(t,at);
            id[0]=i0;id[1]=i1;id[2]=i2;id[3]=i3;
            kk[0]=c01+c02;kk[1]=c03+c04;kk[2]=-c01-c03;kk[3]=-c02-c04;
            float stiff=3/(size[t]+size[s])*MathF.Sqrt(cloth[t].bend*cloth[s].bend);
            for(int a=0;a<4;a++)for(int b=0;b<4;b++)Add(id[a],id[b],stiff*kk[a]*kk[b]);
        }
        bendRow=new int[count+1];foreach(var key in bends.Keys)bendRow[key/count+1]++;
        for(int i=0;i<count;i++)bendRow[i+1]+=bendRow[i];
        bendCol=new int[bends.Count];bendBy=new float[bends.Count];fill=(int[])bendRow.Clone();
        foreach(var (key,w) in bends.OrderBy(b=>b.Key)){int i=(int)(key/count);bendCol[fill[i]]=(int)(key%count);bendBy[fill[i]++]=w;}
        diag=new Block[count];inverse=new Block[count];
        step=new V[count];rhs=new V[count];r=new V[count];z=new V[count];p=new V[count];Ap=new V[count];press=new V[count];aside=new V[count];
    }
    static V Mul(in Block m,V q) {var s=m.a*q.X+m.b*q.Y+m.c*q.Z;return new(s.X,s.Y,s.Z);}
    static void Outer(ref Block m,V a,V b,float k) {
        // m += k a b^T
        var s=new Vector4(a*k,0);m.a+=s*b.X;m.b+=s*b.Y;m.c+=s*b.Z;
    }
    static void Even(ref Block m,float k){m.a.X+=k;m.b.Y+=k;m.c.Z+=k;}
    static Block Invert(in Block m) {
        V a=new(m.a.X,m.a.Y,m.a.Z),b=new(m.b.X,m.b.Y,m.b.Z),c=new(m.c.X,m.c.Y,m.c.Z);
        V p=V.Cross(b,c),q=V.Cross(c,a),s=V.Cross(a,b);float d=1/V.Dot(a,p);
        // Rows of the inverse are p, q and s. It is symmetric, so columns will do.
        return new Block{a=new(p*d,0),b=new(q*d,0),c=new(s*d,0)};
    }
    /// One step of time. The body must stand where it is at the end of the step.
    public void Step(float h=1f/Hertz) {
        float pace=1/(h*h),damp=1+.0015f/h;
        int nt=tri.Length/3;
        // How each triangle is stretched now.
        Each(nt,(from,to)=>{
            for(int t=from;t<to;t++) {
                V e=x[tri[3*t+1]]-x[tri[3*t]],f=x[tri[3*t+2]]-x[tri[3*t]];
                V u=e*a1[t]+f*a2[t],w=e*b1[t]+f*b2[t];float lu=Math.Max(.05f,u.Length()),lw=Math.Max(.05f,w.Length());
                var c=cloth[t];float s=size[t];
                // Pushed together, a thread gives way: it would buckle between the points.
                float ku=s*c.warp*(lu<1?.35f:1),kw=s*c.weft*(lw<1?.35f:1);
                wu[t]=u;wv[t]=w;tension[t]=new(ku,lu,kw,lw);sheared[t]=V.Dot(u,w);
            }
        });
        Touching(h);
        Each(count,(from,to)=>{
            for(int i=from;i<to;i++) {
                int o=row[i];for(int k=o;k<row[i+1];k++) net[k]=default;
                V force=V.Zero;
                for(int k=fans[i];k<fans[i+1];k++) {
                    int t=fan[k]/3,at=fan[k]%3;var q=tension[t];V u=wu[t],w=wv[t],nu=u/q.Y,nw=w/q.W;
                    float ai=at==0?-a1[t]-a2[t]:at==1?a1[t]:a2[t],bi=at==0?-b1[t]-b2[t]:at==1?b1[t]:b2[t],ks=size[t]*cloth[t].shear;
                    V gs=w*ai+u*bi;
                    force-=nu*(q.X*(q.Y-1)*ai)+nw*(q.Z*(q.W-1)*bi)+gs*(ks*sheared[t]);
                    float mu=Math.Max(0,1-1/q.Y),mw=Math.Max(0,1-1/q.W);
                    for(int b=0;b<3;b++) {
                        int j=tri[3*t+b];float aj=b==0?-a1[t]-a2[t]:b==1?a1[t]:a2[t],bj=b==0?-b1[t]-b2[t]:b==1?b1[t]:b2[t];
                        int at2=o;while(col[at2]!=j)at2++;
                        ref var m=ref net[at2];
                        float cu=q.X*ai*aj*damp,cw=q.Z*bi*bj*damp;
                        Even(ref m,cu*mu+cw*mw);Outer(ref m,nu,nu,cu*(1-mu));Outer(ref m,nw,nw,cw*(1-mw));
                        Outer(ref m,gs,w*aj+u*bj,ks*damp);
                    }
                }
                for(int k=bendRow[i];k<bendRow[i+1];k++) force-=x[bendCol[k]]*bendBy[k];
                float drag=.25f*area[i]/h,keep=hold[i];
                V g=new(0,-gravity*mass[i],0);
                rhs[i]=force+g+v[i]*(mass[i]*pace*h)+wind*(drag*h)+(goal[i]-x[i])*keep+aside[i];
                ref var d=ref net[self[i]];
                Even(ref d,mass[i]*pace+drag+keep);
                var own=diag[i];d.a+=own.a;d.b+=own.b;d.c+=own.c;
                // Bending is part of the same matrix. Its own share goes into the guess of the inverse.
                var guess=d;
                for(int k=bendRow[i];k<bendRow[i+1];k++) if(bendCol[k]==i) Even(ref guess,bendBy[k]);
                inverse[i]=Invert(guess);
                step[i]=v[i]*h;
            }
        });
        Solve();
        Each(count,(from,to)=>{
            float most=6*h;
            for(int i=from;i<to;i++) {
                V s=step[i];float l=s.Length();if(!(l<most)) s=l>0&&float.IsFinite(l)?s*(most/l):V.Zero;
                x[i]+=s;v[i]=s/h;
            }
        });
        // How hard the body pressed back, for the friction of the next step.
        for(int i=0;i<count;i++) load[i]=pushed[i]>0?Math.Max(0,-(away[i]+V.Dot(press[i],step[i])))*pushed[i]:0;
    }
    float[] away,pushed;
    void Touching(float h) {
        away??=new float[count];pushed??=new float[count];
        const float Firm=50;             // newtons for each metre a point sinks in
        Each(count,(from,to)=>{
            for(int i=from;i<to;i++) {
                diag[i]=default;aside[i]=V.Zero;pushed[i]=0;
                if(!body.Near(x[i],out V at,out V n,out V went)) continue;
                float gap=V.Dot(x[i]-at,n)-lift[i],next=gap+V.Dot(v[i],n)*h;
                // The step is counted from the start, and the body already stands at its end.
                if(Math.Min(gap,next)>=0){if(gap>.004f)load[i]=0;continue;}
                // Out again gently when a point is deep inside, but never slower than the
                // body comes after it: a fast arm would overtake its sleeve.
                float deep=Math.Max(gap,-.004f-Math.Max(0,V.Dot(went,n)));
                away[i]=deep;pushed[i]=Firm;press[i]=n;
                Outer(ref diag[i],n,n,Firm);aside[i]=n*(-deep*Firm);
                float slip=(v[i]*h-went-n*V.Dot(v[i]*h-went,n)).Length();
                float rub=cloth[fan[fans[i]]/3].rub*Math.Max(load[i],mass[i]*2)/Math.Max(slip,1.2e-5f);
                rub=Math.Min(rub,400);
                Even(ref diag[i],rub);Outer(ref diag[i],n,n,-rub);
                aside[i]+=(went-n*V.Dot(went,n))*rub;
            }
        });
        Itself(h);
    }
    /// The cloth as it is drawn. A fast arm presses its sleeve a few millimetres into the
    /// skin before the weave gives way. The work goes on from there, but no point is
    /// shown under the skin. Where skin lies in skin, as in the armpit, there is no way out.
    public void Show(V[] to) {
        const float least=.0008f,most=.006f;
        Each(count,(from,end)=>{
            for(int i=from;i<end;i++) {
                to[i]=x[i];
                if(!body.Near(x[i],out V at,out V n,out _)) continue;
                float gap=V.Dot(x[i]-at,n);
                if(gap<least) to[i]+=n*Math.Min(least-gap,most);
            }
        });
    }
    // Cloth keeps off itself and off other clothes. Clothes have an order, so a shirt
    // that slipped into the trousers finds its way out again.
    const float Room=.0026f,Deep=.008f;
    int[] cellFirst=[],cellList=[];
    void Itself(float h) {
        touches.Clear();
        const float cell=.011f;int nt=tri.Length/3;bool several=false;
        foreach(int c in coat) if(c!=coat[0]){several=true;break;}
        float far=several?Deep:Room;
        int buckets=1;while(buckets<nt*2)buckets<<=1;
        if(cellFirst.Length<buckets+1) cellFirst=new int[buckets+1];else Array.Clear(cellFirst);
        static uint Key(int a,int b,int c)=>(uint)a*73856093u^(uint)b*19349663u^(uint)c*83492791u;
        for(int turn=0;turn<2;turn++) {
            for(int t=0;t<nt;t++) {
                V a=x[tri[3*t]],b=x[tri[3*t+1]],c=x[tri[3*t+2]];
                V lo=(V.Min(a,V.Min(b,c))-new V(far))/cell,hi=(V.Max(a,V.Max(b,c))+new V(far))/cell;
                int x0=(int)MathF.Floor(lo.X),y0=(int)MathF.Floor(lo.Y),z0=(int)MathF.Floor(lo.Z),x1=(int)MathF.Floor(hi.X),y1=(int)MathF.Floor(hi.Y),z1=(int)MathF.Floor(hi.Z);
                for(int k=z0;k<=z1;k++)for(int j=y0;j<=y1;j++)for(int i=x0;i<=x1;i++) {
                    uint at=Key(i,j,k)&(uint)(buckets-1);
                    if(turn==0) cellFirst[at]++;else cellList[--cellFirst[at]]=t;
                }
            }
            if(turn==0){int sum=0;for(int c=0;c<buckets;c++){sum+=cellFirst[c];cellFirst[c]=sum;}cellFirst[buckets]=sum;if(cellList.Length<sum)cellList=new int[sum*5/4];}
        }
        Untangle(h,cell,buckets);
        var gate=new object();
        Each(count,(from,to)=>{
            var found=new List<Touch>();
            for(int i=from;i<to;i++) {
                V q=x[i];uint at=Key((int)MathF.Floor(q.X/cell),(int)MathF.Floor(q.Y/cell),(int)MathF.Floor(q.Z/cell))&(uint)(buckets-1);
                int last=-1;float nearest=far*far;Touch other=default;bool met=false;
                for(int k=cellFirst[at];k<cellFirst[at+1];k++) {
                    int t=cellList[k];if(t==last) continue;last=t;
                    int a=tri[3*t],b=tri[3*t+1],c=tri[3*t+2];
                    if(a==i||b==i||c==i) continue;
                    V s=Flesh.Closest(q,x[a],x[b],x[c],out float u,out float w);
                    V d=q-s;float l=d.LengthSquared();
                    if(coat[a]!=coat[i]) {
                        if(l>=nearest) continue;
                        V m=V.Cross(x[b]-x[a],x[c]-x[a]);m*=(coat[i]>coat[a]?1:-1)/Math.Max(1e-12f,m.Length());
                        float off=MathF.Sqrt(l),side=V.Dot(d,m);
                        if(side>=0||off<1e-6f) {nearest=l;met=off<Room;other=new Touch{i=i,a=a,b=b,c=c,u=u,v=w,n=off<1e-6f?m:d/off,gap=off-Room};}
                        else if(-side>.8f*off) {nearest=l;met=true;other=new Touch{i=i,a=a,b=b,c=c,u=u,v=w,n=m,gap=Math.Max(side,-.004f)-Room};}
                        continue;
                    }
                    if(l>=Room*Room||l<1e-14f) continue;
                    // Neighbours in the weave are allowed to be near.
                    bool near=false;for(int m=row[i];m<row[i+1]&&!near;m++){int j=col[m];near=j==a||j==b||j==c;}
                    if(near) continue;
                    l=MathF.Sqrt(l);
                    found.Add(new Touch{i=i,a=a,b=b,c=c,u=u,v=w,n=d/l,gap=l-Room});
                }
                if(met) found.Add(other);
            }
            lock(gate) touches.AddRange(found);
        });
        const float Firm=12;
        var all=System.Runtime.InteropServices.CollectionsMarshal.AsSpan(touches);
        foreach(ref var t in all) {
            float w=1-t.u-t.v;t.k=Firm;
            V slide=(v[t.i]-v[t.a]*w-v[t.b]*t.u-v[t.c]*t.v)*h;slide-=t.n*V.Dot(slide,t.n);
            t.rub=Math.Min(60,.35f*Firm*-t.gap/Math.Max(slide.Length(),4e-5f));
            V push=t.n*(-t.gap*t.k);
            aside[t.i]+=push;aside[t.a]-=push*w;aside[t.b]-=push*t.u;aside[t.c]-=push*t.v;
            void Own(int i,float s,in Touch o){Outer(ref diag[i],o.n,o.n,(o.k-o.rub)*s*s);Even(ref diag[i],o.rub*s*s);}
            Own(t.i,1,t);Own(t.a,w,t);Own(t.b,t.u,t);Own(t.c,t.v,t);
        }
    }
    struct Knot {public int p,q,a,b,c;public float s,u,v;public V way;}
    /// How fast cloth is pulled out of itself, in metres a second.
    public float pull=Gentle;
    public const float Gentle=1;
    int[] twin=[];V[] flank=[];float[] level=[];
    // Keeping a distance cannot help cloth that has gone through itself. There the two
    // pieces meet in a line, and each place where an edge goes through a triangle is moved
    // so that the line gets shorter, until it is gone. The idea is that of Volino and
    // Magnenat-Thalmann, "Resolving surface collisions through intersection contour
    // minimization", 2006. The direction below is worked out from the geometry.
    void Untangle(float h,float cell,int buckets) {
        int nt=tri.Length/3;
        if(twin.Length!=tri.Length) {
            flank=new V[nt];level=new float[nt];
            // The triangle on the other side of each edge, or -1 at a hem.
            twin=new int[tri.Length];var half=new Dictionary<long,int>();Array.Fill(twin,-1);
            for(int k=0;k<tri.Length;k++) {
                int i=tri[k],j=tri[k/3*3+(k+1)%3];long key=i<j?(long)i*count+j:(long)j*count+i;
                if(half.Remove(key,out int o)){twin[k]=o/3;twin[o]=k/3;}else half[key]=k;
            }
        }
        Each(nt,(from,to)=>{
            for(int t=from;t<to;t++){V a=x[tri[3*t]];flank[t]=V.Normalize(V.Cross(x[tri[3*t+1]]-a,x[tri[3*t+2]]-a));level[t]=V.Dot(flank[t],a);}
        });
        var all=new List<Knot>();var gate=new object();
        static uint Key(int a,int b,int c)=>(uint)a*73856093u^(uint)b*19349663u^(uint)c*83492791u;
        Each(nt,(from,to)=>{
            var found=new List<Knot>();Span<int> seen=stackalloc int[64];
            for(int s=from;s<to;s++) for(int e=0;e<3;e++) {
                int k0=3*s+e,p=tri[k0],q=tri[3*s+(e+1)%3];
                if(twin[k0]>=0&&twin[k0]<s) continue;
                V a=x[p],way=x[q]-a,lo=V.Min(a,x[q])/cell,hi=V.Max(a,x[q])/cell;int many=0;
                for(int k=(int)MathF.Floor(lo.Z);k<=(int)MathF.Floor(hi.Z);k++)for(int j=(int)MathF.Floor(lo.Y);j<=(int)MathF.Floor(hi.Y);j++)for(int i=(int)MathF.Floor(lo.X);i<=(int)MathF.Floor(hi.X);i++) {
                    uint at=Key(i,j,k)&(uint)(buckets-1);
                    for(int m=cellFirst[at];m<cellFirst[at+1];m++) {
                        int t=cellList[m];
                        // Most edges lie on one side of the triangle.
                        if((V.Dot(flank[t],a)-level[t])*(V.Dot(flank[t],x[q])-level[t])>0) continue;
                        int b=tri[3*t],c=tri[3*t+1],d=tri[3*t+2];
                        if(b==p||c==p||d==p||b==q||c==q||d==q||coat[b]!=coat[p]) continue;
                        // Moller and Trumbore, 1997.
                        V f=x[c]-x[b],g=x[d]-x[b],n=V.Cross(way,g);float det=V.Dot(f,n);if(MathF.Abs(det)<1e-14f) continue;
                        V o=a-x[b];float u=V.Dot(o,n)/det;if(u<0||u>1) continue;
                        V r=V.Cross(o,f);float w=V.Dot(way,r)/det,z=V.Dot(g,r)/det;if(w<0||u+w>1||z<0||z>1) continue;
                        if(seen[..many].Contains(t)) continue;
                        if(many<seen.Length) seen[many++]=t;
                        V N=flank[t],E=V.Normalize(way),sum=V.Zero;float along=V.Dot(E,N);
                        // Into each triangle beside the edge runs a piece of the line.
                        for(int side=0;side<2;side++) {
                            int own=side==0?s:twin[k0];if(own<0) continue;
                            int far=tri[3*own]!=p&&tri[3*own]!=q?tri[3*own]:tri[3*own+1]!=p&&tri[3*own+1]!=q?tri[3*own+1]:tri[3*own+2];
                            V into=x[far]-a;into-=E*V.Dot(into,E);
                            V line=V.Cross(N,V.Cross(way,x[far]-a));float l=line.Length();if(l<1e-12f) continue;
                            line/=l;sum+=V.Dot(line,into)<0?-line:line;
                        }
                        // Moving the edge moves the meeting point along the triangle.
                        V go=sum-N*(V.Dot(sum,E)/(MathF.Abs(along)<.05f?MathF.CopySign(.05f,along):along));
                        float size=go.Length();
                        go/=MathF.Sqrt(size*size+.04f);
                        found.Add(new Knot{p=p,q=q,a=b,b=c,c=d,s=z,u=u,v=w,way=go});
                    }
                }
            }
            if(found.Count>0) lock(gate) all.AddRange(found);
        });
        // The same order every time, whichever thread was first.
        all.Sort((a,b)=>a.p!=b.p?a.p.CompareTo(b.p):a.q!=b.q?a.q.CompareTo(b.q):a.a!=b.a?a.a.CompareTo(b.a):a.b.CompareTo(b.b));
        const float Firm=12;             // newtons for each metre
        void Pull(int i,V d,float w){aside[i]+=(v[i]*h+d)*(Firm*w);Even(ref diag[i],Firm*w);}
        foreach(var k in all) {
            V d=k.way*(pull*h*.5f);float w=1-k.u-k.v;
            Pull(k.p,d,1-k.s);Pull(k.q,d,k.s);Pull(k.a,-d,w);Pull(k.b,-d,k.u);Pull(k.c,-d,k.v);
        }
    }
    void Apply(V[] q,V[] y) {
        Each(count,(from,to)=>{
            for(int i=from;i<to;i++) {
                var s=Vector4.Zero;
                for(int k=row[i];k<row[i+1];k++){ref var m=ref net[k];V o=q[col[k]];s+=m.a*o.X+m.b*o.Y+m.c*o.Z;}
                V b=V.Zero;
                for(int k=bendRow[i];k<bendRow[i+1];k++) b+=q[bendCol[k]]*bendBy[k];
                y[i]=new V(s.X,s.Y,s.Z)+b;
            }
        });
        // Two places of the cloth that touch move each other. Their own shares are in the net already.
        foreach(ref readonly var t in System.Runtime.InteropServices.CollectionsMarshal.AsSpan(touches)) {
            float w=1-t.u-t.v;V pi=q[t.i],pa=q[t.a]*w,pb=q[t.b]*t.u,pc=q[t.c]*t.v,sum=pa+pb+pc,n=t.n;float k=t.k-t.rub,rub=t.rub;
            V F(V d)=>n*(k*V.Dot(d,n))+d*rub;
            V whole=F(pi-sum);
            y[t.i]+=whole-F(pi);y[t.a]-=(whole+F(pa))*w;y[t.b]-=(whole+F(pb))*t.u;y[t.c]-=(whole+F(pc))*t.v;
        }
    }
    static double Dot(V[] a,V[] b,int n) {
        int parts=Math.Min(Threads,Math.Max(1,n/4096));var part=new double[parts*8];
        Parallel.For(0,parts,Half,k=>{double s=0;for(int i=(int)((long)n*k/parts);i<(int)((long)n*(k+1)/parts);i++)s+=V.Dot(a[i],b[i]);part[8*k]=s;});
        return part.Sum();
    }
    float[][] cut;
    /// New clothes start small and grow with the body inside them.
    public void Size(float s) {
        cut??=[(float[])a1.Clone(),(float[])a2.Clone(),(float[])b1.Clone(),(float[])b2.Clone()];
        for(int t=0;t<a1.Length;t++){a1[t]=cut[0][t]/s;a2[t]=cut[1][t]/s;b1[t]=cut[2][t]/s;b2[t]=cut[3][t]/s;}
    }
    public int rounds;
    void Solve() {
        Apply(step,Ap);
        Each(count,(from,to)=>{for(int i=from;i<to;i++){r[i]=rhs[i]-Ap[i];z[i]=Mul(inverse[i],r[i]);p[i]=z[i];}});
        double rz=Dot(r,z,count),start=Math.Max(rz,1e-30);
        // Good enough when what is left would move the points by less than a few micrometres.
        double enough=Math.Max(start*fine,fine*1e-8*count);
        int parts=Math.Min(Threads,Math.Max(1,count/2048));var sums=new double[8*parts];
        double Sum(){double s=0;for(int k=0;k<parts;k++)s+=sums[8*k];return s;}
        float be=0;
        for(rounds=0;rounds<turns&&rz>enough;rounds++) {
            if(rounds>0) Each(count,(from,to)=>{for(int i=from;i<to;i++)p[i]=z[i]+p[i]*be;});
            Apply(p,Ap);
            double pAp=Dot(p,Ap,count);
            if(!(pAp>0)) break;
            float al=(float)(rz/pAp);
            Parallel.For(0,parts,Half,k=>{
                double s=0;
                for(int i=(int)((long)count*k/parts);i<(int)((long)count*(k+1)/parts);i++){step[i]+=p[i]*al;V e=r[i]-Ap[i]*al,y=Mul(inverse[i],e);r[i]=e;z[i]=y;s+=V.Dot(e,y);}
                sums[8*k]=s;
            });
            double next=Sum();be=(float)(next/rz);rz=next;
        }
    }
    /// For tests: where an edge of the cloth goes right through a triangle of it. Gives
    /// the places, and whether two different clothes cross there.
    public List<(V at,bool two)> Crossings() {
        const float cell=.012f;int nt=tri.Length/3;var grid=new Dictionary<(int,int,int),List<int>>();
        static (int,int,int) Key(V q)=>((int)MathF.Floor(q.X/cell),(int)MathF.Floor(q.Y/cell),(int)MathF.Floor(q.Z/cell));
        for(int t=0;t<nt;t++) {
            V a=x[tri[3*t]],b=x[tri[3*t+1]],c=x[tri[3*t+2]];var (x0,y0,z0)=Key(V.Min(a,V.Min(b,c)));var (x1,y1,z1)=Key(V.Max(a,V.Max(b,c)));
            for(int k=z0;k<=z1;k++)for(int j=y0;j<=y1;j++)for(int i=x0;i<=x1;i++){if(!grid.TryGetValue((i,j,k),out var l))grid[(i,j,k)]=l=[];l.Add(t);}
        }
        var found=new List<(V,bool)>();var gate=new object();
        Parallel.For(0,nt,Half,s=>{
            var seen=new HashSet<int>();
            for(int e=0;e<3;e++) {
                int p=tri[3*s+e],q=tri[3*s+(e+1)%3];if(p>q) continue;
                V a=x[p],way=x[q]-a;var (x0,y0,z0)=Key(V.Min(a,x[q]));var (x1,y1,z1)=Key(V.Max(a,x[q]));seen.Clear();
                for(int k=z0;k<=z1;k++)for(int j=y0;j<=y1;j++)for(int i=x0;i<=x1;i++) if(grid.TryGetValue((i,j,k),out var l)) foreach(int t in l) {
                    int b=tri[3*t],c=tri[3*t+1],d=tri[3*t+2];
                    if(b==p||c==p||d==p||b==q||c==q||d==q||!seen.Add(t)) continue;
                    // Moller and Trumbore, 1997.
                    V f=x[c]-x[b],g=x[d]-x[b],h=V.Cross(way,g);float det=V.Dot(f,h);if(MathF.Abs(det)<1e-14f) continue;
                    V o=a-x[b];float u=V.Dot(o,h)/det;if(u<0||u>1) continue;
                    V r=V.Cross(o,f);float w=V.Dot(way,r)/det,at=V.Dot(g,r)/det;if(w<0||u+w>1||at<0||at>1) continue;
                    lock(gate) found.Add((a+way*at,coat[p]!=coat[b]));
                }
            }
        });
        return found;
    }
    /// For tests: the mean and the worst stretch along the threads, how deep the
    /// cloth is in the body at most, the middle and the top speed, and the
    /// places where cloth touches cloth.
    public (float stretch,float worst,float deep,float middle,float fast,int touch) Look() {
        float sum=0,worst=0,deep=0,all=0;
        for(int t=0;t<tri.Length/3;t++){float e=Math.Max(tension[t].Y,tension[t].W)-1;sum+=Math.Max(0,e)*size[t];all+=size[t];worst=Math.Max(worst,e);}
        for(int i=0;i<count;i++) if(body.Near(x[i],out V at,out V n,out _)) deep=Math.Max(deep,-V.Dot(x[i]-at,n));
        var speed=v.Select(s=>s.Length()).Order().ToArray();
        return (sum/all,worst,deep,speed[count/2],speed[^1],touches.Count);
    }
}

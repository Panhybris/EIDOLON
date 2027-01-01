// Hair that swings. A small set of leading hairs is worked out on the processor
// and every other hair follows the three leaders beside it, so a full head of
// hair costs about as much as its leaders alone.
//
// A leader is a chain of points whose pieces keep their length. All the pieces
// of a chain are solved together, from the root to the tip and back: constraint
// forces along a chain as in Baraff, "Linear-time dynamics using Lagrange
// multipliers", 1996, applied to places as in the SHAKE method of Ryckaert et
// al., 1977. The cut keeps its shape by the rules of Han and Harada, "Real-time
// hair simulation with efficient hair style preservation", 2012. Written from
// the papers.
using System.Numerics;
using V = System.Numerics.Vector3;
using Q = System.Numerics.Quaternion;

namespace EidolonFilm;

/// A body as a grid of distances to its surface, in metres and below zero inside.
public sealed class Solid {
    public int x,y,z;public V low;public float cell;public float[] far;
    public Func<float,Matrix4x4> place;
    public Matrix4x4 m,back,was;
    public float[] room;          // how near each leading point may come
    float[] bare;Flesh over;      // the body without its clothes, and the clothes as they hang
    const float Felt=.026f;
    /// Clothes hang and fold, up to 3 cm away from where they lay on the body at rest.
    /// So the grid takes them as they are now. Their places come in the grid's own space.
    public void Wear(V[] cloth,int[] tri) {
        if(bare==null) {
            // Room around the body for cloth that stands off it, and for the hair on top.
            const int pad=5;int X=x+2*pad,Y=y+2*pad,Z=z+2*pad;var wide=new float[X*Y*Z];
            for(int k=0;k<Z;k++)for(int j=0;j<Y;j++)for(int i=0;i<X;i++) {
                int a=Math.Clamp(i-pad,0,x-1),b=Math.Clamp(j-pad,0,y-1),c=Math.Clamp(k-pad,0,z-1);
                float d=new V(i-pad-a,j-pad-b,k-pad-c).Length()*cell;
                wide[(k*Y+j)*X+i]=far[(c*y+b)*x+a]+d;
            }
            x=X;y=Y;z=Z;low-=new V(pad*cell);bare=wide;far=new float[wide.Length];
            over=new Flesh{Margin=Felt,tri=tri};
        }
        over.now=over.was=cloth;over.Sort();over.Wrap();
        Parallel.For(0,z,new ParallelOptions{MaxDegreeOfParallelism=Math.Max(1,Environment.ProcessorCount/2)},k=>{
            int guess=-1;
            for(int j=0;j<y;j++)for(int i=0;i<x;i++) {
                int o=(k*y+j)*x+i;far[o]=bare[o];
                // Deep in the body nothing changes.
                if(bare[o]<-.01f) continue;
                V p=low+new V(i,j,k)*cell;
                if(!over.Near(p,ref guess,out V at,out V n)) continue;
                V off=p-at;float l=off.Length(),d=V.Dot(off,n);
                // Beside an open edge, like the collar, there is no under and over.
                if(l>=Felt) far[o]=Math.Min(far[o],Felt);
                else if(MathF.Abs(d)>.5f*l) far[o]=Math.Min(far[o],d<0?-l:l);
                else far[o]=Math.Min(far[o],l);
            }
        });
    }
    /// How far a place is from the body as the hair was cut for it.
    public float Rest(V p)=>Feel(p,out _,bare??far);
    public float Feel(V p,out V way)=>Feel(p,out way,far);
    float Feel(V p,out V way,float[] far) {
        V q=(p-low)/cell;int i=(int)MathF.Floor(q.X),j=(int)MathF.Floor(q.Y),k=(int)MathF.Floor(q.Z);
        way=V.UnitY;
        if(i<0||j<0||k<0||i>=x-1||j>=y-1||k>=z-1) return 9;
        float f=q.X-i,g=q.Y-j,h=q.Z-k;int o=(k*y+j)*x+i,up=x,on=x*y;
        float a=far[o],b=far[o+1],c=far[o+up],d=far[o+up+1],e=far[o+on],r=far[o+on+1],s=far[o+on+up],t=far[o+on+up+1];
        float low0=a+(b-a)*f,low1=c+(d-c)*f,high0=e+(r-e)*f,high1=s+(t-s)*f,lower=low0+(low1-low0)*g,upper=high0+(high1-high0)*g;
        V grad=new(((b-a)*(1-g)+(d-c)*g)*(1-h)+((r-e)*(1-g)+(t-s)*g)*h,(low1-low0)*(1-h)+(high1-high0)*h,upper-lower);
        float l=grad.Length();if(l>1e-9f) way=grad/l;
        return lower+(upper-lower)*h;
    }
}
public sealed class Sway {
    public int count, per;
    public V[] rest;              // leaders in the model's own pose
    public int[] near;            // three leaders for every hair, and their shares
    public float[] share;
    public float rootHertz, tipHertz, bend, air, settle;
    public float hang;            // 1: the hair hangs by its weight, 0: the cut already counts it
    public V middle;              // the head: how far its skin is from the middle
    public int wide, high;
    public float[] skull;
    public readonly List<Solid> solids=[];
    public V wind; public float gust;
    /// The way a place on the head at rest goes to the film, at a moment in frames.
    public Func<float,Matrix4x4> head;
    public int fps;
    V previousCentre;
    const int Steps=5;            // steps of work for each frame at 60 a second
    const float Runup=3;          // seconds that decide how the hair moves now
    const int Beside=4;
    int sub; long done; bool ready;
    V[] x, v, p, before, after, pulled;
    float[] far, soft, shelter;
    float[] clear;                // how far each point surely is from every body
    int[] beside;
    // Never more than half the processor, so that the computer stays usable.
    static readonly ParallelOptions Half=new(){MaxDegreeOfParallelism=Math.Max(1,Environment.ProcessorCount/2)};

    public float Reach(V q) {
        float l=q.Length();
        float u=(MathF.Atan2(q.Z,q.Y)/(2*MathF.PI)+.5f)*wide-.5f+wide,e=Math.Clamp((MathF.Asin(Math.Clamp(q.X/l,-1,1))/MathF.PI+.5f)*high-.5f,0,high-1.001f);
        int i=(int)u,j=(int)e;float f=u-i,g=e-j;
        float At(int a,int b)=>skull[b*wide+a%wide];
        return (At(i,j)*(1-f)+At(i+1,j)*f)*(1-g)+(At(i,j+1)*(1-f)+At(i+1,j+1)*f)*g;
    }
    static float Smooth(float a,float b,float t){t=Math.Clamp((t-a)/(b-a),0,1);return t*t*(3-2*t);}
    // Wind comes in gusts that travel over the head.
    V Blow(V at,float time) {
        float speed=wind.Length();V way=wind/speed;
        float along=V.Dot(at,way)*3-time*speed*1.1f;
        float wave=.55f*MathF.Sin(along*1.7f+.6f)+.3f*MathF.Sin(along*4.1f+at.Y*9)+.15f*MathF.Sin(along*9.7f+at.X*23);
        V cross=V.Cross(way,V.UnitY);
        float swing=.5f*MathF.Sin(time*2.3f+at.Y*6)+.3f*MathF.Sin(time*5.9f+at.X*11);
        return wind*(1+gust*wave)+cross*(speed*.35f*gust*swing)+V.UnitY*(speed*.15f*gust*MathF.Sin(time*3.7f+at.Z*14));
    }
    void Start(long first) {
        int n=count*per;
        sub=Math.Max(1,(int)MathF.Ceiling(Steps*60f/fps));
        if(!ready) {
            x=new V[n];v=new V[n];p=new V[n];before=new V[n];after=new V[n];pulled=new V[n];far=new float[n];soft=new float[n];shelter=new float[n];clear=new float[n];beside=new int[Beside*count];
            var m0=head(0);float scale=V.TransformNormal(V.UnitX,m0).Length(),h=1f/(fps*sub);
            foreach(var b in solids) b.room=new float[n];
            Parallel.For(0,count,g=>{
                float free=0;
                for(int j=0;j<per;j++) {
                    int i=g*per+j;
                    if(j>0) far[i]=V.Distance(rest[i],rest[i-1])*scale;
                    V q=rest[i]-middle;float up=q.Length()-Reach(q),loose=MathF.Sqrt(j/(per-1f));
                    if(hang>0) {
                        // What lies on the head stays there. What hangs from it is free.
                        if(up>.035f||q.Y<-.05f) free+=far[i];
                        loose=Smooth(0,.10f,free);
                    }
                    float w=2*MathF.PI*(rootHertz+(tipHertz-rootHertz)*loose)*h;
                    soft[i]=w*w/(1+w*w);
                    shelter[i]=hang>0?.15f+.85f*loose:loose;
                    foreach(var b in solids) b.room[i]=Math.Min(.011f,b.Rest(rest[i])*.85f);
                }
            });
            // Hair moves in locks: each leader feels the four that lie nearest along their length.
            int a=per/3*1,c=per*2/3;
            Parallel.For(0,count,g=>{
                Span<float> best=stackalloc float[Beside];best.Fill(9);
                for(int k=0;k<Beside;k++) beside[Beside*g+k]=g;
                for(int o=0;o<count;o++) {
                    if(o==g) continue;
                    float l=V.Distance(rest[g*per+a],rest[o*per+a])+V.Distance(rest[g*per+c],rest[o*per+c]);
                    if(l>=best[Beside-1]) continue;
                    int k=Beside-1;
                    while(k>0&&best[k-1]>l){best[k]=best[k-1];beside[Beside*g+k]=beside[Beside*g+k-1];k--;}
                    best[k]=l;beside[Beside*g+k]=o;
                }
            });
            ready=true;
        }
        done=first;
        float at=Math.Max(0,done)/(float)sub;
        var m=head(at);
        previousCentre=V.Transform(middle,m);
        foreach(var b in solids) b.m=b.place(at);
        for(int i=0;i<n;i++) x[i]=V.Transform(rest[i],m);
        Array.Clear(v);Array.Clear(before);Array.Clear(after);Array.Clear(clear);
    }
    /// Of the head and the body, the one that wears the clothes.
    public Solid Body=>solids.MinBy(s=>s.low.Y);
    /// The body with its clothes as they hang now. Between two pictures the clothes
    /// go with the chest.
    public void Wear(V[] cloth,int[] tri,float at) {
        var b=Body;if(b==null) return;
        Matrix4x4.Invert(b.place(at),out var back);
        b.Wear(Array.ConvertAll(cloth,p=>V.Transform(p,back)),tri);
        // What was surely clear of the old cloth may lie in the new one.
        if(ready) Array.Clear(clear);
    }
    /// Brings the leaders to a moment, in frames, and gives how far each of their
    /// points is from where the head alone would carry it.
    public void At(float at,V[] offset) {
        int steps=Math.Max(1,(int)MathF.Ceiling(Steps*60f/fps));
        long want=(long)MathF.Ceiling(at*steps),from=Math.Max(-(long)MathF.Ceiling((wind==V.Zero&&hang==0?0:settle)*fps*steps),want-(long)(Runup*fps*steps));
        // Go on from the last moment, or begin a little before this one.
        if(!ready||want<done-1||done<from) Start(from);
        while(done<want) Step();
        float part=Math.Clamp(at*sub-(done-1),0,1);
        Parallel.For(0,count,Half,g=>{for(int i=g*per;i<(g+1)*per;i++)offset[i]=V.Lerp(before[i],after[i],part);});
    }
    void Step() {
        done++;
        float h=1f/(fps*sub),time=done*h,at=Math.Max(0,done)/(float)sub,drag=1-MathF.Exp(-air*h);
        var m=head(at);
        Matrix4x4.Invert(m,out var back);
        // The inner locks pull on the free lengths as the head translates.
        // Dissipate their relative motion, keeping the separate wind response.
        V centre=V.Transform(middle,m),carry=(centre-previousCentre)/h;
        previousCentre=centre;
        float friction=1-MathF.Exp(-5.4f*hang*h);
        // A cut that already hangs as it should gets weight only from a tilted head.
        V lean=(new V(0,-9.81f,0)+V.Normalize(V.TransformNormal(V.UnitY,m))*(9.81f*(1-hang)))*h;
        foreach(var b in solids){b.was=b.m;b.m=b.place(at);Matrix4x4.Invert(b.m,out b.back);}
        (before,after)=(after,before);
        bool windy=wind!=V.Zero;
        // How far the bodies themselves went in this step, at most.
        float gone=0;
        foreach(var b in solids) for(int k=0;k<8;k++) {
            var e=new V((k&1)*(b.x-1),(k>>1&1)*(b.y-1),(k>>2)*(b.z-1))*b.cell+b.low;
            gone=Math.Max(gone,V.Distance(V.Transform(e,b.m),V.Transform(e,b.was)));
        }
        Parallel.For(0,count,Half,g=>{
            int o=g*per;
            Span<V> goal=stackalloc V[per],q=stackalloc V[per],n=stackalloc V[per];
            Span<float> c=stackalloc float[per],u=stackalloc float[per];
            for(int j=0;j<per;j++) goal[j]=V.Transform(rest[o+j],m);
            q[0]=goal[0];q[1]=goal[1];
            V blow=windy?Blow(x[o+per/2],time):V.Zero;
            for(int j=2;j<per;j++) {
                V own=v[o+j];
                // Locks move together.
                V near=V.Zero;for(int k=0;k<Beside;k++) near+=v[beside[Beside*g+k]*per+j];
                own+=(near/Beside-own)*.06f;
                own+=lean;own+=(blow*shelter[o+j]-own)*drag;
                own+=(carry-own)*friction;
                V next=x[o+j]+own*h;
                q[j]=next+(goal[j]-next)*soft[o+j];
            }
            // Each piece wants to lean on the one before it as it does at rest. The
            // turn of a piece is carried on to the next, from the root to the tip.
            var frame=Q.Identity;
            for(int j=1;j<per-1;j++) {
                V was=V.Transform(goal[j]-goal[j-1],frame),now=q[j]-q[j-1];
                float l=was.Length()*now.Length();
                if(l<1e-12f) continue;
                frame=Q.Normalize(Q.Normalize(new Q(V.Cross(was,now)/l,1+Math.Max(V.Dot(was,now)/l,-.999f)))*frame);
                V miss=(q[j]+V.Transform(goal[j+1]-goal[j],frame)-q[j+1])*bend;
                if(j>1){q[j+1]+=miss*.5f;q[j]-=miss*.5f;}else q[j+1]+=miss;
            }
            for(int j=2;j<per;j++) {
                // Hair lies on the head, the neck and the shoulders, and holds on to them a little.
                // A point far from every body need not ask until it may have come near.
                float moved=solids.Count>0?V.Distance(q[j],x[o+j]):0;
                if(solids.Count>0&&clear[o+j]-moved-gone>.012f) continue;
                float gap=9;
                foreach(var b in solids) {
                    V s=V.Transform(q[j],b.back);
                    float away=b.Feel(s,out V way),deep=b.room[o+j]-away;
                    gap=Math.Min(gap,away>8?.03f:away);
                    if(deep<=0) continue;
                    // Out again gently, so that the rest of the hair can follow.
                    deep=Math.Min(deep,.0015f+gone);
                    s+=way*deep;
                    V on=V.Transform(s,b.m),slip=on-x[o+j]-(on-V.Transform(s,b.was)),up=V.Normalize(V.TransformNormal(way,b.m));
                    slip-=up*V.Dot(slip,up);
                    float l=slip.Length(),most=.45f*deep;
                    q[j]=on-(l<=most?slip:slip*(most/l));
                }
                if(solids.Count>0) {clear[o+j]=gap-moved+gone;continue;}
                // Never into the head, and not flatter on it than half as high as the cut.
                V r=V.Transform(q[j],back)-middle;float d=r.Length();
                if(d<.16f) {
                    V own=rest[o+j]-middle;
                    float least=Reach(r)+MathF.Max(.0006f,.5f*MathF.Min(.03f,own.Length()-Reach(own)));
                    if(d<least) q[j]=V.Transform(middle+r*(least/d),m);
                }
            }
            // The lengths, all at once: first down the chain, then back up.
            for(int turn=0;turn<3;turn++) {
                float diag=0,last=0;
                for(int j=2;j<per;j++) {
                    V s=q[j]-q[j-1];float l=s.Length();
                    n[j]=l>1e-9f?s/l:V.UnitY;
                    float miss=l-far[o+j];
                    if(j==2){diag=1.0001f;last=c[j]=miss/diag;continue;}
                    float off=-V.Dot(n[j-1],n[j]);
                    u[j-1]=off/diag;diag=2.0001f-off*u[j-1];
                    last=c[j]=(miss-off*last)/diag;
                }
                for(int j=per-2;j>=2;j--) c[j]-=u[j]*c[j+1];
                for(int j=2;j<per;j++) {
                    V move=n[j]*c[j]-(j+1<per?n[j+1]*c[j+1]:V.Zero);float l=move.Length(),most=.5f*far[o+j];
                    q[j]-=l>most?move*(most/l):move;
                }
            }
            // A violent moment can leave a piece too long or too short. Set it right
            // from the root outward, and let that not count as speed.
            bool rough=false;V shift=V.Zero;
            for(int j=2;j<per;j++) {
                q[j]+=shift;n[j]=shift;
                V s=q[j]-q[j-1];float l=s.Length(),e=l/far[o+j];
                if(e>.99f&&e<1.01f) continue;
                if(e<.6f||e>1.6f) rough=true;
                V to=q[j-1]+(l>1e-9f?s*(far[o+j]/l):-V.UnitY*far[o+j]);
                shift+=to-q[j];q[j]=to;n[j]=shift;
            }
            for(int j=0;j<per;j++) {
                V own=(q[j]-(j<2?V.Zero:n[j])-x[o+j])/h;if(rough)own*=.6f;float l=own.Length(),most=rough?1.5f:6;
                pulled[o+j]=l>most?own*(most/l):own;
                clear[o+j]-=gone+V.Distance(q[j],x[o+j]);
                p[o+j]=q[j];after[o+j]=q[j]-goal[j];
            }
        });
        (x,p)=(p,x);(v,pulled)=(pulled,v);
    }
    /// For tests: the worst stretch of a piece, the deepest point in a body below
    /// what it may reach, and the fastest and the middle speed now.
    public (float stretch,float deep,float fast,float middle,V[] now) Look() {
        float stretch=0,deep=0;
        for(int i=0;i<x.Length;i++) {
            if(i%per>1) stretch=Math.Max(stretch,MathF.Abs(V.Distance(x[i],x[i-1])/far[i]-1));
            if(i%per>1) foreach(var b in solids) deep=Math.Max(deep,Math.Min(0.05f,-b.Feel(V.Transform(x[i],b.back),out _)));
        }
        var speed=v.Select(s=>s.Length()).OrderBy(s=>s).ToArray();
        return (stretch,deep,speed[^1],speed[speed.Length/2],x);
    }
}

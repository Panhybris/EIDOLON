// Hair that swings. A small set of leading hairs is worked out on the processor
// as chains of points with fixed lengths (Mueller et al., "Fast simulation of
// inextensible hair and fur", 2012, and the shape rules of Han and Harada, "Real
// time hair simulation with efficient hair style preservation", 2012, written
// from the papers). Every other hair follows the three leaders beside it, so a
// full head costs the processor about as much as its leaders alone.
using System.Numerics;
using V = System.Numerics.Vector3;
using Q = System.Numerics.Quaternion;

namespace EidolonFilm;

/// A body as a grid of distances to its surface, in metres and below zero inside.
public sealed class Solid {
    public int x,y,z;public V low;public float cell;public float[] far;
    public Func<float,Matrix4x4> place;
    public Matrix4x4 m,back;
    public float Feel(V p,out V way) {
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
    public readonly List<Solid> solids=[];
    public float hang;            // 1: the hair hangs by its weight, 0: the cut already counts it
    public int count, per;
    public V[] rest;              // leaders in the model's own pose
    public int[] near;            // three leaders for every hair, and their shares
    public float[] share;
    public float rootHertz, tipHertz, bend, air, settle;
    public V middle;              // the head: how far its skin is from the middle
    public int wide, high;
    public float[] skull;
    public V wind; public float gust;
    /// The way a place on the head at rest goes to the film, at a moment in frames.
    public Func<float,Matrix4x4> head;
    public int fps;
    const int Steps=5;            // steps of work for each frame at 60 a second
    int sub; long done=-1;
    V[] x, old, before, after;
    float[] far;

    public float Reach(V v) {
        float l=v.Length();
        float u=(MathF.Atan2(v.Z,v.Y)/(2*MathF.PI)+.5f)*wide-.5f+wide,e=Math.Clamp((MathF.Asin(Math.Clamp(v.X/l,-1,1))/MathF.PI+.5f)*high-.5f,0,high-1.001f);
        int i=(int)u,j=(int)e;float f=u-i,g=e-j;
        float At(int a,int b)=>skull[b*wide+a%wide];
        return (At(i,j)*(1-f)+At(i+1,j)*f)*(1-g)+(At(i,j+1)*(1-f)+At(i+1,j+1)*f)*g;
    }
    // Wind comes in gusts that travel over the head.
    V Blow(V at,float time) {
        if(wind==V.Zero) return V.Zero;
        float speed=wind.Length();V way=wind/speed;
        float along=V.Dot(at,way)*3-time*speed*1.1f;
        float wave=.55f*MathF.Sin(along*1.7f+.6f)+.3f*MathF.Sin(along*4.1f+at.Y*9)+.15f*MathF.Sin(along*9.7f+at.X*23);
        V cross=V.Cross(way,V.UnitY);
        float swing=.5f*MathF.Sin(time*2.3f+at.Y*6)+.3f*MathF.Sin(time*5.9f+at.X*11);
        return wind*(1+gust*wave)+cross*(speed*.35f*gust*swing)+V.UnitY*(speed*.15f*gust*MathF.Sin(time*3.7f+at.Z*14));
    }
    void Start() {
        sub=Math.Max(1,(int)MathF.Ceiling(Steps*60f/fps));
        x=new V[count*per];old=new V[count*per];before=new V[count*per];after=new V[count*per];far=new float[count*per];
        var m=head(0);
        for(int i=0;i<x.Length;i++)x[i]=old[i]=V.Transform(rest[i],m);
        for(int i=0;i<x.Length;i++)far[i]=i%per==0?0:V.Distance(x[i],x[i-1]);
        done=-(long)MathF.Ceiling(settle*fps*sub);
        if(wind==V.Zero&&hang==0)done=0;
        Array.Clear(before);Array.Clear(after);
    }
    /// Brings the leaders to a moment, in frames, and gives how far each of their
    /// points is from where the head alone would carry it.
    public void At(float at,V[] offset) {
        long want=(long)MathF.Ceiling(at*(sub==0?1:sub));
        if(sub==0||want<done-1) {Start();want=(long)MathF.Ceiling(at*sub);}
        while(done<want) Step();
        float part=Math.Clamp(at*sub-(done-1),0,1);
        Parallel.For(0,count,g=>{for(int i=g*per;i<(g+1)*per;i++)offset[i]=V.Lerp(before[i],after[i],part);});
    }
    void Step() {
        done++;
        float dt=1f/(fps*sub),time=done*dt;
        var m=head(Math.Max(0,done)/(float)sub);
        Matrix4x4.Invert(m,out var back);
        float scale=V.TransformNormal(V.UnitX,m).Length();
        // The cut already hangs as it should. Only a tilted head adds weight.
        V lean=new V(0,-9.81f,0)+V.Normalize(V.TransformNormal(V.UnitY,m))*(9.81f*(1-hang));
        foreach(var b in solids){b.m=b.place(Math.Max(0,done)/(float)sub);Matrix4x4.Invert(b.m,out b.back);}
        (before,after)=(after,before);
        Parallel.For(0,count,g=>{
            int o=g*per;
            Span<V> goal=stackalloc V[per],p=stackalloc V[per];
            for(int j=0;j<per;j++)goal[j]=V.Transform(rest[o+j],m);
            p[0]=goal[0];p[1]=goal[1];
            V blow=Blow(goal[per-1],time);
            for(int j=2;j<per;j++) {
                float t=j/(per-1f),hz=rootHertz+(tipHertz-rootHertz)*MathF.Sqrt(t);
                V now=x[o+j],v=now-old[o+j];
                V next=now+v*MathF.Exp(-air*dt)+(lean+blow*air)*dt*dt;
                float w=2*MathF.PI*hz*dt;w=w*w/(1+w*w);
                p[j]=next+(goal[j]-next)*w;
            }
            for(int pass=0;pass<3;pass++) {
                // Each piece wants to lean on the one below it as it does at rest.
                for(int j=1;j<per-1;j++) {
                    V was=goal[j]-goal[j-1],now=p[j]-p[j-1];
                    float l=was.Length()*now.Length();
                    if(l<1e-12f) continue;
                    V axis=V.Cross(was,now);float c=V.Dot(was,now)/l;
                    var turn=Q.Normalize(new Q(axis/l,1+Math.Max(c,-.999f)));
                    V target=p[j]+V.Transform(goal[j+1]-goal[j],turn);
                    p[j+1]+=(target-p[j+1])*bend;
                }
                for(int j=2;j<per;j++) {
                    V d=p[j]-p[j-1];float l=d.Length();
                    if(l<1e-9f) continue;
                    d*=(l-far[o+j])/l;
                    if(j==2) p[j]-=d;else{p[j]-=d*.5f;p[j-1]+=d*.5f;}
                }
            }
            for(int j=2;j<per;j++) {
                V d=p[j]-p[j-1];float l=d.Length();
                if(l>1e-9f) p[j]=p[j-1]+d*(far[o+j]/l);
                // Hair lies on the head, the neck and the shoulders, in layers.
                float layer=.003f+.008f*((g*2654435761u>>8)%1000)/1000f;
                foreach(var b in solids) {
                    V s=V.Transform(p[j],b.back);
                    float deep=(layer-b.Feel(s,out V way))*Math.Min(1,(j-1)/3f);
                    if(deep<=0) continue;
                    p[j]=V.Transform(s+way*deep,b.m);
                    V slide=p[j]-old[o+j];old[o+j]+=slide*.35f;
                }
                if(solids.Count>0) continue;
                // Never into the head, and not flatter on it than half as high as the cut.
                V q=V.Transform(p[j],back)-middle;float r=q.Length();
                if(r<.16f) {
                    V own=rest[o+j]-middle;
                    float skin=Reach(q),least=skin+MathF.Max(.0006f,.5f*MathF.Min(.03f,own.Length()-Reach(own)));
                    if(r<least) {
                        p[j]=V.Transform(middle+q*(least/r),m);
                        old[o+j]+=(p[j]-old[o+j])*.25f;
                    }
                }
            }
            for(int j=0;j<per;j++) {
                // What a correction moved does not count as speed in full.
                V was=x[o+j];
                old[o+j]=j<2?p[j]:was;
                x[o+j]=p[j];
                after[o+j]=p[j]-goal[j];
            }
        });
    }
}

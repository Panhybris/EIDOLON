using System.Globalization;
// People and hair for films. A person is loaded once, posed anew for every
// instant the shutter is open, and lit by the same light as everything else.
using System.Numerics;
using System.Runtime.InteropServices;
using V = System.Numerics.Vector3;
using Q = System.Numerics.Quaternion;

namespace EidolonFilm;

/// A set of strands: hair, fur, grass or thread. Each point is x, y, z and radius.
public sealed class Strands {
    public Vector4[] rest, now;
    public int count, per;
    public int[] part, tri;      // where each strand is rooted on a person
    public Vector2[] spot;
    public bool late;            // hidden while its person moved
    public Sway sway;            // leading hairs that swing, when it moves on its own
    public Thing item;
    Buf points, index, info, staging, strip, stripIndex, stripStaging;
    Accel blas;
    public int Segments => count*(per-1);
    internal void Prepare(Renderer r) {
        int np=count*per, ns=Segments;
        var ix=new uint[ns]; var tell=new uint[ns];
        Parallel.For(0,count,s=>{
            for(int j=0;j<per-1;j++) {
                int k=s*(per-1)+j;
                ix[k]=(uint)(s*per+j);
                // strand number, how far along it is, and whether it has neighbours
                tell[k]=(uint)s&0x3fffffu|(uint)(255*j/Math.Max(1,per-2))<<22|(j>0?0x40000000u:0)|(j<per-2?0x80000000u:0);
            }
        });
        index=r.g.Upload<uint>(ix); info=r.g.Upload<uint>(tell);
        points=r.g.Make(16UL*(ulong)np); staging=r.g.Make(16UL*(ulong)np,true);
        if(r.g.roundStrands) return;
        // Two crossed flat strips stand in for each round strand.
        var si=new uint[ns*12];
        Parallel.For(0,ns,k=>{
            uint a=ix[k]*4,b=a+4;int o=k*12;
            si[o]=a;si[o+1]=a+1;si[o+2]=b;si[o+3]=b;si[o+4]=a+1;si[o+5]=b+1;
            si[o+6]=a+2;si[o+7]=a+3;si[o+8]=b+2;si[o+9]=b+2;si[o+10]=a+3;si[o+11]=b+3;
        });
        stripIndex=r.g.Upload<uint>(si);
        strip=r.g.Make(64UL*(ulong)np); stripStaging=r.g.Make(64UL*(ulong)np,true);
    }
    internal void Record(Renderer r) {
        int np=count*per;
        now.AsSpan(0,np).CopyTo(staging.Span<Vector4>());
        if(!r.g.roundStrands) {
            var v=new Vtx[np*4];
            Parallel.For(0,count,s=>{
                for(int j=0;j<per;j++) {
                    int k=s*per+j;
                    var a=now[s*per+Math.Max(0,j-1)];var b=now[s*per+Math.Min(per-1,j+1)];var c=now[k];
                    V run=new(b.X-a.X,b.Y-a.Y,b.Z-a.Z),p=new(c.X,c.Y,c.Z);
                    V t=run.LengthSquared()>1e-18f?V.Normalize(run):V.UnitY;
                    V u=V.Normalize(V.Cross(MathF.Abs(t.Y)>.9f?V.UnitX:V.UnitY,t))*c.W,w=V.Normalize(V.Cross(t,u))*c.W;
                    v[k*4].p=p-u;v[k*4+1].p=p+u;v[k*4+2].p=p-w;v[k*4+3].p=p+w;
                }
            });
            v.AsSpan().CopyTo(stripStaging.Span<Vtx>());
        }
        r.g.Copy(staging,points,16UL*(ulong)np);
        if(!r.g.roundStrands) r.g.Copy(stripStaging,strip,64UL*(ulong)np);
        r.g.Barrier();
        blas=r.g.roundStrands?r.g.StrandBlas(points,index,Segments,blas):r.g.Blas(strip,np*4,stripIndex,Segments*4,true,blas);
        item.g??=new GMesh{v=points,ix=index,at=info,nt=Segments};
        item.g.blas=blas;
        item.seed=item.seed&0x00ffffffu|(r.g.roundStrands?0:0x08000000u);
    }
}

/// The skin around one eye. The clear front of an eye stands out from the ball,
/// and the lids ride over it wherever the eye looks.
public sealed class Lid {
    public int part;
    int eye;int[] points;float[] share;float[] bulge;
    const int Steps=96;
    static float Smooth(float a,float b,float x){x=Math.Clamp((x-a)/(b-a),0,1);return x*x*(3-2*x);}
    public static Lid[] Find(GltfAsset asset) {
        var found=new List<Lid>();
        foreach(var ball in asset.parts) {
            if(!ball.hasRest||ball.flesh||!ball.skinned||!ball.name.Contains("eye",StringComparison.OrdinalIgnoreCase)) continue;
            var skinning=asset.skins[ball.skinIndex];
            int slot=ball.joints0[0],node=skinning.joints[slot];
            // POSITION is in bind space. A full-body export has eye vertices
            // about 1.66 m above the soles, not centred on the eyeball.
            var eyeLocal=skinning.invBind[slot];
            // How far the front stands out from the ball, by the angle from where the eye looks.
            float round=0;
            foreach(var pos in ball.restPos){
                V p=V.Transform(pos,eyeLocal);
                if(p.Z<0)round=MathF.Max(round,p.Length());
            }
            if(!(round>1e-6f))continue;
            var bulge=new float[Steps+1];
            foreach(var pos in ball.restPos){
                V p=V.Transform(pos,eyeLocal);
                if(p.Z<=0)continue;
                float l=p.Length();int k=Math.Clamp((int)MathF.Round(MathF.Acos(Math.Clamp(p.Z/l,-1,1))/(MathF.PI/2)*Steps),0,Steps);
                bulge[k]=MathF.Max(bulge[k],l-round);
            }
            for(int k=Steps-1;k>0;k--)if(bulge[k]==0&&bulge[k+1]>0)bulge[k]=.5f*(bulge[k-1]+bulge[k+1]);
            V mid=default;for(int n=node;n>=0;n=asset.nodes[n].parent)mid=V.Transform(mid*asset.nodes[n].s,asset.nodes[n].r)+asset.nodes[n].t;
            for(int i=0;i<asset.parts.Count;i++) {
                var skin=asset.parts[i];
                if(!skin.flesh||!skin.hasRest) continue;
                var at=new List<int>();var much=new List<float>();
                for(int k=0;k<skin.restPos.Length;k++) {
                    V d=skin.restPos[k]-mid;float l=d.Length()/round;
                    if(l>1.62f||d.Z<-.2f*round) continue;
                    at.Add(k);much.Add(1-Smooth(1.22f,1.62f,l));
                }
                if(at.Count>0)found.Add(new Lid{part=i,eye=node,points=[..at],share=[..much],bulge=bulge});
            }
        }
        return [..found];
    }
    float Out(float cos) {
        float x=MathF.Acos(Math.Clamp(cos,-1,1))/(MathF.PI/2)*Steps;int k=(int)x;
        return k>=Steps?0:bulge[k]+(bulge[k+1]-bulge[k])*(x-k);
    }
    public void Ride(GltfAsset asset,Matrix4x4[] world,Vtx[] shape) {
        int up=asset.nodes[eye].parent;
        V mid=world[eye].Translation,now=V.Normalize(V.TransformNormal(V.UnitZ,world[eye])),rest=V.Transform(V.UnitZ,asset.nodes[eye].r);
        if(up>=0)rest=V.Normalize(V.TransformNormal(rest,world[up]));
        if(V.Dot(now,rest)>.99999f) return;
        for(int i=0;i<points.Length;i++) {
            ref var v=ref shape[points[i]];
            V d=v.p/asset.normScale+asset.normOffset-mid;d/=MathF.Max(1e-6f,d.Length());
            v.p+=d*(share[i]*(Out(V.Dot(d,now))-Out(V.Dot(d,rest)))*asset.normScale);
        }
    }
}

/// One person in a film: a rigged model, the clip it plays and what is added on top.
public sealed partial class Actor {
    public GltfAsset asset;
    public Thing[] parts;
    public string clip="";
    public float[] clipTime;
    public (string joint,float[] degrees)[] turns=[];
    public (string shape,float[] weight)[] shapes=[];
    public Vtx[][] shape;
    Buf[] staging;
    Lid[] lids;
    float last=float.NaN;
    Matrix4x4[] local,world;V[] st,ss;Q[] sr;
    float[][] filmWeights;
    readonly Dictionary<int,Matrix4x4[]> skinPoses=new();
    /// Where the person stands at a moment in frames, and how many frames make a second.
    public Func<float,Matrix4x4> place;
    public int fps=24;
    Dress dress;V[] cloth;
    V[] underT,underS;Q[] underR;Matrix4x4[] underLocal,underWorld;float[][] underWeights;
    // The body under the clothes, also before the film begins. rest: how much of the
    // pose the clothes were made in is still there.
    void Under(float at,float rest,Matrix4x4[] joints) {
        int n=asset.nodes.Count;
        underT??=new V[n];underS??=new V[n];underR??=new Q[n];underLocal??=new Matrix4x4[n];underWorld??=new Matrix4x4[n];
        underWeights??=asset.parts.Select(part=>(float[])part.morphWeights?.Clone()).ToArray();
        float time=at>=0||clipTime.Length<2?Along(clipTime,1,0,at):clipTime[0]+(clipTime[1]-clipTime[0])*at;
        asset.Sample(clip,time,true,underT,underR,underS,underWeights);
        Turn(underR,at);
        if(rest>0)for(int i=0;i<n;i++) {
            var node=asset.nodes[i];
            underT[i]=V.Lerp(underT[i],node.t,rest);underS[i]=V.Lerp(underS[i],node.s,rest);underR[i]=Q.Slerp(underR[i],node.r,rest);
        }
        asset.Resolve(asset.under.skinIndex,joints,underLocal,underWorld,underT,underR,underS);
    }
    static float Along(float[] track,int stride,int k,float at) {
        // A smooth curve through the pictures, so that nothing jerks between them.
        int n=track.Length/stride,i=Math.Clamp((int)at,0,n-1);
        float f=Math.Clamp(at-i,0,1);
        if(n<3) return track[i*stride+k]+(track[Math.Min(i+1,n-1)*stride+k]-track[i*stride+k])*f;
        float P(int j)=>j<0?2*P(0)-P(1):j>=n?2*P(n-1)-P(n-2):track[j*stride+k];
        float a=P(i-1),b=P(i),c=P(i+1),d=P(i+2);
        return b+.5f*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)));
    }
    public bool Update(Renderer r,float at) {
        if(still) return Lie(r);
        if(at==last) return false;
        last=at;
        int nodes=asset.nodes.Count;
        local??=new Matrix4x4[nodes];world??=new Matrix4x4[nodes];st??=new V[nodes];ss??=new V[nodes];sr??=new Q[nodes];
        staging??=new Buf[parts.Length];shape??=new Vtx[parts.Length][];
        filmWeights??=asset.parts.Select(part=>(float[])part.morphWeights?.Clone()).ToArray();
        asset.Sample(clip,Along(clipTime,1,0,at),true,st,sr,ss,filmWeights);
        Turn(sr,at);
        foreach(var pair in skinPoses) asset.Resolve(pair.Key,pair.Value,local,world,st,sr,ss);
        for(int i=0;i<parts.Length;i++) {
            var p=asset.parts[i];var t=parts[i];var m=p.mesh;
            if(shape[i]==null) {
                shape[i]=new Vtx[m.nv];
                Array.Copy(m.v,shape[i],m.nv);
            } else if(!p.skinned) continue;
            if(p.skinned&&(asset.under==null||stiff||held!=null||!asset.nets.Exists(n=>n.part==i)&&!asset.riders.Exists(n=>n.part==i))) {
                if(!skinPoses.TryGetValue(p.skinIndex,out var joints)) {
                    joints=skinPoses[p.skinIndex]=new Matrix4x4[asset.skins[p.skinIndex].joints.Length];
                    asset.Resolve(p.skinIndex,joints,local,world,st,sr,ss);
                }
                float[] weights=null;
                if(p.morphPos!=null) {
                    weights=filmWeights[i]??=new float[p.morphPos.Length];
                    foreach(var (name,weight) in shapes) {
                        int j=Array.IndexOf(p.morphNames??[],name),half=Array.IndexOf(p.morphNames??[],name+"_half");
                        float w=Along(weight,1,0,at);
                        // A lid travels around the eye. A shape for half the way keeps it off the ball.
                        if(half>=0){
                            w=Math.Clamp(w,0,1);
                            // A procedural glance may add a blink to an animated face.
                            // Recover lid travel from the two shape coefficients.
                            if(j>=0 && clip.Length!=0 && name.StartsWith("blink_",StringComparison.Ordinal)){
                                float keyed=Math.Clamp(.5f*weights[half]+weights[j],0,1);
                                w=1-(1-keyed)*(1-w);
                            }
                            weights[half]=1-MathF.Abs(2*w-1);w=Math.Max(0,2*w-1);
                        }
                        if(j>=0) weights[j]=w;
                    }
                }
                asset.SkinInto(p,joints,shape[i],true,weights);
                lids??=Lid.Find(asset);
                foreach(var lid in lids)if(lid.part==i)lid.Ride(asset,world,shape[i]);
            }
            var g=t.g;
            if(g==null) {
                g=t.g=new GMesh{v=r.g.Make(16UL*(ulong)m.nv),ix=r.g.Upload<uint>(m.ix.AsSpan(0,m.nt*3)),nt=m.nt};
                g.at=g.ix;
            }
            staging[i]??=r.g.Make(16UL*(ulong)m.nv,true);
            shape[i].AsSpan(0,m.nv).CopyTo(staging[i].Span<Vtx>());
        }
        if(asset.nets.Count>0&&asset.under!=null&&held==null&&!stiff) {
            dress??=new Dress(asset){fps=fps,pose=Under,place=place};
            cloth??=new V[dress.cloth.count];
            dress.At(at,cloth);
            Follow();
            Matrix4x4.Invert(place(at),out var back);
            for(int k=0;k<asset.nets.Count;k++) {
                int i=asset.nets[k].part;
                dress.Cover(k,cloth,back,shape[i]);
                shape[i].CopyTo(staging[i].Span<Vtx>());
            }
            foreach(var ride in asset.riders) {
                dress.Cover(ride.net,cloth,back,shape[ride.part],ride);
                shape[ride.part].CopyTo(staging[ride.part].Span<Vtx>());
            }
        }
        // All index uploads must finish before recording the moving geometry.
        // One fence per actor avoids a CPU/GPU round trip at every sleeve and eye.
        r.g.Begin();
        for(int i=0;i<parts.Length;i++) {
            var p=asset.parts[i]; var g=parts[i].g; var m=p.mesh;
            if(!p.skinned && g.blas!=null)continue;
            r.g.Copy(staging[i],g.v,16UL*(ulong)m.nv);
            r.g.Barrier();
            g.blas=r.g.Blas(g.v,m.nv,g.ix,m.nt,true,g.blas);
        }
        r.g.End();
        return true;
    }
    static Matrix4x4 Frame(V a,V b,V c,out V e1,out V e2) {
        e1=b-a;e2=c-a;
        V n=V.Normalize(V.Cross(e1,e2)),t=V.Normalize(e1),u=V.Cross(n,t);
        return new(t.X,t.Y,t.Z,0,u.X,u.Y,u.Z,0,n.X,n.Y,n.Z,0,0,0,0,1);
    }
    Matrix4x4[] headLocal,headWorld,headJoints;V[] headT,headS;Q[] headR;
    /// How the skin around a point of the model moves as one piece, at a moment in frames.
    public Matrix4x4 Joint(int part,int point,float at) {
        var p=asset.parts[part];
        var own=Matrix4x4.CreateTranslation(-asset.normOffset)*Matrix4x4.CreateScale(asset.normScale);
        if(!p.skinned) return own;
        int nodes=asset.nodes.Count,best=0,reach=p.reach;
        for(int k=1;k<reach;k++)if(p.weights0[reach*point+k]>p.weights0[reach*point+best])best=k;
        headLocal??=new Matrix4x4[nodes];headWorld??=new Matrix4x4[nodes];headT??=new V[nodes];headS??=new V[nodes];headR??=new Q[nodes];
        headJoints??=new Matrix4x4[asset.skins[p.skinIndex].joints.Length];
        asset.EvaluatePose(p.skinIndex,clip,Along(clipTime,1,0,at),true,headJoints,headLocal,headWorld,headT,headR,headS,adjust:(_,turn,_)=>Turn(turn,at));
        return headJoints[p.joints0[reach*point+best]]*own;
    }
    void Turn(Q[] turn,float at) {
        foreach(var (joint,degrees) in turns) {
            int j=asset.nodes.FindIndex(n=>n.name.Equals(joint,StringComparison.OrdinalIgnoreCase));
            if(j<0) throw new InvalidDataException("No joint named "+joint);
            const float rad=MathF.PI/180;
            V more=held!=null&&held.TryGetValue(j,out var by)?by:V.Zero;
            turn[j]=Q.Normalize(turn[j]*Q.CreateFromYawPitchRoll((Along(degrees,3,1,at)+more.Y)*rad,(Along(degrees,3,0,at)+more.X)*rad,(Along(degrees,3,2,at)+more.Z)*rad));
        }
        if(held==null) return;
        foreach(var (j,by) in held) if(!turns.Any(k=>asset.nodes[j].name.Equals(k.joint,StringComparison.OrdinalIgnoreCase))){
            const float rad=MathF.PI/180;turn[j]=Q.Normalize(turn[j]*Q.CreateFromYawPitchRoll(by.Y*rad,by.X*rad,by.Z*rad));
        }
    }
    /// Bones that an editor holds in its hand: degrees on top of what the film says. Meanwhile the clothes
    /// go along with the skin, because their fall is worked out only when the film is read again.
    Dictionary<int,V> held;
    /// Clothes go along with the skin in the whole film. Somebody who poses a body does not want to wait for cloth.
    public bool Stiff{get=>stiff;set{if(stiff==value)return;stiff=value;last=float.NaN;lids=null;}}
    bool stiff;
    public void Hold(List<(string joint,V degrees)> bones) {
        if(held==null&&(bones==null||bones.Count==0)) return;
        held=bones==null||bones.Count==0?null:bones.ToDictionary(k=>{
            int j=asset.nodes.FindIndex(n=>n.name.Equals(k.joint,StringComparison.OrdinalIgnoreCase));
            return j>=0?j:throw new InvalidDataException("No joint named "+k.joint);},k=>k.degrees);
        last=float.NaN;lids=null;
    }
    /// Where every bone stands at a moment, for an editor: its place, rest turn and size on the bone above it, and its degrees.
    public string Bones(float at) {
        int n=asset.nodes.Count;var t=new V[n];var s=new V[n];var q=new Q[n];
        asset.Sample(clip,Along(clipTime,1,0,at),true,t,q,s,asset.parts.Select(part=>(float[])part.morphWeights?.Clone()).ToArray());
        var own=Matrix4x4.CreateTranslation(-asset.normOffset)*Matrix4x4.CreateScale(asset.normScale)*place(at);
        if(!Matrix4x4.Decompose(own,out V size,out Q way,out V stand)) throw new InvalidDataException("This person stands in a place that has no clear turn");
        var joints=asset.skins.SelectMany(k=>k.joints).ToHashSet();
        string N(float x)=>x.ToString("R",CultureInfo.InvariantCulture);
        string Three(V v)=>$"[{N(v.X)},{N(v.Y)},{N(v.Z)}]";string Four(Q v)=>$"[{N(v.X)},{N(v.Y)},{N(v.Z)},{N(v.W)}]";
        return "{\"root\":{\"t\":"+Three(stand)+",\"q\":"+Four(way)+",\"s\":"+N(size.X)+"},\"bones\":["+string.Join(",",Enumerable.Range(0,n).Select(i=>{
            var d=turns.FirstOrDefault(k=>asset.nodes[i].name.Equals(k.joint,StringComparison.OrdinalIgnoreCase)).degrees;V now=d==null?V.Zero:new(Along(d,3,0,at),Along(d,3,1,at),Along(d,3,2,at));
            return "{\"name\":"+System.Text.Json.JsonSerializer.Serialize(asset.nodes[i].name)+",\"up\":"+asset.nodes[i].parent+",\"t\":"+Three(t[i])+",\"q\":"+Four(q[i])+",\"s\":"+N(s[i].X)+",\"turn\":"+Three(now)+",\"joint\":"+(joints.Contains(i)?"true":"false")+"}";}))+"]}";
    }
    /// Lets the leading hairs feel the clothes as they hang at the moment last drawn.
    int[] weave;
    public void Brush(Sway s) {
        if(dress==null||s.solids.Count==0) return;
        if(weave==null) {
            var tri=new List<int>();int o=0;
            foreach(var net in asset.nets){foreach(int i in net.tri)tri.Add(i+o);o+=net.points.restPos.Length;}
            weave=[..tri];
        }
        s.Wear(cloth,weave,last);
    }
    // How fast the liveliest hundredth of the points goes, in metres a second.
    static float Shake(Cloth c){var all=c.v.Select(k=>k.Length()).Order().ToArray();return all[all.Length*99/100];}
    bool[] sleeves;
    bool[] Sleeves() {
        if(sleeves!=null) return sleeves;
        var all=new List<bool>();
        foreach(var net in asset.nets) {
            var p=net.points;var names=asset.skins[p.skinIndex].joints.Select(j=>asset.nodes[j].name.StartsWith("UpperArm",StringComparison.Ordinal)).ToArray();
            for(int i=0;i<p.restPos.Length;i++){float sum=0;for(int c=0;c<p.reach;c++)if(names[p.joints0[p.reach*i+c]])sum+=p.weights0[p.reach*i+c];all.Add(sum>.8f);}
        }
        return sleeves=[..all];
    }
    /// For tests: the points of the drawn skin that lie outside the cloth over them, and
    /// how far the farthest sticks out. The skin beside a collar or a hem does not count.
    (int count,float most,string where) Bare() {
        Matrix4x4.Invert(place(last),out var back);
        var skin=new Flesh{now=Array.ConvertAll(cloth,p=>V.Transform(p,back)),tri=dress.cloth.tri};skin.was=skin.now;skin.Sort();
        var found=new List<(V at,float off,int part,float felt)>();
        // The sleeves go with the arms: there a bare arm counts, beside the trunk it does not.
        var arms=Sleeves();bool Sleeve(V at){float near=9;bool arm=false;for(int i=0;i<skin.now.Length;i+=1){float e=V.DistanceSquared(skin.now[i],at);if(e<near){near=e;arm=arms[i];}}return arm;}
        for(int i=0;i<asset.parts.Count;i++) {
            if(!asset.parts[i].name.StartsWith("Skin",StringComparison.Ordinal)) continue;
            foreach(var q in shape[i]) {
                if(!skin.Near(q.p,out V at,out V n,out _)) continue;
                V off=q.p-at;float l=off.Length(),d=V.Dot(off,n);
                if(d>.0005f&&l<skin.Margin&&d>.9f*l&&(asset.parts[i].name=="Skin"||Sleeve(at))){dress.cloth.body.Near(V.Transform(q.p,place(last)),out V on,out V up,out _);
                    // The inner side of a hood stands beside the bare neck. It covers nothing there.
                    if(V.Dot(V.TransformNormal(n,place(last)),up)<=0) continue;
                    found.Add((q.p,d,i,V.Dot(V.Transform(q.p,place(last))-on,up)));}
            }
        }
        string where=string.Join(" ",found.GroupBy(k=>(k.part,MathF.Round(k.at.X*10)*10,MathF.Round(k.at.Y*10)*10,MathF.Round(k.at.Z*10)*10)).OrderByDescending(g=>g.Count()).Take(8).Select(g=>FormattableString.Invariant($"p{g.Key.Item1}({g.Key.Item2} {g.Key.Item3} {g.Key.Item4}):{g.Count()} off {g.Max(k=>k.off)*1000:0.0} felt {g.Average(k=>k.felt)*1000:0.0}")));
        return (found.Count,found.Count>0?found.Max(k=>k.off):0,where);
    }
    /// For tests: how the clothes do at a moment, as one line.
    public string Clothes(Renderer r,float at) {
        Update(r,at);if(dress==null) return "{}";
        var c=dress.cloth;var l=c.Look();var bare=Bare();var cross=c.Crossings();int inside=0;
        for(int i=0;i<c.count;i++) if(c.body.Near(c.x[i],out V on,out V n,out _)&&V.Dot(c.x[i]-on,n)<-.001f) inside++;
        string Where(bool two)=>string.Join(" ",cross.Where(k=>k.two==two).GroupBy(k=>(MathF.Round(k.at.X*10)*10,MathF.Round(k.at.Y*10)*10,MathF.Round(k.at.Z*10)*10)).OrderByDescending(g=>g.Count()).Take(5).Select(g=>FormattableString.Invariant($"({g.Key.Item1} {g.Key.Item2} {g.Key.Item3}):{g.Count()}")));
        return FormattableString.Invariant($"{{\"frame\":{at},\"points\":{c.count},\"stretch\":{l.stretch:0.0000},\"worst\":{l.worst:0.000},\"insideBody\":{inside},\"deepMm\":{l.deep*1000:0.0},\"skinOut\":{bare.count},\"skinOutMm\":{bare.most*1000:0.0},\"whereSkinCm\":\"{bare.where}\",\"fastest\":{l.fast:0.000},\"shake\":{Shake(c):0.0000},\"itself\":{cross.Count(k=>!k.two)},\"other\":{cross.Count(k=>k.two)},\"whereItselfCm\":\"{Where(false)}\",\"whereOtherCm\":\"{Where(true)}\"}}");
    }
    /// A hair keeps its place beside its leaders, and that place turns with the head, so
    /// it can turn into the back. No point of a hair may end inside the clothed body.
    public void Rise(Strands h) {
        var body=h.sway.Body;if(body==null||body.cell<=0) return;
        Matrix4x4.Invert(body.place(last),out var into);into=place(last)*into;
        Matrix4x4.Invert(into,out var back);
        Parallel.For(0,h.count,s=>{
            // Hairs lie on each other, not all at one height.
            float luck=(uint)(s*2654435761L)/4294967296f,least=.0008f+.0035f*luck*luck;
            for(int j=s*h.per+1;j<(s+1)*h.per;j++) {
                var q=h.now[j];V p=V.Transform(new V(q.X,q.Y,q.Z),into);
                float away=body.Feel(p,out V way);
                if(away>=least) continue;
                // Where it was cut closer than that, as at the nape, it stays as close.
                var r=h.rest[j];float keep=Math.Min(least,body.Rest(new V(r.X,r.Y,r.Z)));
                if(away>=keep) continue;
                p=V.Transform(p+way*(keep-away),back);h.now[j]=new(p.X,p.Y,p.Z,q.W);
            }
        });
    }
    /// For tests: how many hairs lie more than 1 mm under the cloth as it is drawn, how
    /// many come near it, how deep the deepest lies, and how far most of the cloth on the
    /// back hangs outside the place where it lay when the hair was cut.
    public (int under,int near,float deep,float off) Sunk(Strands h) {
        if(dress==null||h.sway.solids.Count==0) return default;
        Matrix4x4.Invert(place(last),out var back);
        var skin=new Flesh{now=Array.ConvertAll(cloth,p=>V.Transform(p,back)),tri=weave};skin.was=skin.now;skin.Sort();
        var deep=new float[h.count];
        Parallel.For(0,h.count,s=>{
            deep[s]=-1;
            for(int j=s*h.per;j<(s+1)*h.per;j++) {
                var q=h.now[j];V p=new(q.X,q.Y,q.Z);
                if(!skin.Near(p,out V at,out V n,out _)) continue;
                float l=V.Distance(at,p),d=V.Dot(at-p,n);
                // Beside an open edge, like the collar, there is no under and over.
                if(l<skin.Margin&&MathF.Abs(d)>.5f*l) deep[s]=Math.Max(deep[s],d);
            }
        });
        var solid=h.sway.Body;Matrix4x4.Invert(solid.place(last),out var own);
        var gap=new List<float>();
        for(int i=0;i<skin.now.Length;i++) if(skin.normal[i].Z<-.5f){float d=solid.Rest(V.Transform(cloth[i],own));if(d<1)gap.Add(d);}
        gap.Sort();
        return (deep.Count(d=>d>.001f),deep.Count(d=>d>-1),Math.Max(0,deep.Max()),gap.Count>0?gap[gap.Count*19/20]:0);
    }
    /// Hair stands where its skin is now, turned as the skin is turned.
    public void Carry(Strands h,V[] swing=null) {
        h.now??=new Vector4[h.rest.Length];
        float scale=asset.normScale;
        Parallel.For(0,h.count,s=>{
            int i=h.part[s];var p=asset.parts[i];var m=p.mesh;int k=h.tri[s]*3;
            uint a=m.ix[k],b=m.ix[k+1],c=m.ix[k+2];
            V ra,rb,rc;
            if((p.grown??p.restPos) is V[] skin){ra=skin[a];rb=skin[b];rc=skin[c];}
            else{ra=m.v[a].p/scale+asset.normOffset;rb=m.v[b].p/scale+asset.normOffset;rc=m.v[c].p/scale+asset.normOffset;}
            V na=shape[i][a].p,nb=shape[i][b].p,nc=shape[i][c].p;
            var before=Frame(ra,rb,rc,out V e1,out V e2);
            var after=Frame(na,nb,nc,out V f1,out V f2);
            var turn=Matrix4x4.Transpose(before)*after;
            V root=ra+e1*h.spot[s].X+e2*h.spot[s].Y,place=na+f1*h.spot[s].X+f2*h.spot[s].Y;
            for(int j=s*h.per;j<(s+1)*h.per;j++) {
                var q=h.rest[j];
                V moved=place+V.TransformNormal(new V(q.X,q.Y,q.Z)-root,turn)*scale;
                if(swing!=null) for(int of=0;of<3;of++)
                    moved+=swing[h.sway.near[3*s+of]*h.per+j-s*h.per]*h.sway.share[3*s+of];
                h.now[j]=new(moved,q.W*scale);
            }
        });
    }
}

/// Everyone in the film and all their hair, read from the end of a film packet.
public sealed partial class Folk {
    public readonly List<Actor> actors=[];
    public readonly List<Strands> hair=[];
    public readonly HashSet<Thing> things=[];
    readonly Dictionary<Strands,Actor> wearer=[];
    readonly Dictionary<Strands,V[]> swing=[];
    /// Where an object of the film is at a whole frame.
    public Func<int,Thing,Matrix4x4> place;
    public const uint Tag=0x4B4C4F46;
    public static Folk Read(BinaryReader rdr,Stream stream,List<Thing> objects,int frames,Dictionary<int,int[]> shapes=null) {
        var folk=new Folk();
        static void Check(bool ok,string reason){if(!ok)throw new InvalidDataException("EID1: "+reason);}
        int Count(int min,int max){int n=rdr.ReadInt32();Check(n>=min&&n<=max,$"value {n} outside {min}..{max}");return n;}
        float F(){float x=rdr.ReadSingle();Check(float.IsFinite(x),"nonfinite person");return x;}
        float[] Row(long n){
            Check(n<=400_000_000&&stream.Length-stream.Position>=n*4,"truncated person");
            var a=new float[n];stream.ReadExactly(MemoryMarshal.AsBytes(a.AsSpan()));
            foreach(float x in a)Check(float.IsFinite(x),"nonfinite person");
            return a;
        }
        string Text(){
            int n=Count(0,4096);var b=new byte[(n+3)/4*4];stream.ReadExactly(b);
            return System.Text.Encoding.UTF8.GetString(b,0,n);
        }
        Check(Count(1,1)==1,"unknown people version");
        int fps=Count(1,1000);V wind=new(F(),F(),F());float gust=F();
        int people=Count(0,64);
        for(int i=0;i<people;i++){
            string file=Text();float height=F();
            int first=Count(0,objects.Count-1),parts=Count(1,objects.Count-first);
            var look=Row(16);
            var a=new Actor{asset=GltfAsset.Load(file,height,body:true),clip=Text(),clipTime=Row(frames)};
            Check(a.asset.parts.Count==parts,$"{file} has {a.asset.parts.Count} parts, the film expects {parts}");
            if(shapes?.TryGetValue(i,out var shaped)==true)a.Press(shaped,true);
            a.turns=new (string,float[])[Count(0,256)];
            for(int j=0;j<a.turns.Length;j++)a.turns[j]=(Text(),Row(3L*frames));
            a.shapes=new (string,float[])[Count(0,256)];
            for(int j=0;j<a.shapes.Length;j++)a.shapes[j]=(Text(),Row(frames));
            a.parts=new Thing[parts];
            for(int j=0;j<parts;j++){
                var t=a.parts[j]=objects[first+j];var p=a.asset.parts[j];
                t.kind=4;t.mesh=p.mesh;t.seed=0;t.tint=1;
                if(a.asset.ownPaint){folk.things.Add(t);continue;}
                string name=p.name.ToLowerInvariant();
                if(p.flesh){
                    t.flesh=true;
                    t.surface=new(look[0],look[1],look[2],look[3]);
                    t.finish=new(look[4],look[5],0,2);
                    t.tint=look[6];
                }else if(name.Contains("eye")&&!name.Contains("eyelet")&&p.hasRest){
                    t.surface=new(look[8],look[9],look[10],look[11]);
                    t.finish=new(look[12],look[13],0,18);
                }else if(p.weave>0&&p.hasRest){
                    t.surface=new(p.baseColor.X,p.baseColor.Y,p.baseColor.Z,p.roughness);
                    t.finish=new(0,p.weave+.45f*p.wear,0,20);
                }else{
                    t.surface=new(p.baseColor.X,p.baseColor.Y,p.baseColor.Z,p.roughness);
                    t.finish=new(p.metallic,p.clearcoat,p.emission,0);
                }
                folk.things.Add(t);
            }
            a.fps=fps;
            a.place=at=>{
                int f=Math.Max(0,(int)MathF.Floor(at));float u=at-f;
                var m=folk.place(f,a.parts[0]);
                // Someone who walks into the film was walking before it.
                return u==0?m:Matrix4x4.Lerp(m,folk.place(Math.Min(f+1,frames-1),a.parts[0]),u);
            };
            folk.actors.Add(a);
        }
        int sets=Count(0,256);
        for(int i=0;i<sets;i++){
            var t=objects[Count(0,objects.Count-1)];int actor=Count(-1,people-1);
            int n=Count(1,4_000_000),per=Count(2,256);
            var s=Row(8);
            t.kind=5;t.surface=new(s[4],s[5],s[6],s[0]);t.finish=new(s[1],s[2],0,19);t.tint=s[3];t.seed=(uint)(i*7919+13)&0xffffffu;t.mesh=null;
            var h=new Strands{item=t,count=n,per=per,rest=new Vector4[checked(n*per)]};
            Check(stream.Length-stream.Position>=16L*n*per,"truncated strands");
            stream.ReadExactly(MemoryMarshal.AsBytes(h.rest.AsSpan()));
            foreach(var q in h.rest)Check(float.IsFinite(q.X+q.Y+q.Z+q.W)&&q.W>=0,"invalid strand");
            if(actor>=0){
                h.part=new int[n];h.tri=new int[n];h.spot=new Vector2[n];
                stream.ReadExactly(MemoryMarshal.AsBytes(h.part.AsSpan()));
                stream.ReadExactly(MemoryMarshal.AsBytes(h.tri.AsSpan()));
                stream.ReadExactly(MemoryMarshal.AsBytes(h.spot.AsSpan()));
                var parts=folk.actors[actor].asset.parts;
                for(int j=0;j<n;j++)Check((uint)h.part[j]<(uint)parts.Count&&(uint)h.tri[j]<(uint)parts[h.part[j]].mesh.nt,"strand without a root");
                folk.wearer[h]=folk.actors[actor];
                int lead=Count(0,20000);
                if(lead>0){
                    V[] Points(int many){var a=Row(3L*many);var v=new V[many];for(int j=0;j<many;j++)v[j]=new(a[3*j],a[3*j+1],a[3*j+2]);return v;}
                    var how=Row(6);
                    var w=h.sway=new Sway{count=lead,per=per,fps=fps,wind=wind,gust=gust,rootHertz=how[0],tipHertz=how[1],bend=how[2],air=how[3],settle=how[4],hang=how[5],rest=Points(lead*per)};
                    w.near=new int[3*n];stream.ReadExactly(MemoryMarshal.AsBytes(w.near.AsSpan()));
                    w.share=Row(3L*n);
                    foreach(int j in w.near)Check((uint)j<(uint)lead,"hair follows no leader");
                    w.middle=new(F(),F(),F());w.wide=Count(8,4096);w.high=Count(8,4096);w.skull=Row((long)w.wide*w.high);
                    var who=folk.actors[actor];int part=h.part[0],point=(int)parts[part].mesh.ix[3*h.tri[0]];
                    Func<float,Matrix4x4> Along(int piece,int spot)=>at=>{
                        int f=(int)at;float u=at-f;
                        var a=folk.place(f,t);var m=u>0?Matrix4x4.Lerp(a,folk.place(f+1,t),u):a;
                        return who.Joint(piece,spot,at)*m;
                    };
                    w.head=Along(part,point);
                    int bodies=Count(0,16);
                    for(int j=0;j<bodies;j++){
                        int piece=Count(0,parts.Count-1),spot=Count(0,parts[piece].mesh.nv-1);
                        var b=new Solid{x=Count(2,1024),y=Count(2,1024),z=Count(2,1024)};
                        b.low=new(F(),F(),F());b.cell=F();b.far=Row((long)b.x*b.y*b.z);b.place=Along(piece,spot);
                        w.solids.Add(b);
                    }
                    folk.swing[h]=new V[lead*per];
                }
            }else h.now=h.rest;
            folk.hair.Add(h);folk.things.Add(t);
        }
        return folk;
    }
    /// Runs the swinging hair of some frames without a picture, measures it, and
    /// writes the leading hairs for a look.
    public string Measure(IEnumerable<int> frames,string file,Renderer r=null) {
        using var raw=File.Create(file);
        var lines=new List<string>();
        foreach(var h in hair) {
            if(h.sway==null) continue;
            var s=swing[h];var clock=new System.Diagnostics.Stopwatch();double worst=0,all=0,work=0;int many=0;float stretch=0,deep=0,fast=0,middle=0;
            void Wear(float at){if(r!=null&&wearer.TryGetValue(h,out var a)){a.Update(r,at);a.Brush(h.sway);}}
            Wear(0);h.sway.At(0,s);int under=0,near=0;float deepest=0,cloth=0;
            var me=System.Diagnostics.Process.GetCurrentProcess();
            foreach(int f in frames) {
                Wear(f);me.Refresh();var busy=me.TotalProcessorTime;clock.Restart();h.sway.At(f,s);double t=clock.Elapsed.TotalMilliseconds;me.Refresh();if(f>0)work+=(me.TotalProcessorTime-busy).TotalMilliseconds;
                if(f>0){worst=Math.Max(worst,t);all+=t;many++;}
                var (a,b,c,d,now)=h.sway.Look();
                stretch=Math.Max(stretch,a);deep=Math.Max(deep,b);fast=Math.Max(fast,c);middle=d;
                raw.Write(MemoryMarshal.AsBytes(now.AsSpan()));
                if(r!=null&&wearer.TryGetValue(h,out var who)) {
                    Update(r,f);var (u,n,low,off)=who.Sunk(h);
                    under=Math.Max(under,u);near=Math.Max(near,n);deepest=Math.Max(deepest,low);cloth=Math.Max(cloth,off);
                }
            }
            lines.Add(FormattableString.Invariant($"{{\"leaders\":{h.sway.count},\"points\":{h.sway.per},\"hairs\":{h.count},\"stretch\":{stretch:0.00000},\"inside\":{deep:0.00000},\"fastest\":{fast:0.000},\"speedAtEnd\":{middle:0.00000},\"frameMs\":{all/Math.Max(1,many):0.00},\"slowestMs\":{worst:0.00},\"processorMs\":{work/Math.Max(1,many):0.00},\"atCloth\":{near},\"underCloth\":{under},\"deepestMm\":{deepest*1000:0.0},\"clothOffMm\":{cloth*1000:0.0}}}"));
        }
        return "["+string.Join(",",lines)+"]";
    }
    public void Upload(Renderer r) {
        r.people=true;
        foreach(var h in hair) h.Prepare(r);
        foreach(var a in actors)for(int i=0;i<a.parts.Length;i++)
            a.parts[i].textureAddress=r.g.Upload<uint>(a.asset.parts[i].table).addr;
    }
    public void Update(Renderer r,float at) {
        var moved=new HashSet<Actor>();
        var clock=System.Diagnostics.Stopwatch.StartNew();
        double pose=0,hang=0,carry=0,card=0;
        double Lap(){double t=clock.Elapsed.TotalMilliseconds;clock.Restart();return t;}
        foreach(var a in actors)if(a.Update(r,at))moved.Add(a);
        bool recording=false;
        pose=Lap();
        foreach(var h in hair){
            if(h.item.hidden&&h.item.g!=null){h.late=true;continue;}
            if(wearer.TryGetValue(h,out var a)){
                if(h.sway!=null&&!a.Still){
                    // The film's own ways, turned back into the person's.
                    var s=swing[h];if(moved.Contains(a))a.Brush(h.sway);h.sway.At(at,s);hang+=Lap();
                    int f=(int)at;var m=place(f,h.item);if(at>f)m=Matrix4x4.Lerp(m,place(f+1,h.item),at-f);
                    Matrix4x4.Invert(m,out var back);
                    for(int i=0;i<s.Length;i++)s[i]=V.TransformNormal(s[i],back);
                    a.Carry(h,s);a.Rise(h);
                }else{if(!moved.Contains(a)&&!h.late)continue;a.Carry(h);}
                h.late=false;
            }
            else if(h.item.g!=null)continue;
            carry+=Lap();
            if(!recording){r.g.Begin();recording=true;}
            h.Record(r);
            card+=Lap();
        }
        if(recording){r.g.End();card+=Lap();}
        if(Environment.GetEnvironmentVariable("EIDOLON_TIMES")!=null)
            Console.Error.WriteLine($"people at {at:0.00}: pose {pose:0.0} ms, swing {hang:0.0} ms, hair to skin {carry:0.0} ms, hair to card {card:0.0} ms");
    }
}

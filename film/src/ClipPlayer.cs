// Animation samples belong to the instance. The immutable asset can be posed by many workers.
using System.Numerics;
using V = System.Numerics.Vector3;
using Q = System.Numerics.Quaternion;
using M = System.Numerics.Matrix4x4;
namespace EidolonFilm;

public sealed class LocalPose {
    public readonly V[] T, S;
    public readonly Q[] R;
    public readonly float[][] Weights;
    internal LocalPose(GltfAsset a) {
        T = new V[a.nodes.Count]; S = new V[T.Length]; R = new Q[T.Length];
        Weights = a.parts.Select(p => (float[])p.morphWeights?.Clone()).ToArray();
    }
    internal void Mix(LocalPose a, LocalPose b, float u) {
        for (int i=0; i<T.Length; i++) {
            T[i]=V.Lerp(a.T[i],b.T[i],u);
            R[i]=Q.Normalize(Q.Slerp(a.R[i],b.R[i],u));
            S[i]=V.Lerp(a.S[i],b.S[i],u);
        }
        for (int p=0; p<Weights.Length; p++) {
            if (Weights[p]==null) continue;
            for (int i=0; i<Weights[p].Length; i++)
                Weights[p][i]=N.Mix(a.Weights[p][i],b.Weights[p][i],u);
        }
    }
}

public sealed class ClipPlayer {
    readonly GltfAsset asset;
    readonly int skin;
    readonly M[] local,world;
    public readonly M[] Joints;
    public readonly LocalPose Local;
    LocalPose previous;
    string last;
    float elapsed;
    const float Fade=.18f;
    public ClipPlayer(GltfAsset asset,int skin) {
        this.asset=asset; this.skin=skin;
        Local=new(asset); local=new M[asset.nodes.Count]; world=new M[local.Length];
        Joints=new M[asset.skins[skin].joints.Length];
    }
    public bool Fading => previous!=null && elapsed<Fade;
    public void Update(string name,float seconds,bool loop,int hz,float dt) {
        if (last!=null && !string.Equals(last,name,StringComparison.OrdinalIgnoreCase)) {
            previous??=new(asset);
            previous.Mix(Local,Local,0);
            elapsed=0;
        }
        last=name;
        if (hz<=0 || !asset.InterpolateCrowd(name,seconds,loop,hz,Local))
            asset.Sample(name,seconds,loop,Local.T,Local.R,Local.S,Local.Weights);
        if (Fading) {
            elapsed=MathF.Min(Fade,elapsed+MathF.Max(dt,0));
            Local.Mix(previous,Local,N.Smooth(0,Fade,elapsed));
        }
        asset.Resolve(skin,Joints,local,world,Local.T,Local.R,Local.S);
    }
}

public sealed partial class GltfAsset {
    sealed class SkinArena(int n) {
        [ThreadStatic] static SkinArena scratch;
        public readonly Q[] Real=new Q[n], Dual=new Q[n];
        public readonly float[] Flex=new float[n];
        public readonly M[] Normal=new M[n];
        public static SkinArena For(int count) {
            if (scratch==null || scratch.Real.Length<count) scratch=new(count);
            return scratch;
        }
    }
    static bool HasScale(in M m) =>
        MathF.Abs(new V(m.M11,m.M12,m.M13).LengthSquared()-1)>1e-5f ||
        MathF.Abs(new V(m.M21,m.M22,m.M23).LengthSquared()-1)>1e-5f ||
        MathF.Abs(new V(m.M31,m.M32,m.M33).LengthSquared()-1)>1e-5f || m.GetDeterminant()<0;

    static void ValidateChannel(GltfChannel c) {
        var t=c.times;
        int n=t.Length*(c.cubic?3:1);
        if (n==0 || (c.cubic && t.Length<2) || c.values.Length==0 || c.values.Length%n!=0 ||
            (c.path!=3 && c.values.Length/n!=(c.path==1?4:3)) ||
            c.values.Any(x=>!float.IsFinite(x))) throw new InvalidDataException("Invalid animation channel layout");
        for (int i=0; i<t.Length; i++)
            if (!float.IsFinite(t[i]) || t[i]<0 || (i>0 && t[i]<=t[i-1]))
                throw new InvalidDataException("Invalid animation key times");
    }
    // glTF 2.0 Appendix C. A cubic key is [incoming derivative, value, outgoing derivative].
    readonly struct Segment {
        readonly float[] data;
        readonly int a,b;
        readonly float h00,h01,h10,h11,u;
        readonly bool cubic;
        public readonly int width;
        public Segment(GltfChannel c,float t) {
            var times=c.times;
            data=c.values;
            int stride=data.Length/times.Length;
            width=stride/(c.cubic?3:1);
            int i=Array.BinarySearch(times,t);
            if (i<0) i=Math.Max(0,~i-1);
            int j=c.step ? i : Math.Min(i+1,times.Length-1);
            a=i*stride+(c.cubic?width:0); b=j*stride+(c.cubic?width:0);
            float dt=times[j]-times[i];
            u=dt>0?Math.Clamp((t-times[i])/dt,0,1):0;
            cubic=c.cubic;
            h01=u*u*(3-2*u); h00=1-h01;
            h10=dt*u*(1-u)*(1-u); h11=dt*u*u*(u-1);
        }
        public float At(int k) => cubic
            ? h00*data[a+k]+h10*data[a+width+k]+h01*data[b+k]+h11*data[b-width+k]
            : N.Mix(data[a+k],data[b+k],u);
        public V Vector => new(At(0),At(1),At(2));
        static Q Unit(Q q) => q.LengthSquared()>1e-16f?Q.Normalize(q):Q.Identity;
        Q Key(int p) => Unit(new Q(data[p],data[p+1],data[p+2],data[p+3]));
        public Q Rotation => cubic ? Unit(new Q(At(0),At(1),At(2),At(3))) : Unit(Q.Slerp(Key(a),Key(b),u));
    }
    static readonly string[] upper=["Spine","Chest","Neck","Head","Shoulder","Arm","Hand","Clavicle","Finger"];
    static bool IsUpper(string name) {
        foreach (var s in upper) if (name.Contains(s,StringComparison.OrdinalIgnoreCase)) return true;
        return false;
    }
    static float Clock(float t,float duration,bool loop) {
        if (duration<=0) return 0;
        if (!loop) return Math.Clamp(t,0,duration);
        float at=t%duration;
        return at<0?at+duration:at;
    }
    internal void Sample(string name,float time,bool loop,V[] t,Q[] r,V[] s,float[][] weights) {
        for (int i=0;i<nodes.Count;i++) {
            var node=nodes[i];
            t[i]=node.t; r[i]=node.r; s[i]=node.s;
        }
        if (weights!=null) for (int i=0;i<parts.Count;i++) parts[i].morphWeights?.CopyTo(weights[i],0);
        int plus=name?.IndexOf('+')??-1;
        GltfAnim top=null;
        if (plus>0 && plus<name.Length-1) {
            anims.TryGetValue(name[(plus+1)..],out top);
            name=name[..plus];
        }
        if (!anims.TryGetValue(name??"",out var clip)) clip=anims.Values.FirstOrDefault();
        void Layer(GltfAnim anim,bool upperOnly) {
            if (anim==null) return;
            float at=Clock(time,anim.duration,loop);
            foreach (var c in anim.channels) {
                int i=c.node;
                if ((uint)i>=(uint)nodes.Count || c.times.Length==0) continue;
                if (top!=null && IsUpper(nodes[i].name)!=upperOnly) continue;
                var seg=new Segment(c,at);
                switch (c.path) {
                    case 0: t[i]=seg.Vector; break;
                    case 1: r[i]=seg.Rotation; break;
                    case 2: s[i]=seg.Vector; break;
                    case 3:
                        for (int p=0;p<parts.Count;p++) if (parts[p].nodeIndex==i) {
                            var w=weights==null?parts[p].morphWeights:weights[p];
                            if (w!=null) for (int j=0;j<Math.Min(w.Length,seg.width);j++) w[j]=seg.At(j);
                        }
                        break;
                }
            }
        }
        Layer(clip,false); Layer(top,true);
    }
    // Immutable shared *local* poses. Rotating a parent never shortens a child's offset.
    // Discrete tracks and independently looping layers must keep their exact clocks.
    readonly Dictionary<(GltfAnim,int,int),LocalPose> samples=new();
    internal bool InterpolateCrowd(string name,float time,bool loop,int hz,LocalPose output) {
        if (!anims.TryGetValue(name??"",out var a) || a.duration<=0) return false;
        foreach (var c in a.channels) if (c.step) return false;
        float t=Clock(time,a.duration,loop);
        int i=(int)MathF.Floor(t*hz);
        float l=i/(float)hz, h=Math.Min(a.duration,(i+1)/(float)hz);
        LocalPose At(int index,float at) {
            var key=(a,hz,index);
            lock(samples) {
                if (samples.TryGetValue(key,out var pose)) return pose;
                if (samples.Count>=256) samples.Remove(samples.Keys.First());
                pose=new(this);
                Sample(name,at,false,pose.T,pose.R,pose.S,pose.Weights);
                return samples[key]=pose;
            }
        }
        output.Mix(At(i,l),At(i+1,h),h<=l?0:Math.Clamp((t-l)/(h-l),0,1));
        return true;
    }

    // Public entry point retained for film tools with explicit scratch space and a pre-FK pose adjustment.
    public void EvaluatePose(int skinIdx, string clipName, float time, bool loop, Matrix4x4[] outJoints, Matrix4x4[] scratchLocal, Matrix4x4[] scratchWorld, V[] scratchT, Q[] scratchR, V[] scratchS, V[] blendFromT = null, Q[] blendFromR = null, V[] blendFromS = null, float blendAlpha = 1f, Action<V[], Q[], V[]> adjust = null) {
        if ((uint)skinIdx >= (uint)skins.Count) return;
        Sample(clipName,time,loop,scratchT,scratchR,scratchS,null);
        if (blendFromT!=null && blendFromR!=null && blendFromS!=null && blendAlpha<1) {
            float u=N.Smooth(0,1,blendAlpha);
            for (int i=0;i<nodes.Count;i++) {
                scratchT[i]=V.Lerp(blendFromT[i],scratchT[i],u);
                scratchR[i]=Q.Normalize(Q.Slerp(blendFromR[i],scratchR[i],u));
                scratchS[i]=V.Lerp(blendFromS[i],scratchS[i],u);
            }
        }
        adjust?.Invoke(scratchT,scratchR,scratchS);
        Resolve(skinIdx,outJoints,scratchLocal,scratchWorld,scratchT,scratchR,scratchS);
    }
    internal void Resolve(int skin,M[] joints,M[] local,M[] world,V[] t,Q[] r,V[] s) {
        for (int i=0;i<nodes.Count;i++)
            local[i]=M.CreateScale(s[i])*M.CreateFromQuaternion(r[i])*M.CreateTranslation(t[i]);
        for (int i=0;i<nodes.Count;i++) {
            var m=local[i];
            for (int p=nodes[i].parent;p>=0;p=nodes[p].parent) m*=local[p];
            world[i]=m;
        }
        var sk=skins[skin];
        for (int j=0;j<sk.joints.Length;j++) {
            int i=sk.joints[j];
            joints[j]=sk.invBind[j]*((uint)i<(uint)nodes.Count?world[i]:M.Identity);
        }
    }
}

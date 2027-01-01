using EidolonFilm;
using System.Numerics;
using V = System.Numerics.Vector3;
using Q = System.Numerics.Quaternion;

static partial class Checks {
    static void Check(bool ok,string reason) {
        if (!ok) throw new Exception(reason);
    }
    static void Close(float a,float b,float tol,string reason) =>
        Check(MathF.Abs(a-b)<=tol,$"{reason}: {a} versus {b}");
    static void Channels() {
        var a = new GltfAsset();
        a.nodes.Add(new GltfNode {name="Hip"});
        a.skins.Add(new GltfSkin {joints=[0],invBind=[Matrix4x4.Identity]});
        var part = new PbrPart { nodeIndex=0, morphWeights=[.1f,.2f] };
        a.parts.Add(part);
        var c = new GltfAnim { duration=2 };
        a.anims["curve"]=c;
        c.channels.Add(new GltfChannel { path=0, cubic=true,times=[0,2],
            values=[0,0,0, 1,0,0, 4,0,0, 2,0,0, 5,0,0, 0,0,0] });
        c.channels.Add(new GltfChannel { path=1, cubic=true,times=[0,2],
            values=[0,0,0,0, 0,0,0,1, 0,1,0,0, 0,0,0,0, 0,1,0,0, 0,0,0,0] });
        c.channels.Add(new GltfChannel { path=2, step=true,times=[0,.73f,2], values=[1,1,1, 2,2,2, 3,3,3] });
        c.channels.Add(new GltfChannel { path=3, cubic=true,times=[0,2],
            values=[0,0, 0,1, 1,0, 0,0, 1,0, 0,0] });
        var pose = new ClipPlayer(a,0);
        void At(float t,bool loop=false,int hz=0) => pose.Update("curve",t,loop,hz,1/60f);
        At(1);
        Close(pose.Local.T[0].X,3.5f,1e-5f,"tangents scaled by time");
        Close(pose.Local.R[0].Y,3/MathF.Sqrt(13),1e-5f,"component Hermite, then normalize");
        Close(pose.Local.Weights[0][0],.75f,1e-5f,"weight stride");
        Close(pose.Local.Weights[0][1],.5f,1e-5f,"second weight");
        Close(part.morphWeights[0],.1f,0,"asset mutated");
        At(2); Close(pose.Local.T[0].X,5,0,"last value");
        At(-1,true); Close(pose.Local.T[0].X,3.5f,1e-5f,"negative loop");
        At(.72999f,false,12); Close(pose.Local.S[0].X,1,0,"step before key");
        At(.73f,false,12); Close(pose.Local.S[0].X,2,0,"step on key");
        c.channels.RemoveAt(2);
        foreach (var hz in new[]{0,12,24}) {
            float last=float.NegativeInfinity;
            for(int i=0;i<121;i++) {
                At(i/60f,false,hz);
                Check(pose.Joints[0].M41>last,"repeated pose at "+i);
                last=pose.Joints[0].M41;
                Close(pose.Local.R[0].Length(),1,1e-5f,"non-unit rotation");
            }
        }
        var linear=new GltfAnim {duration=1};
        a.anims["linear"]=linear;
        linear.channels.Add(new GltfChannel {path=1,times=[0,1],values=[0,0,0,1, 0,0,0,-1]});
        linear.channels.Add(new GltfChannel {path=0,times=[0,1],values=[1,0,0, 5,0,0]});
        var other=new ClipPlayer(a,0);
        other.Update("linear",.25f,true,0,.01f);
        Close(other.Local.T[0].X,2,1e-5f,"linear");
        Close(other.Local.R[0].W,1,1e-5f,"antipodal");
        Console.WriteLine("Passed channel, quaternion, morph isolation and playback checks");
    }
    static void Main(string[] args) {
        Channels();
        Humans();
        if(args.Length>0) FilmTake(args[0]);
    }
}

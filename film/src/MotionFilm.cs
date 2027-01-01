// Bake native targets at the simulation frequency. A film can seek, resample
// and integrate them without advancing muscle, gaze or contact state.
using System.Numerics;
using System.Text.Json;
using V=System.Numerics.Vector3;
using Q=System.Numerics.Quaternion;
using static EidolonFilm.HumanRig;
using static EidolonFilm.HumanMath;
namespace EidolonFilm;

public sealed class Dynamics {
    readonly V[] centres=new V[13],previous=new V[13];
    readonly float[] angles=new float[4],speeds=new float[4];
    public readonly float[] Torque=new float[4];
    public V Com,Momentum,Angular,Ground,Capture;
    bool started;
    // Lumped rigid segments. Moments about COM use orbital angular momentum.
    // Hinge loads combine angular acceleration with the ground reaction lever.
    public void Measure(HumanRig rig,in MotionInput input,float dt) {
        var a=rig.Profile;
        V World(V p,V origin,float yaw)=>origin+Turn(p*a.Scale,yaw);
        var p=rig.P;
        centres[0]=p[Pelvis];centres[1]=V.Lerp(p[Spine],p[Neck],.51f);
        centres[2]=p[Head]+V.Transform(new V(0,.103f,.018f),rig.R[Head]);
        for(int i=0;i<2;i++) {
            int b=SideBase(i);
            centres[3+i*3]=V.Lerp(p[b],p[b+Shin],.44f);
            centres[4+i*3]=V.Lerp(p[b+Shin],p[b+Foot],.43f);
            centres[5+i*3]=V.Lerp(p[b+Foot],rig.Sole(i,.122f),.52f);
            centres[9+i*2]=V.Lerp(p[b+Arm],p[b+Forearm],.45f);
            centres[10+i*2]=V.Lerp(p[b+Forearm],p[b+Palm],.68f);
        }
        V last=Momentum;
        Com=Momentum=Angular=default;
        for(int i=0;i<13;i++) {
            centres[i]=World(centres[i],input.Position,input.Yaw);
            Com+=centres[i]*(a.Mass[i]/a.Total);
        }
        for(int i=0;i<13;i++) {
            V m=started?(centres[i]-previous[i])*(a.Mass[i]/dt):default;
            Momentum+=m;
            Angular+=V.Cross(centres[i]-Com,m);
            previous[i]=centres[i];
        }
        Capture=Com+Momentum/a.Total*MathF.Sqrt(MathF.Max(.1f,Com.Y-input.Position.Y)/9.81f);
        bool l=rig.Pose.Left.Planted,r=rig.Pose.Right.Planted;
        V force=Limit((Momentum-last)/dt+V.UnitY*(9.81f*a.Total),6*9.81f*a.Total);
        force.Y=MathF.Max(0,force.Y);
        Ground=l||r ? V.Lerp(Ground,force,1-MathF.Exp(-dt*28)) : default;
        for(int i=0;i<4;i++) {
            int j=i%2, b=SideBase(j);
            float speed=started?(rig.Bend[i]-angles[i])/dt:0;
            float lever=i<2 ? ((j==0?l:r)?(p[b+Shin].Z-p[b+Foot].Z)*Ground.Y/(l&&r?2:1):0)
                : input.Kg*9.81f*input.Grip*(p[b+Palm].Z-p[b+Forearm].Z);
            Torque[i]=Clamp(a.Inertia[i<2?4+3*j:10+2*j]*(speed-speeds[i])/dt+lever*a.Scale,-280,280);
            angles[i]=rig.Bend[i];speeds[i]=speed;
        }
        started=true;
    }
}

public static class MotionFilm {
    static float[] Point(V p)=>[p.X,p.Y,p.Z];
    static float[] Joint(V p,Q q)=>[p.X,p.Y,p.Z,q.X,q.Y,q.Z,q.W];
    public static void Run(Func<string,string,string> opt) {
        int hz=int.Parse(opt("hz","120")),id=int.Parse(opt("id","1"));
        if(hz<60||hz>480)throw new ArgumentOutOfRangeException("hz");
        var profile=new Anatomy(float.Parse(opt("height","1.78")));
        var motion=new HumanMotion(profile);
        var pose=new HumanRig(profile);
        var metrics=new Dynamics();
        var input=new MotionInput();
        var skin=new HumanSkin(1.78f);
        var parts=skin.Asset.parts.Select(part=>new {
            part.name, positions=part.restPos.Select(Point), normals=part.restNorm.Select(Point),
            indices=part.mesh.ix.Take(part.mesh.nt*3), joints=part.joints0, weights=part.weights0
        });
        using var output=new StreamWriter(opt("out","motion.jsonl"));
        output.WriteLine(JsonSerializer.Serialize(new {hz,bind=Bind.Select(Point),parts}));
        float dt=1f/hz;
        var joints=new float[Bones][];
        foreach(var line in File.ReadLines(opt("in",""))) {
            using var doc=JsonDocument.Parse(line);
            foreach(var row in doc.RootElement.EnumerateArray()) {
                if(row.GetArrayLength()<2 || row[1].ValueKind!=JsonValueKind.Number || !row[1].TryGetInt32(out int key) || key!=id) continue;
                string op=row[0].GetString();
                if(op is "inst" or "move") {
                    int i=op=="inst"?4:2;
                    input.Position=new(row[i].GetSingle(),row[i+1].GetSingle(),row[i+2].GetSingle());
                    input.Yaw=row[i+4].GetSingle()*MathF.PI/180;
                } else input.Read(new FrameCommand(row),profile);
            }
            var targets=motion.Tick(input,dt);
            pose.Solve(targets);
            metrics.Measure(pose,input,dt);
            for(int i=0;i<Bones;i++)joints[i]=Joint(pose.P[i],pose.R[i]);
            var bio=targets.Bio;
            output.WriteLine(JsonSerializer.Serialize(new {
                root=Point(input.Position),yaw=input.Yaw,joints,blink=bio.Blink,look=bio.Look,pitch=bio.LookY,
                mood=bio.Mood,asym=bio.Asym,breath=bio.Breath,cloth=bio.Cloth,bulge=bio.Bulge,tissue=bio.Tissue,
                left=targets.Left.Planted,right=targets.Right.Planted,phase=motion.Phase,grip=input.Grip,
                goal=Point(input.Target),hand=Point(input.Position+Turn(pose.GripCentre(1,input.Radius/profile.Scale)*profile.Scale,input.Yaw)),
                bend=pose.Bend,com=Point(metrics.Com),momentum=Point(metrics.Momentum),angular=Point(metrics.Angular),
                force=Point(metrics.Ground),capture=Point(metrics.Capture),torque=metrics.Torque
            }));
            input.Impulse=default;
        }
    }
}

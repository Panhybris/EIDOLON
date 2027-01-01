using System.Numerics;
using V = System.Numerics.Vector3;
using Q = System.Numerics.Quaternion;
using M = System.Numerics.Matrix4x4;
using static System.MathF;
using static EidolonFilm.HumanMath;
namespace EidolonFilm;

// Rig rest space and IK targets share the same dimensions. P and R are actor-space frames.
// Interpolate targets, then resolve the chains, including at a fractional shutter time.
public sealed class HumanRig {
    public const int Pelvis=0,Spine=1,Chest=2,Neck=3,Head=4,Tail=5,Bones=54;
    public const int Thigh=0,Shin=1,Foot=2,Arm=3,Forearm=4,Palm=5,Eye=6,Pupil=7,Brow=8,Digits=9;
    public static int SideBase(int i)=>6+24*i;
    public static readonly V[] Bind=RestPose();
    public readonly V[] P=new V[Bones];
    public readonly Q[] R=new Q[Bones];
    public readonly M[] Joints=new M[Bones];
    public readonly float[] Bend=new float[4];
    public readonly Anatomy Profile;
    public HumanTargets Pose;
    public HumanRig(Anatomy profile) { Profile=profile; }

    static V[] RestPose() {
        var p=new V[Bones];
        p[Pelvis]=new(0,.94f,0); p[Spine]=new(0,1.08f,0); p[Chest]=new(0,1.27f,0);
        p[Neck]=new(0,1.45f,0); p[Head]=new(0,1.54f,0); p[Tail]=new(0,1.705f,-.102f);
        for(int i=0;i<2;i++) {
            int b=SideBase(i),s=Side(i);
            p[b]=new(.097f*s,.94f,0); p[b+Shin]=new(.097f*s,.504f,0); p[b+Foot]=new(.097f*s,.082f,0);
            p[b+Arm]=new(.209f*s,1.423f,0);p[b+Forearm]=new(.209f*s,1.092f,0);p[b+Palm]=new(.209f*s,.824f,0);
            p[b+Eye]=new(.034f*s,1.654f,.102f);p[b+Pupil]=p[b+Eye]+new V(0,0,.009f);
            p[b+Brow]=p[b+Eye]+new V(0,.019f,.001f);
            for (int j=0;j<5;j++) {
                int k=b+Digits+3*j;
                p[k]=p[b+Palm]+Knuckle(j,s);
                for (int l=1;l<3;l++) p[k+l]=p[k+l-1]+V.UnitZ*Phalanx(j,l-1);
            }
        }
        return p;
    }
    static V Knuckle(int digit,int side)=>digit==4?new(-side*.012f,.026f,.024f):new(0,.029f-digit*.019f,.076f);
    public static float Phalanx(int digit,int link)=>(link==0?.039f:link==1?.024f:.018f)*
        (digit switch {1=>1.07f,2=>.98f,3=>.82f,4=>.86f,_=>1});
    static Q DownTo(V d) {
        d=V.Normalize(d);
        return d.Y>.9999f?new Q(1,0,0,0):Q.Normalize(new Q(-d.Z,0,d.X,1-d.Y));
    }
    // Project the hint onto the bend plane, then intersect the two link spheres.
    void Chain(int index,V start,V target,V hint,float a,float b,float limit,int hinge) {
        V d=target-start;
        float len=d.Length();
        d=len>1e-6f?d/len:-V.UnitY;
        float reach=Clamp(len,Sqrt(a*a+b*b+2*a*b*Cos(limit)),a+b-.00008f);
        float along=(a*a-b*b+reach*reach)/(2*reach);
        var pole=hint-d*V.Dot(d,hint);
        if(pole.LengthSquared()<1e-8f) pole=V.Cross(d,Abs(d.Y)>.9f?V.UnitX:V.UnitY);
        var first=d*along+V.Normalize(pole)*Sqrt(Max(0,a*a-along*along));
        var second=d*reach-first;
        P[index]=start; P[index+1]=start+first; P[index+2]=start+d*reach;
        R[index]=DownTo(first); R[index+1]=DownTo(second);
        Bend[hinge]=Acos(Clamp(V.Dot(first,second)/(a*b),-1,1));
    }
    public V GripCentre(int side,float radius) {
        int palm=SideBase(side)+Palm;
        return P[palm]+V.Transform(new V(-Side(side)*(radius+.023f),0,.076f),R[palm]);
    }
    public V Sole(int i,float z) {
        int foot=SideBase(i)+Foot;
        return P[foot]+V.Transform(new V(0,-.082f,z),R[foot]);
    }
    public void Solve(in HumanTargets pose,bool detail=true) {
        Pose=pose;
        var bio=pose.Bio;
        var lengths=Profile.Length;
        var hip=pose.Hip;
        R[Pelvis]=Q.CreateFromYawPitchRoll(-.36f*pose.Twist,.18f*pose.Pitch,.33f*pose.Roll);
        // Share unreachable ankle corrections through the pelvis before solving either leg.
        for(int i=0;i<2;i++) {
            var leg=i==0?pose.Left:pose.Right;
            var side=V.Transform(new V(Side(i)*.097f,0,0),R[Pelvis]);
            V d=leg.Ankle-hip-side;
            float reach=lengths[3+3*i]+lengths[4+3*i]-.001f;
            float cap=leg.Ankle.Y+Sqrt(Max(.01f,reach*reach-d.X*d.X-d.Z*d.Z))-side.Y;
            // A free heel can fold back. Never drag the trunk down after toe-off.
            if(!leg.Planted && pose.Jump==0)
                cap=N.Mix(cap,Max(cap,.846f),N.Smooth(.10f,.20f,leg.Ankle.Y));
            // A soft reach limit avoids an acceleration spike on entry to full extension.
            float overlap=Max(0,.045f-Abs(cap-hip.Y));
            hip.Y=Min(hip.Y,cap)-overlap*overlap/.18f;
        }
        P[Pelvis]=hip;
        R[Spine]=Q.CreateFromYawPitchRoll(.28f*pose.Twist,.84f*pose.Pitch,.73f*pose.Roll);
        R[Chest]=Q.CreateFromYawPitchRoll(pose.Twist,pose.Pitch-.032f*bio.Breath,pose.Roll);
        R[Neck]=Q.CreateFromYawPitchRoll(.55f*pose.Head+.45f*pose.Twist,.63f*pose.Pitch+.3f*pose.HeadPitch,.65f*pose.Roll);
        R[Head]=Q.CreateFromYawPitchRoll(pose.Head+.25f*pose.Twist,.47f*pose.Pitch+pose.HeadPitch,.33f*pose.Roll+.009f*bio.Mood);
        P[Spine]=hip+V.Transform(new V(0,.14f,0),R[Spine]);
        P[Chest]=P[Spine]+V.Transform(new V(0,.19f,0),R[Spine]);
        P[Neck]=P[Chest]+V.Transform(new V(0,.18f,0),R[Chest]);
        P[Head]=P[Neck]+V.Transform(new V(0,.09f,0),R[Neck]);
        P[Tail]=P[Head]+V.Transform(Bind[Tail]-Bind[Head],R[Head]);
        R[Tail]=Q.CreateFromYawPitchRoll(0,.42f+Clamp(bio.Hair*4,-.23f,.57f),-pose.Roll*.5f)*R[Head];
        for (int i=0;i<2;i++) {
            int side=Side(i),b=SideBase(i),k=3+3*i;
            var limb=i==0?pose.Left:pose.Right;
            var baseHip=hip+V.Transform(new V(side*.097f,0,0),R[Pelvis]);
            Chain(b,baseHip,limb.Ankle,Turn(new V(.065f*side,0,1),limb.Yaw*.72f),lengths[k],lengths[k+1],2.55f,i);
            R[b+Foot]=Q.CreateFromYawPitchRoll(limb.Yaw,limb.Pitch,limb.Roll);
            var shoulder=P[Chest]+V.Transform(new V(.202f*side,.127f+pose.Shoulder+.003f*bio.Breath,.04f*limb.Reach),R[Chest]);
            float a=lengths[9+2*i],f=lengths[10+2*i]*.75f;
            float swing=limb.Swing*(1-.65f*pose.Brace)-.137f*pose.Sit-.79f*pose.Brace;
            float flex=.24f+.92f*pose.Run+.35f*Abs(limb.Swing)+.85f*pose.Sit-.28f*pose.Brace;
            float elevation=.095f+.81f*pose.Brace+.038f*bio.Bearing;
            float upper=-swing-.14f-.39f*pose.Run;
            var armQ=Q.CreateFromYawPitchRoll(0,-upper,elevation*side);
            V wrist=shoulder+V.Transform(new V(0,-a,0),armQ)+V.Transform(new V(0,-f,0),Q.CreateFromYawPitchRoll(0,-upper-flex,elevation*side));
            var thighRest=V.Lerp(P[b],P[b+Shin],.77f)+new V(side*.029f,.119f,-.044f);
            wrist=V.Lerp(wrist,thighRest,N.Smooth(.22f,.97f,pose.Sit));
            float reach=limb.Reach;
            var handle=limb.Hand+new V(side*(limb.Radius+.023f),0,-.076f);
            wrist=V.Lerp(wrist,handle,reach);
            var pole=new V(side*(.19f+.34f*reach),-.62f-reach,-1);
            Chain(b+Arm,shoulder,wrist,pole,a,f,2.61f,i+2);
            var axis=V.Normalize(P[b+Palm]-P[b+Forearm]);
            var relaxed=Q.CreateFromYawPitchRoll(0,Atan2(-axis.Y,axis.Z),side*.085f);
            var resting=Q.CreateFromYawPitchRoll(-side*.2f,.21f,-side*.91f);
            R[b+Palm]=Q.Slerp(Q.Slerp(relaxed,resting,N.Smooth(.32f,.92f,pose.Sit)),Q.Identity,reach);
            for(int j=Eye;j<=Brow;j++) {
                V offset=Bind[b+j]-Bind[Head];
                if(j==Pupil) offset+=new V(.013f*(bio.Look-pose.Head*.52f),.011f*bio.LookY,0);
                if(j==Brow) offset+=new V(0,.004f*bio.Mood+side*(bio.Asym*.28f+.002f*bio.Mood)-.003f*bio.Effort,0);
                P[b+j]=P[Head]+V.Transform(offset,R[Head]);
                R[b+j]=R[Head];
            }
            for(int j=0;j<5;j++) {
                int digit=b+Digits+3*j;
                var origin=P[b+Palm]+V.Transform(Knuckle(j,side),R[b+Palm]);
                float curl=(.15f+.053f*j+.21f*bio.Effort)*(1-reach);
                float close=limb.Grip;
                float bend=Min(1.13f,Phalanx(j,0)/Max(.032f,limb.Radius+.009f));
                float ang=0;
                for(int l=0;l<3;l++) {
                    int bone=digit+l;
                    ang+=curl*(l==2?.67f:1)+close*bend*(l==0?.47f:l==1?.92f:.6164f);
                    if (j==4) ang=N.Mix(.65f,1.3f+.55f*(2-l),close);
                    R[bone]=detail ? R[b+Palm]*Q.CreateFromYawPitchRoll(-side*ang,j==4?-.24f:.04f*(j-1),0) : R[b+Palm];
                    P[bone]=origin;
                    origin+=V.Transform(new V(0,0,Phalanx(j,l)),R[bone]);
                }
            }
        }
        for(int j=0;j<Bones;j++)
            Joints[j]=M.CreateTranslation(-Bind[j])*M.CreateFromQuaternion(R[j])*M.CreateTranslation(P[j]);
    }
}

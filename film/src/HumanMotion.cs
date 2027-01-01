// Coordinates are metres, Y up, +Z forward. Foot anchors live in the support's frame.
// Solve in units of a 1.78 m actor so the same authored gestures fit different heights.
using System.Numerics;
using System.Text.Json;
using V = System.Numerics.Vector3;
using Q = System.Numerics.Quaternion;
using static System.MathF;
using static EidolonFilm.HumanMath;
namespace EidolonFilm;

static class HumanMath {
    public static V Turn(V v,float yaw) => V.Transform(v,Q.CreateFromAxisAngle(V.UnitY,yaw));
    public static float Angle(float a) => Atan2(Sin(a),Cos(a));
    public static float BlendAngle(float a,float b,float t) => a+Angle(b-a)*t;
    public static float Ease(float x) { x=N.Sat(x); return x*x*x*(10+x*(6*x-15)); }
    public static V Flat(V p) => new(p.X,0,p.Z);
    public static V Limit(V v,float len) => v.LengthSquared()>len*len ? V.Normalize(v)*len : v;
    public static float Approach(float a,float b,float rate,float dt) => N.Mix(a,b,1-Exp(-rate*dt));
    public static int Side(int i) => i*2-1;
    public static float Clamp(float x,float lo,float hi)=>Math.Clamp(x,lo,hi);
}

public struct BodySignals {
    public float Breath,Blink,SwayX,SwayZ,Look,LookY,Asym,Effort,Fatigue,Hair,Cloth,Tissue,Bulge,Cadence,Mood,Bearing;
    public static BodySignals Mix(BodySignals a,BodySignals b,float t) {
        float L(float x,float y)=>N.Mix(x,y,t);
        return new() {
            Breath=L(a.Breath,b.Breath), Blink=L(a.Blink,b.Blink), SwayX=L(a.SwayX,b.SwayX), SwayZ=L(a.SwayZ,b.SwayZ),
            Look=L(a.Look,b.Look), LookY=L(a.LookY,b.LookY), Asym=L(a.Asym,b.Asym), Effort=L(a.Effort,b.Effort),
            Fatigue=L(a.Fatigue,b.Fatigue), Hair=L(a.Hair,b.Hair), Cloth=L(a.Cloth,b.Cloth), Tissue=L(a.Tissue,b.Tissue),
            Bulge=L(a.Bulge,b.Bulge), Cadence=L(a.Cadence,b.Cadence), Mood=L(a.Mood,b.Mood), Bearing=L(a.Bearing,b.Bearing)
        };
    }
}

public sealed class Anatomy {
    public readonly float Scale;
    public readonly float[] Length = [.115f,.20f,.15f,.245f,.246f,.152f,.245f,.246f,.152f,.186f,.2f,.186f,.2f];
    public readonly float[] Mass = [8,23,5,10,3,1,10,3,1,2,1.5f,2,1.5f];
    public readonly float[] Inertia = new float[13];
    public float Total {get;private set;}
    public Anatomy(float height) {
        Scale=Clamp(height,.5f,3f)/1.78f;
        for (int i=0;i<13;i++) { Length[i]*=1.78f; Inertia[i]=.09f*Mass[i]*Length[i]*Length[i]*Scale*Scale; }
        Total=Mass.Sum();
    }
    public void Read(JsonElement row) {
        for (int i=0;i<13;i++) {
            Length[i]=row[2+i].GetSingle()/Scale; Mass[i]=row[15+i].GetSingle(); Inertia[i]=row[28+i].GetSingle();
        }
        Total=Mass.Sum();
    }
}

public struct MotionInput {
    public V Position,Surface,Target,Impulse;
    public float Yaw,SurfaceYaw,SlopeX,SlopeZ,Reach,Grip,Kg,Radius,Time;
    public string Clip,Action;
    public BodySignals Bio;
    public bool Driven;
    public void Read(JsonElement row,Anatomy profile) {
        float F(int i)=>row[i].GetSingle();
        V Point(int i)=>new(F(i),F(i+1),F(i+2));
        switch(row[0].GetString()) {
            case "anim": Clip=row[2].GetString(); Time=F(3); break;
            case "profile": profile.Read(row); break;
            case "biology":
                Driven=true;
                Bio=new() { Breath=F(2),Blink=F(3),SwayX=F(4),SwayZ=F(5),Look=F(6),LookY=F(7),Asym=F(8),
                    Effort=F(9),Fatigue=F(10),Hair=F(11),Cloth=F(12),Tissue=F(13),Bulge=F(14),Cadence=F(15),Mood=F(16),Bearing=F(17) };
                break;
            case "support": Surface=Point(2); SurfaceYaw=F(5)*PI/180; SlopeX=F(6); SlopeZ=F(7); break;
            case "contact": Action=row[2].GetString(); Target=Point(3); Reach=N.Sat(F(6)); Grip=N.Sat(F(7)); Kg=Clamp(F(8),0,100); Radius=Clamp(F(9),.012f,.28f); break;
            case "impulse": Impulse+=Point(2); break;
        }
    }
}

public struct LimbTarget {
    public V Ankle,Hand;
    public float Pitch,Yaw,Roll,Swing,Grip,Reach,Radius,Phase;
    public bool Planted;
    internal static LimbTarget Mix(LimbTarget a,LimbTarget b,float t) => new() {
        Ankle=V.Lerp(a.Ankle,b.Ankle,t),Hand=V.Lerp(a.Hand,b.Hand,t),Pitch=N.Mix(a.Pitch,b.Pitch,t),
        Yaw=BlendAngle(a.Yaw,b.Yaw,t), Roll=N.Mix(a.Roll,b.Roll,t),Swing=N.Mix(a.Swing,b.Swing,t),
        Grip=N.Mix(a.Grip,b.Grip,t),Reach=N.Mix(a.Reach,b.Reach,t),Radius=N.Mix(a.Radius,b.Radius,t),
        Phase=N.Fr(a.Phase+Angle((b.Phase-a.Phase)*Tau)/Tau*t),Planted=a.Planted&&b.Planted
    };
}

public struct HumanTargets {
    public V Hip;
    public LimbTarget Left,Right;
    public float Pitch,Roll,Twist,Head,HeadPitch,Run,Sit,Brace,Shoulder,Jump;
    public BodySignals Bio;
    public static HumanTargets Mix(HumanTargets a,HumanTargets b,float t) {
        float L(float x,float y)=>N.Mix(x,y,t);
        return new() {
            Hip=V.Lerp(a.Hip,b.Hip,t),Left=LimbTarget.Mix(a.Left,b.Left,t),Right=LimbTarget.Mix(a.Right,b.Right,t),
            Pitch=L(a.Pitch,b.Pitch),Roll=L(a.Roll,b.Roll),Twist=L(a.Twist,b.Twist),Head=L(a.Head,b.Head),
            HeadPitch=L(a.HeadPitch,b.HeadPitch),Run=L(a.Run,b.Run),Sit=L(a.Sit,b.Sit),Brace=L(a.Brace,b.Brace),
            Shoulder=L(a.Shoulder,b.Shoulder),Jump=L(a.Jump,b.Jump),Bio=BodySignals.Mix(a.Bio,b.Bio,t)
        };
    }
}

// Small original stride library. Distances are per full cycle. Search the same support
// phase in each candidate, scoring the forecast track and continuity of the free foot.
static class Steps {
    public readonly record struct Style(float Speed,float Side,float Stride,float Stance,float Lift,float Arm,float Lean);
    static readonly Style[] library=[
        new(.58f,0,.81f,.66f,.058f,.23f,.016f), new(1.33f,0,1.36f,.62f,.095f,.41f,.045f),
        new(1.86f,0,1.54f,.58f,.113f,.52f,.075f), new(2.4f,0,1.87f,.455f,.19f,.63f,.126f),
        new(3.65f,0,2.38f,.37f,.29f,.78f,.195f), new(5.9f,0,3.04f,.285f,.39f,.94f,.275f),
        new(.1f,1.22f,1.06f,.61f,.088f,.32f,.048f), new(-1.1f,0,1.02f,.63f,.08f,.32f,-.076f)
    ];
    // Quantized ordinates, sampled with a periodic cubic. Each row is a complete stride.
    static readonly sbyte[] arm=[114,106,82,45,5,-45,-87,-110,-119,-109,-85,-52,-12,32,73,103];
    static readonly sbyte[] lift=[0,24,57,88,111,125,124,111,95,84,71,56,39,22,10,3];
    public static float Arm(float phase)=>Curve(arm,phase);
    public static float Lift(float phase)=>Max(0,Curve(lift,phase));
    static float Curve(sbyte[] keys,float phase) {
        float at=N.Fr(phase)*16; int i=(int)at; float t=at-i;
        float a=keys[(i+15)&15],b=keys[i&15],c=keys[(i+1)&15],d=keys[(i+2)&15];
        return (b+.5f*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a))))/127;
    }
    public static Style Match(V velocity,float cycle,float footGap,Style previous) {
        float best=float.MaxValue;
        Style chosen=default;
        foreach (var s in library) {
            float x=Abs(velocity.X)-s.Side,z=velocity.Z-s.Speed;
            float diff=footGap-s.Stride*.5f*Arm(cycle);
            float cost=.25f*(x*x+z*z)+.045f*diff*diff+.12f*Abs(s.Stance-previous.Stance);
            if (cost<best) {best=cost; chosen=s;}
        }
        return chosen;
    }
}

struct Spring {
    public float Value,Velocity;
    public float Follow(float target,float frequency,float dt) {
        float d=Value-target,c=Velocity+frequency*d,e=Exp(-frequency*dt);
        Value=target+(d+c*dt)*e; Velocity=(Velocity-frequency*c*dt)*e;
        return Value;
    }
}

public sealed class HumanMotion {
    struct Foot {
        public V anchor,from;
        public float heading,fromHeading,startPitch,lastPhase,clearance,start;
        public bool swinging;
    }
    readonly Foot[] feet=new Foot[2];
    readonly Anatomy body;
    bool started;
    float phase=.62f,heading,clock,rate,stance=.62f,lift=.09f,arm=.4f,airTime=-1,impact,turnRate;
    V root,velocity,push,pushV,previousTarget,reachV;
    string lastClip;
    Spring sit,crouch,lean,tilt,twist,head,pitch,run,drive,shoulder,climb,startle;
    Steps.Style match;
    public HumanMotion(Anatomy profile) { body=profile; }
    public float Phase=>phase;
    public V Velocity=>velocity*body.Scale;
    public V Recovery=>push*body.Scale;
    public float Impact=>impact;
    public float Distance {get;private set;}

    public HumanTargets Tick(in MotionInput input,float dt) {
        float scale=body.Scale;
        V at=Turn((input.Position-input.Surface)/scale,-input.SurfaceYaw);
        float yaw=input.Yaw-input.SurfaceYaw;
        string clip=input.Clip??"idle";
        bool reset=!started || V.Distance(at,root)>Max(1,dt*12);
        if (reset) {
            root=at; heading=yaw; velocity=default; phase=.62f;
            for (int i=0;i<2;i++) feet[i]=new Foot {
                anchor=root+Turn(new(Side(i)*.097f,0,0),yaw), heading=yaw,
                lastPhase=N.Fr(phase+.5f*i)
            };
            started=true;
        }
        clock+=dt;
        V delta=Flat(at-root);
        float dyaw=Angle(yaw-heading);
        root=at; heading=yaw;
        Distance+=delta.Length()*scale;
        V v=delta/dt, acc=Limit((v-velocity)/dt,11);
        velocity=v;
        turnRate=Approach(turnRate,Clamp(dyaw/dt,-5,5),16,dt);
        var localV=Turn(v,-yaw);
        float speed=v.Length();
        var bio=input.Bio;
        if (!input.Driven) {
            float t=clock+input.Time*.14f;
            bio.Breath=.2f+.17f*Sin(t*1.52f+.18f*Sin(t*.71f));
            bio.Blink=N.Smooth(.094f,0,Abs(t%3.87f-2.8f));
            bio.SwayX=.004f*Sin(.77f*t)+.002f*Sin(1.47f*t);
            bio.Effort=N.Sat(speed*.18f);
        }
        float low=crouch.Follow(clip=="crouch"?1:0,10,dt);
        float seated=sit.Follow(clip=="sit"?1:0,6.8f,dt);
        float climbing=climb.Follow(clip=="climb"?1:0,10,dt);
        if (clip!=lastClip) {
            if (clip=="jump") airTime=0;
            if (clip=="land" && airTime<0) impact=.75f;
            if (clip=="stumble") pushV+=Turn(new(.34f,0,1.48f),yaw);
        }
        lastClip=clip;
        pushV+=Turn(input.Impulse/body.Total,-input.SurfaceYaw);
        // A perturbed inverted pendulum. Bounded ankle control, then put the free foot under XCoM.
        V capture=push+pushV*Sqrt(.92f/9.81f);
        V recovery=Limit(capture,.32f);
        pushV+=(-Limit(39*push+8*pushV,8)+Flat(push)*2)*dt;
        push=Limit(push+pushV*dt,.28f);
        float brace=startle.Follow(N.Sat(3.5f*push.Length()+.14f*pushV.Length()),32,dt);
        float airborne=0,anticipate=0;
        impact*=Exp(-dt*9);
        if (airTime>=0) {
            airTime+=dt;
            float t=airTime-.23f;
            if (t<0) anticipate=Sin(PI*airTime/.23f)*.13f;
            else if (t<.56f) airborne=4.905f*t*(.56f-t);
            else {impact=1;airTime=-1;}
        }
        var predicted=Turn(v+acc*.09f,-yaw);
        match=Steps.Match(predicted,phase,Turn(feet[1].anchor-feet[0].anchor,-yaw).Z,match);
        float running=run.Follow(N.Smooth(1.83f,2.75f,speed),13,dt);
        float motion=drive.Follow(N.Sat(speed*2.7f+Abs(turnRate)*.5f+brace+climbing),19,dt);
        lift=Approach(lift,match.Lift,12,dt);
        arm=Approach(arm,match.Arm,10,dt);
        stance=Approach(stance,match.Stance,11,dt);
        float cadence=bio.Cadence>1 ? bio.Cadence : Sqrt(speed*60/.0065f);
        float stride=Clamp(speed*120/Max(1,cadence),match.Stride*.83f,match.Stride*1.14f);
        stride*=1-.18f*low-.12f*bio.Fatigue;
        stride=Min(stride,.79f/stance);
        // Count travelled distance, with an angular path for pivots. A stop completes the last swing.
        float travel=delta.Length()/Max(.4f,stride)+Abs(dyaw)/2.45f;
        if (climbing>.01f) travel=Max(travel,climbing*.71f*dt);
        bool moving=travel>.035f*dt;
        bool settling=false;
        for(int i=0;i<2;i++) {
            ref var f=ref feet[i];
            V rest=root+Turn(new(Side(i)*.097f,0,0),yaw);
            settling|=f.swinging || Flat(rest-f.anchor).Length()>.055f || Abs(Angle(f.heading-yaw))>.11f;
        }
        if (!moving && (settling||brace>.1f)) travel=Max(travel,dt*1.12f);
        phase=N.Fr(phase+travel);
        rate=Approach(rate,travel/dt,14,dt);
        var result=new HumanTargets { Bio=bio,Run=running,Sit=seated,Brace=brace,Jump=airborne };
        float load=input.Kg*input.Reach;
        float weight=Clamp(load/Max(12,body.Total*.2f),0,1);
        V target=Turn((input.Target-input.Position)/scale,-input.Yaw);
        reachV=V.Lerp(reachV,reset?default:Limit((input.Target-previousTarget)/dt,2.5f),1-Exp(-dt*14));
        previousTarget=input.Target;
        target+=Turn(reachV,-input.Yaw)*(.12f*(1-input.Reach)/scale);
        bool two=input.Action is "two" or "push" or "pull";
        float work=input.Action switch { "push"=>.25f, "pull"=>-.18f, "wall"=>.23f, _=>.085f };
        float prep=Clamp(sit.Velocity*.15f,-.32f,.34f);
        var stumble=Turn(push,-yaw);
        float action=Clamp((target.Z-.42f)*.9f+work,-.2f,.46f)*input.Reach;
        float forward=match.Lean*motion+.022f*Turn(acc,-yaw).Z+.22f*low+Abs(prep)+.12f*seated+
            action-.17f*weight+.17f*bio.Fatigue-.04f*bio.Bearing+2.55f*stumble.Z+.28f*brace+.13f*impact;
        result.Pitch=lean.Follow(Clamp(forward,-.28f,.89f),18,dt);
        result.Roll=tilt.Follow(Clamp(-turnRate*.044f*speed-stumble.X*.9f-.09f*localV.X+.09f*weight,-.36f,.36f),14,dt);
        float step=Steps.Arm(phase);
        result.Twist=twist.Follow(Clamp(.22f*motion*step+.078f*turnRate+.17f*bio.Look-.15f*input.Reach,-.52f,.52f),21,dt);
        result.Head=head.Follow(Clamp(.65f*bio.Look+.18f*turnRate,-.85f,.85f),13,dt);
        result.HeadPitch=pitch.Follow(Clamp(-bio.LookY-.42f*result.Pitch+.08f*bio.Fatigue,-.45f,.48f),12,dt);
        result.Shoulder=shoulder.Follow(.024f*bio.Effort+.031f*brace-.018f*bio.Fatigue+.012f*bio.Bearing,14,dt);
        float sway=motion*.032f*Steps.Arm(phase-.22f);
        float bounce=motion*Steps.Lift(N.Fr(phase*2+.56f))*(.034f+.048f*running);
        float drop=.196f*low+.414f*seated+anticipate+.101f*impact+.17f*brace+.04f*weight;
        result.Hip=new V(bio.SwayX-sway+.47f*stumble.X,.937f-.035f*motion+bounce+airborne-drop,
            bio.SwayZ-.35f*seated-.108f*low+.45f*stumble.Z-.04f*weight);
        for (int i=0;i<2;i++) {
            int side=Side(i);
            ref var f=ref feet[i];
            float p=N.Fr(phase+.5f*i);
            var leg=new LimbTarget {Phase=p};
            bool wrapped=p<f.lastPhase-.5f;
            V rest=root+Turn(new(side*.097f,0,0),yaw);
            if (wrapped && f.swinging) {
                f.anchor=f.from; f.heading=f.fromHeading;
                f.swinging=false;
            }
            if (!f.swinging && p>=stance && (moving || Flat(rest-f.anchor).Length()>.055f ||
                Abs(Angle(f.heading-yaw))>.11f || brace>.14f)) {
                f.swinging=true; f.start=p;
                f.clearance=Max(.054f,lift);
                f.startPitch=.33f*(1-running*.36f)*motion;
            }
            V sole=f.anchor;
            float face=f.heading;
            float rollPitch=0, height=0;
            if (f.swinging) {
                float u=N.Sat((p-f.start)/Max(.001f,1-f.start));
                // Forecast in remaining stride distance. A fixed world-space cap on
                // approach strands the foot behind the hip at running speeds.
                float future=(1-p+.48f*stance)/Max(.65f,rate);
                float landing=yaw+Clamp(turnRate*future,-.76f,.76f);
                float travelTime=Min(future,stride*(1-p+.48f*stance)/Max(.01f,speed));
                V advance=v*travelTime+.5f*Limit(acc,3)*travelTime*travelTime;
                V goal=root+advance+Turn(new(side*.097f,0,0),landing)+recovery*.35f;
                if(!moving && brace<.08f) {goal=rest; landing=yaw;}
                // Dampen revisions to the predicted landing, then keep the last 20% committed.
                if (u<=.001f) {f.from=goal; f.fromHeading=landing;}
                else if (u<.9f) {
                    float feedback=1-Exp(-dt*22*(1-N.Smooth(.65f,.9f,u)));
                    f.from=V.Lerp(f.from,goal,feedback);
                    f.fromHeading=BlendAngle(f.fromHeading,landing,feedback);
                }
                // Reconcile the remaining root distance with the actual step. If a
                // stop came early, the planned contact must still be reachable.
                V centre=root+Turn(new(side*.097f,0,0),landing);
                f.from=centre+Limit(f.from-centre,.36f+stride*(1-p));
                float blend=Ease(u);
                sole=V.Lerp(f.anchor,f.from,blend);
                face=BlendAngle(f.heading,f.fromHeading,blend);
                height=f.clearance*Steps.Lift(u);
                rollPitch=N.Mix(f.startPitch,-.14f*motion,blend)+(.18f+.53f*running)*Steps.Lift(u);
            } else {
                float q=p/Max(.01f,stance);
                rollPitch=(-.14f*(1-N.Smooth(0,.19f,q))+.33f*N.Smooth(.67f,1,q)*(1-running*.36f))*motion;
            }
            f.lastPhase=p;
            // Rotate about the heel at strike and the toe on departure. Neither pivot skates.
            float pivot=rollPitch>0?.179f:-.073f;
            var ankle=V.Transform(new V(0,.082f,-pivot),Q.CreateFromAxisAngle(V.UnitX,rollPitch))+new V(0,0,pivot);
            var slope=Turn(new(input.SlopeX,0,input.SlopeZ),-face);
            float floor=sole.X*input.SlopeX+sole.Z*input.SlopeZ;
            var local=Turn(sole-root,-yaw)+Turn(ankle,face-yaw);
            local.Y=ankle.Y+height+floor+airborne+climbing*(.12f+.21f*Steps.Lift(p));
            leg.Ankle=local;
            leg.Pitch=rollPitch-Atan(slope.Z); leg.Roll=Atan(slope.X);
            leg.Yaw=Angle(face-yaw);
            leg.Planted=!f.swinging && airborne==0 && climbing<.01f;
            leg.Swing=Steps.Arm(p-.04f)*motion*arm;
            bool apply=two||i==1;
            if (apply && input.Reach>0) {
                leg.Reach=input.Reach; leg.Grip=input.Grip;
                leg.Radius=input.Radius/scale;
                leg.Hand=target;
                if (input.Action is "wall" or "push" or "pull" or "door")
                    leg.Hand+=new V(two?side*.18f:0,0,-.055f);
            }
            if (climbing>.001f) {
                leg.Hand=new V(side*.22f,1.57f+.31f*Steps.Arm(p),.39f);
                leg.Reach=climbing;leg.Grip=climbing*.7f;leg.Radius=.025f;
            }
            if (i==0) result.Left=leg; else result.Right=leg;
        }
        return result;
    }
}

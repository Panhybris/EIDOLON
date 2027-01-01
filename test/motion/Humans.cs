using EidolonFilm;
using System.Diagnostics;
using V = System.Numerics.Vector3;
using Q = System.Numerics.Quaternion;
using static System.MathF;
using static EidolonFilm.HumanRig;

static partial class Checks {
    static V Turn(V v,float angle) => V.Transform(v,Q.CreateFromAxisAngle(V.UnitY,angle));
    static void Humans() {
        var skin=new HumanSkin(1.78f);
        var buffers=skin.Asset.parts.Select(p=>new Vtx[p.mesh.nv]).ToArray();
        const float dt=1/120f;
        var body=new Anatomy(1.78f);
        var rig=new HumanRig(body);
        var dynamics=new Dynamics();
        var last=new V[Bones];
        var anchor=new V[2];
        var was=new bool[2];
        var samples=new HumanTargets[1201];
        float slip=0,minY=1,pop=0,gap=0,acc=0;
        int contacts=0,grips=0;
        void Skin() {
            for(int i=0;i<buffers.Length;i++) skin.Skin(rig,i,buffers[i]);
        }
        foreach(bool platform in new[]{false,true}) {
            var motion=new HumanMotion(body);
            var input=new MotionInput {Driven=true};
            float dist=0;
            Array.Clear(was);
            for(int k=0;k<samples.Length;k++) {
                float t=k*dt;
                var speed=1.28f*Clamp(Min(t,3-t)*2,0,1)+3.36f*Clamp(Min(t-6,9.5f-t)*1.5f,0,1);
                var yaw=PI*Clamp((t-3.3f)/1.2f,0,1);
                dist+=speed*dt*(t<=3?1:-1);
                input.Clip=t<3?"walk":t<4.6f?"turn":t<6?"idle":t>7.5f && t<7.75f?"stumble":"run";
                if(platform) {
                    input.Surface=new(.5f*t,.2f*Sin(t),-.22f*t);
                    input.SurfaceYaw=.68f*t;
                }
                input.Position=input.Surface+Turn(new V(0,0,dist),input.SurfaceYaw);
                input.Yaw=yaw+input.SurfaceYaw;
                input.Action="glass"; input.Radius=.038f; input.Kg=.38f;
                input.Target=input.Position+Turn(new V(.33f,1.08f,.41f),input.Yaw);
                input.Reach=input.Grip=Clamp(4*Min(t-4.7f,5.9f-t),0,1);
                var v=motion.Velocity;
                samples[k]=motion.Tick(input,dt);
                if(k>0)acc=Max(acc,(v-motion.Velocity).Length()/dt);
                rig.Solve(samples[k]); dynamics.Measure(rig,input,dt);
                skin.Skin(rig,HumanSkin.Trim,buffers[HumanSkin.Trim]);
                var trim=skin.Asset.parts[HumanSkin.Trim];
                for(int i=0;i<2;i++) {
                    int b=SideBase(i);
                    var foot=i==0?rig.Pose.Left:rig.Pose.Right;
                    for(int j=0;j<2;j++) {
                        Close(V.Distance(rig.P[b+j],rig.P[b+j+1]),body.Length[3+3*i+j],.00002f,"leg length");
                        Close(V.Distance(rig.P[b+Arm+j],rig.P[b+Arm+j+1]),body.Length[9+2*i+j]*(j==1?.75f:1),.00002f,"arm length");
                    }
                    Check(rig.Bend[i]<=2.551f && rig.Bend[2+i]<=2.611f,"hinge limit");
                    float pivot=foot.Pitch>0?.179f:-.073f;
                    V sole=default;
                    for(int j=0;j<trim.mesh.nv;j++) {
                        if(trim.joints0[4*j]!=b+Foot)continue;
                        var pos=buffers[HumanSkin.Trim][j].p;
                        minY=Min(minY,pos.Y);
                        if(Abs(trim.restPos[j].Z-pivot)<1e-5f && trim.restPos[j].Y<.001f)sole=pos;
                    }
                    Check(sole!=default,"missing sole vertex");
                    // Project measured heel/toe back to one common support-frame anchor.
                    var point=Turn(sole,input.Yaw-input.SurfaceYaw)+Turn(input.Position-input.Surface,-input.SurfaceYaw)
                        -Turn(new V(0,0,pivot),yaw+foot.Yaw);
                    if(foot.Planted) {
                        if(!was[i])anchor[i]=point;
                        slip=Max(slip,V.Distance(point,anchor[i]));
                        contacts++;
                    }
                    was[i]=foot.Planted;
                }
                if(input.Grip==1) {
                    gap=Max(gap,V.Distance(input.Target,input.Position+Turn(rig.GripCentre(1,input.Radius),input.Yaw)));
                    grips++;
                }
                for(int j=0;j<Bones;j++) {
                    Close(rig.R[j].Length(),1,1e-5f,"rotation");
                    if(k>0)pop=Max(pop,V.Distance(last[j],rig.P[j]));
                    last[j]=rig.P[j];
                }
                Check(float.IsFinite(dynamics.Ground.Y+dynamics.Com.Z+dynamics.Torque[0]),"dynamics");
            }
        }
        Console.WriteLine($"Contact samples {contacts}, slip {slip*1000:F3} mm, floor {minY*1000:F3} mm, grip gap {gap*1000:F3} mm, max step {pop*1000:F1} mm, root acceleration {acc:F2} m/s²");
        Check(contacts>1000&&slip<.005f,"foot sliding");
        Check(minY>-.0002f,"floor penetration");
        Check(grips>100&&gap<.002f,"grasp");
        Check(pop<.08f,"abrupt pose change");
        Check(acc<5.4f,"root acceleration");
        var common=new Dictionary<int,V>();
        foreach(int fps in new[]{24,30,60}) {
            V previous=default;
            for(int frame=0;frame<fps*10;frame++) {
                int i=frame*120/fps;
                rig.Solve(HumanTargets.Mix(samples[i],samples[i+1],.25f));
                skin.Skin(rig,HumanSkin.Pants,buffers[HumanSkin.Pants]);
                var p=buffers[HumanSkin.Pants][^1].p;
                if(common.TryGetValue(i,out var other))Close(V.Distance(p,other),0,1e-6f,"subframe mismatch");
                common[i]=p;
                if(i>75 && i<280)Check(V.Distance(p,previous)>1e-6f,"held mesh");
                previous=p;
            }
        }
        Skin();
        var timer=Stopwatch.StartNew();
        long bytes=GC.GetAllocatedBytesForCurrentThread();
        for(int i=0;i<600;i++) {rig.Solve(samples[i]); Skin();}
        bytes=GC.GetAllocatedBytesForCurrentThread()-bytes;
        timer.Stop();
        Console.WriteLine($"Pose + skin {buffers.Sum(b=>b.Length)} vertices: {timer.Elapsed.TotalMilliseconds/600:F3} ms, {bytes/600} B managed allocation per frame");
        Check(bytes/600<8192 && timer.Elapsed.TotalMilliseconds/600<16,"pose budget");
    }
    static float Clamp(float x,float min,float max)=>Math.Clamp(x,min,max);
}

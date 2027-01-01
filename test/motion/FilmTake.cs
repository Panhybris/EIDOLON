using System.Numerics;
using System.Text.Json;
using EidolonFilm;
using V=System.Numerics.Vector3;
using static System.MathF;
using static EidolonFilm.HumanRig;

static partial class Checks {
    // Compare the actual GLB that is fed into the film shader against the native controller.
    static void FilmTake(string directory) {
        var asset=GltfAsset.Load(Path.Combine(directory,"intermission.glb"),1.78f,body:true);
        var player=new ClipPlayer(asset,0);
        var foot=asset.parts.Single(p=>p.name=="Sole");
        var hands=asset.parts.Single(p=>p.name=="ArmSkin");
        var shoes=new Vtx[foot.mesh.nv];
        var fingers=new Vtx[hands.mesh.nv];
        int face=asset.parts.FindIndex(p=>p.name=="Skin");
        int shirt=asset.parts.FindIndex(p=>p.name=="Shirt");
        using var file=new StreamReader(Path.Combine(directory,"poses.jsonl"));
        using var header=JsonDocument.Parse(file.ReadLine());
        int hz=header.RootElement.GetProperty("hz").GetInt32();
        float error=0,gap=0,depth=0,minY=1,blink=0,breath=0,slide=0,hover=0;
        var planted=new bool[2];
        var anchors=new V[2];
        int End(int side,float z)=>Enumerable.Range(0,foot.mesh.nv).Single(i=>
            foot.joints0[i*4]==SideBase(side)+Foot && foot.restPos[i].Y<.001f && Abs(foot.restPos[i].Z-z)<1e-5f);
        int[] toes=[End(0,.179f),End(1,.179f)],heels=[End(0,-.073f),End(1,-.073f)];
        int contacts=0,grips=0,tick=0;
        static V Read(JsonElement v)=>new(v[0].GetSingle(),v[1].GetSingle(),v[2].GetSingle());
        var previous=new V[Bones];
        var frames=new List<(V root,float yaw,V goal,float grip,bool left,bool right)>();
        V MeasuredSole(int i) {
            V heel=shoes[heels[i]].p,toe=shoes[toes[i]].p;
            V flat=V.Normalize((toe-heel)*new V(1,0,1));
            // Either heel or toe can be stationary during a roll. Both give
            // the same support point when the shoe is flat on the floor.
            return heel.Y<=toe.Y ? heel+flat*.073f : toe-flat*.179f;
        }
        float MeasuredGrip(V centre,ref float overlap) {
            asset.SkinInto(hands,player.Joints,fingers,false);
            float nearest=1;
            // The outer wall tapers from 36 to 38 mm over its height.
            for(int j=0;j<fingers.Length;j++) {
                if(hands.joints0[4*j]<SideBase(1))continue;
                V d=fingers[j].p-centre;
                if(Abs(d.Y)>.065f)continue;
                float dist=Sqrt(d.X*d.X+d.Z*d.Z)-(.037f+d.Y*(.002f/.134f));
                nearest=Min(nearest,Abs(dist));
                overlap=Max(overlap,-dist);
            }
            return nearest;
        }
        while(file.ReadLine() is string line) {
            using var entry=JsonDocument.Parse(line);
            var row=entry.RootElement;
            frames.Add((Read(row.GetProperty("root")),row.GetProperty("yaw").GetSingle(),
                Read(row.GetProperty("goal")),row.GetProperty("grip").GetSingle(),
                row.GetProperty("left").GetBoolean(),row.GetProperty("right").GetBoolean()));
            var joints=row.GetProperty("joints");
            player.Update("Take",tick/(float)hz,false,0,1f/hz);
            float motion=0;
            for(int j=0;j<Bones;j++) {
                if(j>=6 && (j-6)%24 is Eye or Pupil or Brow)continue;
                V real=V.Transform(Bind[j],player.Joints[j]);
                error=Max(error,V.Distance(real,Read(joints[j])));
                motion+=V.Distance(real,previous[j]);
                previous[j]=real;
            }
            if(tick>hz && tick<2*hz) Check(motion>1e-5f,"walking pose repeated");
            blink=Max(blink,player.Local.Weights[face][1]);
            breath=Max(breath,player.Local.Weights[shirt][0]);
            asset.SkinInto(foot,player.Joints,shoes,false);
            foreach(var shoe in shoes)minY=Min(minY,shoe.p.Y);
            for(int i=0;i<2;i++) {
                if(!row.GetProperty(i==0?"left":"right").GetBoolean()) {
                    planted[i]=false;
                    continue;
                }
                V sole=MeasuredSole(i);
                V point=Read(row.GetProperty("root"))+Turn(sole,row.GetProperty("yaw").GetSingle());
                if(!planted[i])anchors[i]=point;
                hover=Max(hover,Abs(point.Y));
                slide=Max(slide,V.Distance(anchors[i],point));
                planted[i]=true;
                contacts++;
            }
            var sample=frames[^1];
            if(sample.grip>.999f){
                V centre=Turn(sample.goal-sample.root,-sample.yaw);
                gap=Max(gap,MeasuredGrip(centre,ref depth));
                grips++;
            }
            tick++;
        }
        Console.WriteLine($"Film: {tick} poses, joint error {error*1000:F3} mm, floor {minY*1000:F3} mm, closest hand gap {gap*1000:F3} mm, deepest hand overlap {depth*1000:F2} mm");
        Console.WriteLine($"Film sole: {contacts} contacts, {slide*1000:F3} mm slide, {hover*1000:F3} mm maximum vertical contact error");
        Check(contacts>hz*10 && grips>hz && tick==hz*15+1,"missing action");
        Check(slide<.005f && hover<.001f,"sliding or floating in exported take");
        Check(blink>.92f && breath>.5f,"face and cloth channels missing");
        Check(minY>=-.0005f && error<.0002f && gap<.005f && depth<.003f,"GLB differs from native delivery");
        // Film interpolates the actor placement between output frames, while
        // skinning the local GLB at the exact shutter time. Exercise both clocks.
        foreach(int fps in new[]{24,30,60}) {
            Check(hz%fps==0,"select a common simulation frequency");
            int step=hz/fps,n=15*fps,hits=0;
            float drift=0,floor=0,handGap=0,overlap=0;
            Array.Clear(planted);
            for(int f=0;f<n;f++)for(int s=-1;s<=1;s+=2) {
                float u=130f/360f*.25f;
                int next=Math.Clamp(f+s,0,n-1);
                var a=frames[f*step];var b=frames[next*step];
                var root=V.Lerp(a.root,b.root,u);
                float yaw=a.yaw+u*(b.yaw-a.yaw);
                float at=f+u*(next-f);
                var lo=frames[(int)Floor(at*step)];
                var hi=frames[(int)Ceiling(at*step)];
                player.Update("Take",at/fps,false,0,1f/(2*fps));
                if(Min(lo.grip,hi.grip)>.999f){
                    V centre=Turn(V.Lerp(a.goal,b.goal,u)-root,-yaw);
                    handGap=Max(handGap,MeasuredGrip(centre,ref overlap));
                }
                asset.SkinInto(foot,player.Joints,shoes,false);
                foreach(var shoe in shoes)floor=Min(floor,shoe.p.Y);
                for(int i=0;i<2;i++) {
                    if(!(i==0?lo.left&&hi.left:lo.right&&hi.right)) {
                        planted[i]=false;continue;
                    }
                    var point=root+Turn(MeasuredSole(i),yaw);
                    if(!planted[i])anchors[i]=point;
                    drift=Max(drift,V.Distance(anchors[i],point));
                    planted[i]=true;hits++;
                }
            }
            Console.WriteLine($"Shutter at {fps} fps, {hits} contacts, peak drift {drift*1000:F3} mm, floor {floor*1000:F3} mm, hand gap {handGap*1000:F3} mm, overlap {overlap*1000:F3} mm");
            Check(drift<.005f && floor>-.001f && hits>n,"subframe foot contact");
            Check(handGap<.005f&&overlap<.003f,"subframe grip");
        }
        // A body-space export must give the same cornea profile as an
        // eye-centred model. Measure the actual skinned lid vertices.
        var lids=Lid.Find(asset).Where(l=>l.part==face).ToArray();
        Check(lids.Length==2,"could not locate both lids");
        var faceMesh=asset.parts[face];
        var surface=new Vtx[faceMesh.mesh.nv];
        int nodes=asset.nodes.Count;
        var world=new Matrix4x4[nodes];
        asset.EvaluatePose(0,"Take",14.75f,false,player.Joints,new Matrix4x4[nodes],world,
            new V[nodes],new Quaternion[nodes],new V[nodes],adjust:(_,r,_)=>{
                foreach(string side in new[]{"Eye_L","Eye_R"})
                    r[asset.nodes.FindIndex(node=>node.name==side)]=Quaternion.CreateFromYawPitchRoll(.36f,.12f,0);
            });
        asset.SkinInto(faceMesh,player.Joints,surface,false);
        foreach(var lid in lids) {
            var before=surface.Select(v=>v.p).ToArray();
            lid.Ride(asset,world,surface);
            float change=0;
            for(int i=0;i<before.Length;i++) change=Max(change,V.Distance(before[i],surface[i].p));
            Console.WriteLine($"Lid over moving eye: {change*1000:F3} mm correction");
            Check(change>.00001f && change<.0025f,"lid failed to follow the eye");
        }
    }
}

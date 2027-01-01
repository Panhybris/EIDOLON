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
        float error=0,gap=0,depth=0,minY=1,blink=0,breath=0;
        int contacts=0,grips=0,tick=0;
        static V Read(JsonElement v)=>new(v[0].GetSingle(),v[1].GetSingle(),v[2].GetSingle());
        var previous=new V[Bones];
        while(file.ReadLine() is string line) {
            using var entry=JsonDocument.Parse(line);
            var row=entry.RootElement;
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
            if(row.GetProperty("left").GetBoolean()||row.GetProperty("right").GetBoolean())contacts++;
            if(row.GetProperty("grip").GetSingle()>.999f){
                asset.SkinInto(hands,player.Joints,fingers,false);
                var target=Read(row.GetProperty("goal"))-Read(row.GetProperty("root"));
                V centre=Turn(target,-row.GetProperty("yaw").GetSingle());
                float nearest=1;
                // The glass wall tapers from 36 to 38 mm over its height.
                for(int j=0;j<fingers.Length;j++) {
                    if(hands.joints0[4*j]<30)continue;
                    V d=fingers[j].p-centre;
                    if(Abs(d.Y)>.065f)continue;
                    float dist=Sqrt(d.X*d.X+d.Z*d.Z)-(.037f+d.Y*(.002f/.134f));
                    nearest=Min(nearest,Abs(dist));
                    depth=Max(depth,-dist);
                }
                gap=Max(gap,nearest);
                grips++;
            }
            tick++;
        }
        Console.WriteLine($"Film: {tick} poses, joint error {error*1000:F3} mm, floor {minY*1000:F3} mm, closest hand gap {gap*1000:F3} mm, deepest hand overlap {depth*1000:F2} mm");
        Check(contacts>hz*10 && grips>hz && tick==hz*15+1,"missing action");
        Check(blink>.92f && breath>.5f,"face and cloth channels missing");
        Check(minY>=-.0005f && error<.0002f && gap<.005f,"GLB differs from native delivery");
    }
}

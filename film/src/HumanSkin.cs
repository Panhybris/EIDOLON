// Original weighted ring surfaces. No external model, skin weights or texture files.
using System.Numerics;
using V = System.Numerics.Vector3;
using static System.MathF;
using static EidolonFilm.HumanRig;
namespace EidolonFilm;

public sealed partial class GltfAsset {
    public HumanSkin Human;
}
public sealed class HumanSkin {
    public readonly GltfAsset Asset;
    public const int SkinTone=0, Shirt=1, Pants=2, Trim=3, Hair=4, Eyes=5, Lips=6;
    public static readonly string[] Colors=["bc7556","d76627","263348","f1d8ac","301e27","fff3d4","873f37"];
    readonly List<V>[] normals=new List<V>[Colors.Length];
    readonly List<(int a,int b,float w)>[] bindings=new List<(int,int,float)>[Colors.Length];
    public HumanSkin(float height) {
        Asset=new GltfAsset {height=height,normScale=height/1.78f,Human=this};
        for(int p=0;p<Colors.Length;p++) {
            normals[p]=new(); bindings[p]=new();
            Asset.parts.Add(new PbrPart {skinned=true,skinIndex=0,flesh=p==SkinTone,name=Colors[p]});
        }
        var joints=new int[Bones];
        var inverse=new Matrix4x4[Bones];
        var muscle=new bool[Bones];
        for(int i=0;i<Bones;i++) {
            joints[i]=i; inverse[i]=Matrix4x4.CreateTranslation(-Bind[i]);
            Asset.nodes.Add(new GltfNode {name="Joint"+i,t=Bind[i]});
            if(i>=6) muscle[i]=(i-6)%24 is Arm or Forearm or Thigh or Shin;
        }
        Asset.skins.Add(new GltfSkin {joints=joints,invBind=inverse,isMuscleJoint=muscle});
        Body();
        for(int i=0;i<Colors.Length;i++) {
            var part=Asset.parts[i]; var mesh=part.mesh;
            part.restPos=new V[mesh.nv];part.restNorm=normals[i].ToArray();
            part.joints0=new ushort[4*mesh.nv];part.weights0=new float[4*mesh.nv];
            for(int j=0;j<mesh.nv;j++) {
                part.restPos[j]=mesh.v[j].p;
                var (a,b,w)=bindings[i][j];
                part.joints0[4*j]=(ushort)a;part.weights0[4*j]=1-w;
                part.joints0[4*j+1]=(ushort)b;part.weights0[4*j+1]=w;
            }
        }
    }

    // Cross sections in millimetres. Offset is forward, weight belongs to the second bone.
    readonly record struct Ring(float Y,float X,float Z,float Offset,int Bone,int Other=0,float Weight=0);
    void Loft(int part,float x,int n,params Ring[] rings) {
        var m=Asset.parts[part].mesh;
        int first=m.nv;
        for(int k=0;k<rings.Length;k++) {
            var row=rings[k];var a=rings[Math.Max(0,k-1)];var b=rings[Math.Min(k+1,rings.Length-1)];
            for(int j=0;j<n;j++) {
                float c=Cos(Tau*j/n),s=Sin(Tau*j/n);
                var along=new V(c*(b.X-a.X),b.Y-a.Y,b.Offset-a.Offset+s*(b.Z-a.Z));
                var normal=V.Normalize(V.Cross(along,new V(-row.X*s,0,row.Z*c)));
                m.Add(new V(x+c*row.X,row.Y,row.Offset+s*row.Z)*.001f,normal);
                normals[part].Add(normal);bindings[part].Add((row.Bone,row.Other,row.Weight));
                if(k==0) continue;
                int at=first+k*n+j,next=first+k*n+(j+1)%n;
                m.Quad(at-n,at,next,next-n,0);
            }
        }
        int last=first+(rings.Length-1)*n;
        for(int j=1;j<n-1;j++) {m.Tri(first,first+j,first+j+1,0);m.Tri(last,last+j+1,last+j,0);}
    }
    void Oval(int part,int bone,V c,V r,int count=12) {
        int n=count/2+1;
        var rows=new Ring[n];
        for(int j=0;j<n;j++) {
            float a=PI*(j/(float)(n-1)-.5f)*.965f;
            rows[j]=new(c.Y+r.Y*Sin(a),r.X*Cos(a),r.Z*Cos(a),c.Z,bone);
        }
        Loft(part,c.X,count,rows);
    }
    void Body() {
        Loft(Pants,0,22,new(842,109,73,-15,Pelvis),new(892,174,123,-22,Pelvis),
            new(969,172,122,-8,Pelvis),new(1034,151,112,0,Pelvis,Spine,.45f));
        Loft(Shirt,0,24,new(977,183,135,-4,Pelvis,Spine,.2f),
            new(1010,174,129,2,Pelvis,Spine,.32f),new(1045,177,128,4,Pelvis,Spine,.67f),
            new(1105,165,117,5,Spine),new(1180,180,130,7,Spine,Chest,.48f),
            new(1277,193,138,10,Chest),new(1366,204,130,8,Chest),
            new(1422,222,106,-2,Chest),new(1457,162,88,-4,Chest),
            new(1483,75,72,0,Chest,Neck,.24f));
        Loft(Trim,0,24,new(1469,124,86,0,Chest,Neck,.18f),new(1490,77,74,0,Chest,Neck,.3f));
        Loft(SkinTone,0,18,new(1455,69,66,0,Neck,Chest,.48f),new(1503,57,59,1,Neck),
            new(1563,56,62,3,Neck,Head,.64f),new(1590,60,64,7,Head));
        Loft(SkinTone,0,28,new(1534,27,32,62,Head),new(1549,52,66,36,Head),
            new(1572,69,85,21,Head),new(1604,78,95,13,Head),
            new(1633,86,100,9,Head),new(1656,84,98,7,Head),
            new(1680,85,105,4,Head),new(1720,79,97,0,Head),
            new(1754,57,73,0,Head),new(1769,16,30,0,Head));
        Loft(SkinTone,0,12,new(1602,12,12,106,Head),new(1615,15,17,113,Head),
            new(1628,11,13,111,Head),new(1665,7,8,104,Head));
        Oval(Lips,Head,new(0,1582,105),new(25,4.6f,6),16);
        Oval(Hair,Head,new(0,1582,110.6f),new(21,1.3f,1.4f));
        Loft(Hair,0,24,new(1570,53,42,-56,Head),new(1620,86,75,-39,Head),
            new(1682,91,100,-23,Head),new(1708,90,116,-5,Head),
            new(1747,81,104,-6,Head),new(1779,53,67,-13,Head),new(1790,10,11,-19,Head));
        Oval(Hair,Head,new(0,1718,-107),new(55,56,53),18);
        Oval(Trim,Tail,new(0,1691,-143),new(31,22,28));
        Loft(Hair,0,14,new(1478,8,10,-205,Tail),new(1549,33,27,-185,Tail),
            new(1630,43,37,-160,Tail),new(1684,28,26,-138,Tail),new(1705,23,24,-128,Tail));
        for(int i=0;i<2;i++) {
            int b=SideBase(i),s=i*2-1;
            float x=97*s;
            Oval(SkinTone,Head,new(82*s,1630,4),new(12,26,17));
            Oval(Eyes,b+Eye,Bind[b+Eye]*1000,new(18,7.5f,8),16);
            Oval(Hair,b+Pupil,Bind[b+Pupil]*1000,new(6,6.5f,3));
            Oval(Hair,b+Brow,Bind[b+Brow]*1000,new(21,3.8f,6));
            Loft(Pants,x,16,new(87,50,57,0,b+Shin),new(145,49,52,0,b+Shin),
                new(290,70,76,-12,b+Shin),new(372,71,81,-10,b+Shin),
                new(452,60,63,0,b+Shin,b,.08f),new(503,64,72,8,b+Shin,b,.5f),
                new(560,71,78,0,b,b+Shin,.08f),new(691,85,95,0,b),
                new(820,92,105,0,b),new(906,92,110,-8,b,Pelvis,.16f),new(960,70,87,0,b,Pelvis,.63f));
            Loft(Trim,x,16,new(0,55,126,53,b+Foot),new(23,60,126,53,b+Foot));
            Loft(Pants,x,16,new(21,59,126,53,b+Foot),new(47,57,121,52,b+Foot),
                new(67,54,105,41,b+Foot),new(99,50,70,6,b+Foot),new(124,50,60,0,b+Foot));
            Oval(Shirt,b+Foot,new(x,68,93),new(36,9,44));
            x=209*s;
            Loft(SkinTone,x,14,new(811,27,30,0,b+Forearm),new(856,29,32,0,b+Forearm),
                new(1004,44,49,0,b+Forearm),new(1058,44,45,0,b+Forearm,b+Arm,.08f),
                new(1092,42,44,-4,b+Forearm,b+Arm,.5f),new(1130,45,49,0,b+Arm,b+Forearm,.06f),
                new(1216,55,59,0,b+Arm),new(1330,61,63,0,b+Arm));
            Loft(Shirt,x,14,new(1225,65,69,0,b+Arm),new(1330,74,82,0,b+Arm),
                new(1402,79,84,0,b+Arm,Chest,.08f),new(1450,66,70,0,b+Arm,Chest,.33f),
                new(1477,32,40,0,b+Arm,Chest,.6f),new(1481,10,12,0,b+Arm,Chest,.72f));
            Loft(Trim,x,14,new(1220,66,70,0,b+Arm),new(1242,68,73,0,b+Arm));
            Oval(SkinTone,b+Palm,Bind[b+Palm]*1000+new V(0,0,38),new(23,43,57));
            for(int j=0;j<5;j++) for(int l=0;l<3;l++) {
                int joint=b+Digits+3*j+l;
                float r=9.4f-.75f*l,d=1000*Phalanx(j,l);
                Oval(SkinTone,joint,Bind[joint]*1000+new V(0,0,d*.5f),new(r,r,d*.5f+5.5f),8);
            }
        }
    }
    public void Skin(HumanRig rig,int part,Vtx[] dst,bool detail=true) {
        var p=Asset.parts[part]; var bio=rig.Pose.Bio;
        Asset.SkinInto(p,rig.Joints,dst,false);
        if(!detail) return;
        float scale=Asset.normScale;
        for(int j=0;j<p.mesh.nv;j++) {
            int bone=p.joints0[j*4];
            V rest=p.restPos[j], d=rest-Bind[bone];
            V shift=default;
            if(part==Shirt && bone<=Chest) {
                float chest=N.Smooth(1.04f,1.32f,rest.Y),hem=N.Smooth(1.15f,.97f,rest.Y);
                shift=new V(d.X*.026f*chest*bio.Breath,0,(.009f*bio.Breath+.003f*bio.Effort)*chest*Sign(d.Z)
                    +hem*HumanMath.Clamp(bio.Cloth,-.04f,.04f));
            } else if (bone>=6) {
                int local=(bone-6)%24;
                if (local is Eye or Pupil) {
                    shift.Y=-.98f*d.Y*bio.Blink;
                    shift.Z=-.017f*bio.Blink;
                } else if(local is Arm or Forearm or Thigh or Shin) {
                    float belly=N.Smooth(.025f,.14f,-d.Y)*N.Smooth(.32f,.16f,-d.Y);
                    shift=new V(d.X*bio.Bulge, bio.Tissue*.28f, d.Z*bio.Bulge+.38f*bio.Tissue)*belly;
                }
            } else if(part==Lips) {
                shift.Y=Abs(d.X)*.25f*bio.Mood+bio.Asym*.15f*Sign(d.X);
            }
            dst[j].p+=V.Transform(shift,rig.R[bone])*scale;
        }
    }
}

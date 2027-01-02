using System.Runtime.Intrinsics;
using System.Diagnostics;
using System.Numerics;
using System.Runtime.InteropServices;
using V = System.Numerics.Vector3;

namespace EidolonFilm;

// Geometry, paint and frame data have independent lifetimes. One BLAS per
// mesh, one material per object, one transform per object per frame.
public static class ScenePacket {
    // Cache sin/cos at each grid vertex. Each shutter time needs only one
    // trigonometric evaluation per wave, regardless of the grid resolution.
    [StructLayout(LayoutKind.Sequential,Pack=4)] struct CloudData {
        public V low;public float cell;public V tint;public float lean;public int x,y,z;public float mixed,peakA,peakB;public ulong a,b;
    }
    // A grid of dust for every frame. The two around a moment are blended.
    sealed class Dust {
        public (int x,int y,int z) size;public V low,tint;public float cell,lean;public int frames;public byte[] data;
        Buf grid,head;
        long Cells=>(long)size.x*size.y*size.z;
        public long Stride=>4+(Cells/512+3)/4*4+Cells;
        public float Peak(int f)=>BitConverter.ToSingle(data,(int)(Stride*f));
        public void Upload(Renderer r){grid=r.g.Upload<byte>(data);head=r.g.Make((ulong)Marshal.SizeOf<CloudData>(),true);}
        public unsafe void At(Renderer r,float at){
            at=Math.Clamp(at,0,frames-1);int a=(int)at,b=Math.Min(a+1,frames-1);
            float pa=Peak(a),pb=Peak(b);
            r.F.dust=pa>0||pb>0?head.addr:0;
            *(CloudData*)head.map=new CloudData{low=low,cell=cell,tint=tint,lean=lean,x=size.x,y=size.y,z=size.z,mixed=at-a,peakA=pa,peakB=pb,
                a=grid.addr+(ulong)(Stride*a+4),b=grid.addr+(ulong)(Stride*b+4)};
        }
    }
    [StructLayout(LayoutKind.Sequential,Pack=4)] struct HeapData {
        public ulong grid;public int x,y,z;public V low;public float cell,thick,edge,deep,haze,shift;
    }
    // One square of cloudy sky. The wind moves it as a whole.
    sealed class Heaps {
        public (int x,int y,int z) size;public V low;public float cell,windX,windZ,thick,edge,deep,haze;public byte[] data;
        Buf grid,head;
        public void Upload(Renderer r){grid=r.g.Upload<byte>(data);head=r.g.Make((ulong)Marshal.SizeOf<HeapData>(),true);r.F.clouds=head.addr;}
        public unsafe void At(float t)=>*(HeapData*)head.map=new HeapData{grid=grid.addr,x=size.x,y=size.y,z=size.z,
            low=low+new V(windX*t,0,windZ*t),cell=cell,thick=thick,edge=edge,deep=deep,haze=haze};
    }
    // Pre-baked deforming mesh positions (XPBD cloth / volumetric soft body), interpolated per shutter sample.
    sealed class Deform(Thing item,int frames,float[] pos) {
        Buf staging;
        V[] normals;
        float lastAt=-1;
        public void Update(Renderer r,float at){
            at=Math.Clamp(at,0,frames-1);
            if(item.g!=null && at==lastAt)return;
            lastAt=at;
            var m=item.mesh;int nv=m.nv;int a=(int)at,b=Math.Min(a+1,frames-1);float f=at-a;
            int oa=a*nv*3,ob=b*nv*3;
            normals ??= new V[nv];
            Array.Clear(normals);
            for(int i=0;i<nv;i++){
                int ia=oa+i*3,ib=ob+i*3;
                m.v[i].p=new(
                    pos[ia]+(pos[ib]-pos[ia])*f,
                    pos[ia+1]+(pos[ib+1]-pos[ia+1])*f,
                    pos[ia+2]+(pos[ib+2]-pos[ia+2])*f);
            }
            for(int t=0;t<m.nt;t++){
                uint i0=m.ix[t*3],i1=m.ix[t*3+1],i2=m.ix[t*3+2];
                V e1=m.v[i1].p-m.v[i0].p,e2=m.v[i2].p-m.v[i0].p;
                V fn=V.Cross(e1,e2);
                normals[i0]+=fn;normals[i1]+=fn;normals[i2]+=fn;
            }
            for(int i=0;i<nv;i++){
                V n=normals[i];
                m.v[i].n=Mesh.Pack(n.LengthSquared()>1e-16f?V.Normalize(n):V.UnitY);
            }
            var g=item.g;
            if(g==null){
                g=item.g=new GMesh{v=r.g.Make(16UL*(ulong)nv),ix=r.g.Upload<uint>(m.ix.AsSpan(0,m.nt*3)),nt=m.nt};
                g.at=g.ix;
            }
            staging ??= r.g.Make(16UL*(ulong)nv,true);
            m.v.AsSpan(0,nv).CopyTo(staging.Span<Vtx>());
            r.g.Begin();
            r.g.Copy(staging,g.v,16UL*(ulong)nv);
            r.g.Barrier();
            g.blas=r.g.Blas(g.v,nv,g.ix,m.nt,true,g.blas);
            r.g.End();
        }
    }
    // Pre-baked shallow-water wake elevation grid, C1 Catmull-Rom bicubic sampling with analytical gradients.
    sealed class WakeField(int n,float cx,float cz,float span,int frames,float[] eta) {
        readonly float x0=cx-span*0.5f,z0=cz-span*0.5f,invDx=n/span;
        static void Weights(float t,out float w0,out float w1,out float w2,out float w3,out float dw0,out float dw1,out float dw2,out float dw3){
            float t2=t*t;
            w0=0.5f*t*(-1f+t*(2f-t));
            w1=0.5f*(2f+t2*(-5f+3f*t));
            w2=0.5f*t*(1f+t*(4f-3f*t));
            w3=0.5f*t2*(-1f+t);
            dw0=0.5f*(-1f+t*(4f-3f*t));
            dw1=0.5f*t*(-10f+9f*t);
            dw2=0.5f*(1f+t*(8f-9f*t));
            dw3=0.5f*t*(-2f+3f*t);
        }
        public float Sample(float x,float z,float at,out float gx,out float gz){
            gx=0f;gz=0f;
            float fx=(x-x0)*invDx-0.5f,fz=(z-z0)*invDx-0.5f;
            if(fx<0f||fz<0f||fx>n-1||fz>n-1)return 0f;
            int i=Math.Clamp((int)fx,0,n-2),j=Math.Clamp((int)fz,0,n-2);
            float tx=fx-i,tz=fz-j;
            Weights(tx,out float wx0,out float wx1,out float wx2,out float wx3,out float dwx0,out float dwx1,out float dwx2,out float dwx3);
            Weights(tz,out float wz0,out float wz1,out float wz2,out float wz3,out float dwz0,out float dwz1,out float dwz2,out float dwz3);
            at=Math.Clamp(at,0,frames-1);int f0=(int)at,f1=Math.Min(f0+1,frames-1);float ft=at-f0;
            int stride=n*n,b0=f0*stride,b1=f1*stride;
            int ix0=Math.Clamp(i-1,0,n-1),ix1=i,ix2=i+1,ix3=Math.Clamp(i+2,0,n-1);
            float val=0f,dtx=0f,dtz=0f;
            for(int a=0;a<4;a++){
                int iz=Math.Clamp(j+a-1,0,n-1)*n;
                float s0=eta[b0+iz+ix0]+(eta[b1+iz+ix0]-eta[b0+iz+ix0])*ft;
                float s1=eta[b0+iz+ix1]+(eta[b1+iz+ix1]-eta[b0+iz+ix1])*ft;
                float s2=eta[b0+iz+ix2]+(eta[b1+iz+ix2]-eta[b0+iz+ix2])*ft;
                float s3=eta[b0+iz+ix3]+(eta[b1+iz+ix3]-eta[b0+iz+ix3])*ft;
                float row=wx0*s0+wx1*s1+wx2*s2+wx3*s3;
                float drow=dwx0*s0+dwx1*s1+dwx2*s2+dwx3*s3;
                float wz=a==0?wz0:a==1?wz1:a==2?wz2:wz3;
                float dwz=a==0?dwz0:a==1?dwz1:a==2?dwz2:dwz3;
                val+=wz*row;
                dtx+=wz*drow;
                dtz+=dwz*row;
            }
            gx=dtx*invDx;
            gz=dtz*invDx;
            float edge=MathF.Min(MathF.Min(fx,fz),MathF.Min(n-1-fx,n-1-fz));
            if(edge<4f){
                float s=Math.Clamp(edge*0.25f,0f,1f);
                float fade=s*s*(3f-2f*s);
                val*=fade;gx*=fade;gz*=fade;
            }
            return val;
        }
    }
    sealed class Sea(Thing item,float[] speed,Vector2[] phase,Vector2[] k,float[] height) {
        public WakeField wake;
        readonly Vector2[] clock=new Vector2[speed.Length];
        Buf staging,foamB;
        Vector2[] rest;
        float[] lost,acrossX,acrossZ;
        // Sharp crests: water moves sideways as well as up and down (Gerstner,
        // 1804). Where neighbours fold together the surface breaks into foam.
        void Break(Renderer r,float t,float chop,float foam,float fps){
            var m=item.mesh;int n=speed.Length,side=(int)MathF.Round(MathF.Sqrt(m.nv));
            if(rest==null){
                rest=new Vector2[m.nv];lost=new float[m.nv];
                Parallel.For(0,m.nv,i=>{
                    rest[i]=new(m.v[i].p.X,m.v[i].p.Z);
                    int a=i%side,b=i/side;
                    float gap=MathF.Max(MathF.Abs(m.v[a+1<side?i+1:i-1].p.X-m.v[i].p.X),MathF.Abs(m.v[b+1<side?i+side:i-side].p.Z-m.v[i].p.Z));
                    // Drop waves this part of the grid cannot draw. Keep their
                    // slope as roughness.
                    for(int j=0;j<n;j++){
                        float q=k[j].Length(),keep=Math.Clamp((MathF.Tau/(q*gap)-5f)/6f,0,1);
                        phase[i*n+j]*=keep;
                        float slope=q*height[j];lost[i]+=.5f*slope*slope*(1-keep*keep);
                    }
                });
                // The same numbers again, eight points side by side.
                acrossX=new float[(m.nv+7)/8*8*n];acrossZ=new float[acrossX.Length];
                Parallel.For(0,m.nv,i=>{
                    for(int j=0;j<n;j++){int to=((i>>3)*n+j)*8+(i&7);acrossX[to]=phase[i*n+j].X;acrossZ[to]=phase[i*n+j].Y;}
                });
                foamB=r.g.Make(16UL*(ulong)m.nv,true);
                item.seed|=0x10000000u;
            }
            // Foam stays a while, so it needs the folds of the last seconds. Without
            // foam only this moment counts.
            float[] ago=foam>0?[0,.3f,.7f,1.3f,2.1f]:[0];
            var clocks=new Vector2[ago.Length*n];
            for(int l=0;l<ago.Length;l++)for(int j=0;j<n;j++){
                var (s,c)=MathF.SinCos(speed[j]*(t-ago[l]));clocks[l*n+j]=new(c,-s);
            }
            var unit=k.Select(Vector2.Normalize).ToArray();
            var white=new Vector4[m.nv];
            float limit=.30f+.45f*foam;
            var fade=ago.Select(a=>MathF.Exp(-a/1.5f)).ToArray();
            // Eight points at a time. Each point still adds its waves in the same
            // order, so the sea is the same to the last bit.
            Parallel.For(0,(m.nv+1023)/1024,block=>{
                Span<float> top=stackalloc float[8*9];
                for(int first=1024*block;first<Math.Min((block+1)*1024,m.nv);first+=8){
                    var most=Vector256<float>.Zero;
                    for(int l=0;l<ago.Length;l++){
                        Vector256<float> y=default,xx=default,zz=default,xz=default,slopeX=default,slopeZ=default,moveX=default,moveZ=default;
                        for(int j=0;j<n;j++){
                            int from=first*n+8*j;
                            var ax=Vector256.LoadUnsafe(ref acrossX[from]);var az=Vector256.LoadUnsafe(ref acrossZ[from]);
                            var b=clocks[l*n+j];var u=unit[j];var w=k[j];
                            var s=ax*b.X+az*b.Y;var c=az*b.X-ax*b.Y;
                            xx-=s*w.X*u.X;zz-=s*w.Y*u.Y;xz-=s*w.X*u.Y;
                            if(l==0){y+=s;slopeX+=c*w.X;slopeZ+=c*w.Y;moveX+=c*u.X;moveZ+=c*u.Y;}
                        }
                        var one=Vector256.Create(1f);
                        xx=one+xx*chop;zz=one+zz*chop;xz*=chop;
                        var fold=(Vector256.Create(limit)-(xx*zz-xz*xz))/Vector256.Create(.4f);
                        most=Vector256.Max(most,Vector256.Min(Vector256.Max(fold,Vector256<float>.Zero),one)*fade[l]);
                        if(l>0)continue;
                        y.CopyTo(top);xx.CopyTo(top[8..]);zz.CopyTo(top[16..]);xz.CopyTo(top[24..]);
                        slopeX.CopyTo(top[32..]);slopeZ.CopyTo(top[40..]);moveX.CopyTo(top[48..]);moveZ.CopyTo(top[56..]);
                    }
                    most.CopyTo(top[64..]);
                    for(int q=0;q<8&&first+q<m.nv;q++){
                        int i=first+q;float y=top[q],xx=top[8+q],zz=top[16+q],xz=top[24+q];
                        var slope=new Vector2(top[32+q],top[40+q]);
                        if(wake!=null){
                            float we=wake.Sample(rest[i].X,rest[i].Y,t*fps,out float wgx,out float wgz);
                            y+=we;slope.X+=wgx;slope.Y+=wgz;
                        }
                        m.v[i].p=new(rest[i].X+chop*top[48+q],y,rest[i].Y+chop*top[56+q]);
                        var normal=new V(slope.Y*xz-zz*slope.X,MathF.Max(.05f,zz*xx-xz*xz),xz*slope.X-slope.Y*xx);
                        m.v[i].n=Mesh.Pack(V.Normalize(normal));
                        white[i]=new(foam>0?top[64+q]:0,rest[i].X,rest[i].Y,lost[i]);
                    }
                }
            });
            white.CopyTo(foamB.Span<Vector4>());
        }
        public void Update(Renderer r,float t,float chop,float foam,float fps=24f) {
            var m=item.mesh;
            if(chop>0)Break(r,t,chop,foam,fps);else{
            for(int j=0;j<speed.Length;j++) {
                var (s,c)=MathF.SinCos(speed[j]*t);
                clock[j]=new(c,-s);
            }
            Parallel.For(0,(m.nv+2047)/2048,block=>{
                int last=Math.Min((block+1)*2048,m.nv);
                for(int i=2048*block;i<last;i++) {
                    float y=0;
                    Vector2 slope=default;
                    for(int j=0;j<speed.Length;j++) {
                        var a=phase[i*speed.Length+j]; var b=clock[j];
                        y+=Vector2.Dot(a,b);
                        slope+=k[j]*(a.Y*b.X-a.X*b.Y);
                    }
                    if(wake!=null){
                        float we=wake.Sample(m.v[i].p.X,m.v[i].p.Z,t*fps,out float wgx,out float wgz);
                        y+=we;slope.X+=wgx;slope.Y+=wgz;
                    }
                    m.v[i].p.Y=y;
                    m.v[i].n=Mesh.Pack(new(-slope.X,1,-slope.Y));
                }
            });
            }
            var g=item.g;
            if(g==null) {
                g=item.g=new GMesh {v=r.g.Make(16UL*(ulong)m.nv),ix=r.g.Upload<uint>(m.ix.AsSpan(0,m.nt*3)),nt=m.nt};
                g.at=foamB??g.ix;
            }
            // Copy and rebuild in one submission. End waits for the fence,
            // so the next shutter sample may safely reuse the mapped bytes.
            staging ??= r.g.Make(16UL*(ulong)m.nv,true);
            m.v.AsSpan(0,m.nv).CopyTo(staging.Span<Vtx>());
            r.g.Begin();
            r.g.Copy(staging,g.v,16UL*(ulong)m.nv);
            r.g.Barrier();
            g.blas=r.g.Blas(g.v,m.nv,g.ix,m.nt,true,g.blas);
            r.g.End();
        }
    }
    // Each batch needs one upload and one submission. Store the immutable
    // vertex/index ranges together; all actors referencing a mesh reuse its BLAS.
    static void Upload(Renderer r,List<Thing> objects) {
        var unique=objects.Select(o=>o.mesh).Distinct().ToArray();
        var gpu=new Dictionary<Mesh,GMesh>();
        static int Align(int n) => (n+15)&~15;
        for(int i=0;i<unique.Length;) {
            int from=i, size=0;
            while(i<unique.Length && i-from<48 && size<16*1024*1024) {
                var m=unique[i++];
                size=checked(size+16*m.nv+Align(12*m.nt));
            }
            var packed=GC.AllocateUninitializedArray<byte>(size);
            int at=0;
            for(int j=from;j<i;j++) {
                var m=unique[j];
                MemoryMarshal.AsBytes(m.v.AsSpan(0,m.nv)).CopyTo(packed.AsSpan(at));
                at+=16*m.nv;
                MemoryMarshal.AsBytes(m.ix.AsSpan(0,3*m.nt)).CopyTo(packed.AsSpan(at));
                at+=Align(12*m.nt);
            }
            var buffer=r.g.Upload<byte>(packed);
            ulong addr=buffer.addr;
            r.g.Begin();
            r.g.Barrier();
            for(int j=from;j<i;j++) {
                var m=unique[j];
                // v and ix are non-owning address views. at owns the packed storage.
                var g=new GMesh {v=new Buf {addr=addr},ix=new Buf {addr=addr+(ulong)m.nv*16},at=buffer,nt=m.nt};
                g.blas=r.g.Blas(g.v,m.nv,g.ix,m.nt,moving:true);
                gpu.Add(m,g);
                addr+=(ulong)(16*m.nv+Align(12*m.nt));
            }
            r.g.End();
            for(int j=from;j<i;j++) {
                var a=gpu[unique[j]].blas;
                r.g.Free(a.scratch);
                a.scratch=null;
            }
        }
        foreach(var o in objects)o.g=gpu[o.mesh];
    }

    // Uniform-scale rigid transforms are interpolated in pose space so an
    // opening shutter does not collapse a rotating wheel through its axle.
    static Matrix4x4 Interpolate(Matrix4x4 a,Matrix4x4 b,float u){
        if(u<=0 || a==b)return a;
        if(!Matrix4x4.Decompose(a,out V sa,out Quaternion qa,out V pa) ||
           !Matrix4x4.Decompose(b,out V sb,out Quaternion qb,out V pb))
            throw new InvalidDataException("Shutter needs rigid or uniformly scaled motion");
        return Matrix4x4.CreateScale(V.Lerp(sa,sb,u))*Matrix4x4.CreateFromQuaternion(Quaternion.Slerp(qa,qb,u))
            *Matrix4x4.CreateTranslation(V.Lerp(pa,pb,u));
    }

    public static void Run(Func<string,string,string> opt, Func<string,bool> has, Room room=null) {
        var clock = Stopwatch.StartNew();
        using var stream = File.OpenRead(opt("in",""));
        using var rdr = new BinaryReader(stream);
        static void Check(bool ok, string reason) {
            if (!ok) throw new InvalidDataException("EID1: " + reason);
        }
        int Count(int min, int max) {
            var n = rdr.ReadInt32();
            if(n<min || n>max) throw new InvalidDataException($"EID1: value {n} outside {min}..{max}");
            return n;
        }
        float F() {
            float x = rdr.ReadSingle();
            Check(float.IsFinite(x), "nonfinite coordinate");
            return x;
        }
        V Vec() => new(F(),F(),F());
        Check(rdr.ReadUInt32()==0x31444945, "bad header");
        int w=Count(2,8192), h=Count(2,8192), fps=Count(1,240), frames=Count(1,1000000);
        int nm=Count(1,8192), no=Count(1,100000), nl=Count(0,Renderer.LAMPS), packetSpp=Count(1,4096), depth=Count(1,32);
        var env=Vec();
        float exposure=F(), bloom=F();
        var moment = new Moment();
        for (int i=0;i<nl;i++) moment.lights.Add(new Light(Vec(),F(),Vec()));
        Check(BitConverter.IsLittleEndian, "little-endian packet reader required");
        // Bulk reads keep millions of vertices and indices out of BinaryReader's hot path.
        var chunk=new V[8192];
        var meshes = new Mesh[nm];
        for (int i=0;i<nm;i++) {
            int nv=Count(3,8000000), nt=Count(1,8000000);
            Check(stream.Length-stream.Position>=nv*24L+nt*12L,"truncated mesh");
            Mesh m=meshes[i]=new Mesh { v=new Vtx[nv], ix=new uint[nt*3], nt=nt };
            for(int j=0;j<nv;) {
                int count=Math.Min(chunk.Length/2,nv-j);
                stream.ReadExactly(MemoryMarshal.AsBytes(chunk.AsSpan(0,2*count)));
                for(int k=0;k<count;k++){
                    var p=chunk[2*k]; var normal=chunk[2*k+1];
                    Check(float.IsFinite(p.X)&&float.IsFinite(p.Y)&&float.IsFinite(p.Z)&&
                        float.IsFinite(normal.X)&&float.IsFinite(normal.Y)&&float.IsFinite(normal.Z), "nonfinite coordinate");
                    m.Add(p,normal);
                }
                j+=count;
            }
            stream.ReadExactly(MemoryMarshal.AsBytes(m.ix.AsSpan()));
            foreach(uint index in m.ix) Check(index<nv,"index outside vertex range");
        }
        var objects=new List<Thing>(no);
        for(int i=0;i<no;i++) objects.Add(new Thing {
            mesh=meshes[Count(0,nm-1)], surface=new Vector4(Vec(),F()), finish=new Vector4(Vec(),0)
        });
        long start=stream.Position, stride=4L*(9+no*12);
        long motionEnd=checked(start+frames*stride);
        var seas=new Dictionary<Thing,Sea>();
        var deforms=new Dictionary<Thing,Deform>();
        (int seaIdx,WakeField field) wakeData=(-1,null);
        var wetTracks=new List<(Thing item,Vector4 origSurf,float[] wet)>();
        var stocks=new List<(float span,uint[] samples)>();
        Half[] horizon=null;
        var fadeTracks=new List<(int kind,int index,float[] level)>();
        var beams=new List<(int light,float heading,float rate,float pitch,float width)>();
        V mist=new(-1);float rain=0,chop=0,foam=0;
        Dust dust=null;Heaps heaps=null;Folk folk=null;
        Land land=null;
        Lanterns lanterns=null;
        float rotation=0,gain=0;
        var bindings=new List<(Thing item,int slot)>();
        if(stream.Length!=motionEnd){
            Check(stream.Length>=motionEnd+4L,"unexpected motion track length");
            stream.Position=motionEnd;
            uint tag=rdr.ReadUInt32();
            if(tag==0x54504C53){
                // Gaussian splats, 28 numbers each, one box of 12 triangles each.
                int clouds=Count(1,no);
                for(int i=0;i<clouds;i++){
                    var o=objects[Count(0,no-1)];int n=Count(1,1000000);
                    Check(o.mesh.nt==n*12&&o.splats==null&&stream.Length-stream.Position>=n*112L,"invalid splats");
                    o.splats=new float[n*28];
                    stream.ReadExactly(MemoryMarshal.AsBytes(o.splats.AsSpan()));
                    foreach(float v in o.splats)Check(float.IsFinite(v),"invalid splat");
                }
                tag=stream.Position<stream.Length?rdr.ReadUInt32():0;
            }
            if(tag==0x54535544){
                // Dust: size, corner, cell, tint, lean, then for each frame its
                // peak, the largest byte of each block of 8 cells and all cells.
                int sx=Count(8,1024),sy=Count(8,1024),sz=Count(8,1024);
                Check(sx%8==0&&sy%8==0&&sz%8==0&&(long)sx*sy*sz<=16_000_000,"invalid dust size");
                dust=new Dust{size=(sx,sy,sz),low=Vec(),cell=F(),tint=Vec(),lean=F(),frames=frames};
                Check(dust.cell>0&&MathF.Abs(dust.lean)<1&&V.Min(dust.tint,V.Zero)==V.Zero&&V.Max(dust.tint,V.One)==V.One,"invalid dust");
                long bytes=dust.Stride*frames;
                Check(bytes<=1_500_000_000&&stream.Length-stream.Position>=bytes,"truncated dust");
                dust.data=new byte[bytes];stream.ReadExactly(dust.data);
                for(int i=0;i<frames;i++){float top=dust.Peak(i);Check(float.IsFinite(top)&&top>=0,"invalid dust");}
                tag=stream.Position<stream.Length?rdr.ReadUInt32():0;
            }
            if(tag==0x53444C43){
                // Clouds: size, corner, cell, wind, thickness, reach of the
                // lobes, depth, haze, then the block tops and all cells.
                int sx=Count(8,1024),sy=Count(8,1024),sz=Count(8,1024);
                Check(int.IsPow2(sx)&&int.IsPow2(sz)&&sy%8==0&&(long)sx*sy*sz<=16_000_000,"invalid cloud size");
                heaps=new Heaps{size=(sx,sy,sz),low=Vec(),cell=F(),windX=F(),windZ=F(),thick=F(),edge=F(),deep=F(),haze=F()};
                Check(heaps.cell>0&&heaps.thick>0&&heaps.edge>0&&heaps.deep>0&&heaps.haze>=0,"invalid clouds");
                long cells=(long)sx*sy*sz,bytes=(cells/512+3)/4*4+cells;
                Check(stream.Length-stream.Position>=bytes,"truncated clouds");
                heaps.data=new byte[bytes];stream.ReadExactly(heaps.data);
                tag=stream.Position<stream.Length?rdr.ReadUInt32():0;
            }
            if(tag==0x4D46444D){
                // Deforming meshes (XPBD cloth & soft bodies): count, then per item (index, nv, frames*nv*3 floats).
                int cnt=Count(1,no);
                for(int i=0;i<cnt;i++){
                    var o=objects[Count(0,no-1)];int nv=Count(1,1_000_000);
                    Check(nv==o.mesh.nv&&!deforms.ContainsKey(o)&&objects.Count(q=>q.mesh==o.mesh)==1,"invalid or shared deforming mesh");
                    long nFloats=(long)frames*nv*3;
                    Check(nFloats<=200_000_000&&stream.Length-stream.Position>=nFloats*4L,"truncated deform stream");
                    var data=new float[nFloats];
                    stream.ReadExactly(MemoryMarshal.AsBytes(data.AsSpan()));
                    foreach(float v in data)Check(float.IsFinite(v),"nonfinite deform coordinate");
                    deforms.Add(o,new Deform(o,frames,data));
                }
                tag=stream.Position<stream.Length?rdr.ReadUInt32():0;
            }
            if(tag==0x454B4157){
                // Two-way shallow-water wake & wetness: seaObjIdx, n, nWet, cx, cz, span, eta[frames*n*n], wet tracks.
                int seaIdx=Count(0,no-1),wn=Count(16,256),nWet=Count(0,no);
                float wcx=F(),wcz=F(),wspan=F();
                Check(wspan>0&&float.IsFinite(wcx)&&float.IsFinite(wcz),"invalid wake domain");
                long nEta=(long)frames*wn*wn;
                Check(nEta<=200_000_000&&stream.Length-stream.Position>=nEta*4L,"truncated wake grid");
                var eta=new float[nEta];
                stream.ReadExactly(MemoryMarshal.AsBytes(eta.AsSpan()));
                foreach(float v in eta)Check(float.IsFinite(v),"nonfinite wake height");
                wakeData=(seaIdx,new WakeField(wn,wcx,wcz,wspan,frames,eta));
                for(int i=0;i<nWet;i++){
                    var o=objects[Count(0,no-1)];
                    Check(stream.Length-stream.Position>=frames*4L,"truncated wetness track");
                    var wt=new float[frames];
                    stream.ReadExactly(MemoryMarshal.AsBytes(wt.AsSpan()));
                    foreach(float v in wt)Check(float.IsFinite(v)&&v>=0&&v<=1,"invalid wetness");
                    wetTracks.Add((o,o.surface,wt));
                }
                tag=stream.Position<stream.Length?rdr.ReadUInt32():0;
            }
            Dictionary<int,int[]> shapes=null;
            if(tag==Folk.ShapeTag){shapes=Folk.ReadShapes(rdr,stream);tag=stream.Position<stream.Length?rdr.ReadUInt32():0;Check(tag==Folk.Tag,"shapes without people");}
            if(tag==Folk.Tag){
                folk=Folk.Read(rdr,stream,objects,frames,shapes);
                tag=stream.Position<stream.Length?rdr.ReadUInt32():0;
            }
            if(tag==Land.Tag){
                land=Land.Read(rdr,stream,objects);
                tag=stream.Position<stream.Length?rdr.ReadUInt32():0;
            }
            if(tag==0x31455645){
                // Weather: levels over time, turning beams, mist, rain, rough sea.
                int tracks=Count(0,4096);
                for(int i=0;i<tracks;i++){
                    int kind=Count(0,5),index=Count(0,kind==0?Math.Max(0,nl-1):kind is 1 or 5?no-1:0);
                    var level=new float[frames];
                    for(int j=0;j<frames;j++){level[j]=F();Check(level[j]>=0&&level[j]<=1e4f,"invalid level");}
                    fadeTracks.Add((kind,index,level));
                }
                int turning=Count(0,nl);
                for(int i=0;i<turning;i++)beams.Add((Count(0,nl-1),F(),F(),F(),F()));
                mist=Vec();rain=F();chop=F();foam=F();
                Check(rain>=0&&rain<=1&&chop>=0&&chop<=2&&foam>=0&&foam<=1,"invalid weather");
                tag=stream.Position<stream.Length?rdr.ReadUInt32():0;
            }
            if(tag==Lanterns.Tag){
                lanterns=Lanterns.Read(rdr,stream,objects,nl,frames);
                tag=stream.Position<stream.Length?rdr.ReadUInt32():0;
            }
            if(tag!=0){
            Check(tag is 0x31584645 or 0x32584645 or 0x33584645 or 0x34584645,"unknown surface trailer");
            for(int i=0;i<nl;i++){
                var a=Vec(); var b=Vec();
                bool sun=a==default && b==new V(0,0,-1);
                Check(sun||(a==default && b==default)||V.Cross(a,b).LengthSquared()>1e-20f,"invalid light axes");
                moment.lights[i]=moment.lights[i] with { across=a, vertical=b, beam=sun?-1:0 };
            }
            foreach(var o in objects){
                float finish=F(),glass=F(),coat=F();
                Check((((finish>=0 && finish<=4 || finish>=7 && finish<=16 || finish==17 && land?.Holds(o)==true || finish>=21 && finish<=23) && finish==MathF.Floor(finish))||(finish>=5 && finish<=6)) &&
                      glass>=1 && glass<=3 && (finish==13?coat>=.001f&&coat<=100:finish==14?coat>=0&&coat<=2000:coat>=1&&coat<=3),"invalid layered surface");
                // The general surface trailer describes the placeholder that was
                // present while building the scene. The actor has its own skin,
                // iris and strand finishes. Never replace those with the last prop.
                if(folk?.things.Contains(o)==true)continue;
                o.finish.W=finish;
                if(finish>=5 && finish<=6){o.tint=glass;o.seed=(uint)MathF.Round(coat*100000f);}
                if(finish is 13 or 14 or 16 or 21 or 22 or 23){o.tint=glass;o.seed=(uint)MathF.Round(coat*100000f);}
            }
            if(tag>=0x32584645) {
                int patches=Count(tag==0x32584645?1:0,Math.Min(64,no)),terms=0;
                for(int n=0;n<patches;n++) {
                    var item=objects[Count(0,no-1)];var m=item.mesh;
                    int count=Count(1,32);
                    terms=checked(terms+count*m.nv);
                    Check(terms<=12000000 && objects.Count(q=>q.mesh==m)==1,"invalid or shared water grid");
                    var phase=new Vector2[m.nv*count];var k=new Vector2[count];var speed=new float[count];var height=new float[count];
                    for(int j=0;j<count;j++){
                        float amp=height[j]=F(); k[j]=new(F(),F()); float offset=F(); speed[j]=F();
                        Check(amp>=0 && amp<=1000 && k[j].Length()<70000 && speed[j]>=0 && speed[j]<=3000,"invalid wave");
                        for(int i=0;i<m.nv;i++){
                            var p=m.v[i].p;
                            float arg=k[j].X*p.X+k[j].Y*p.Z+offset;
                            Check(float.IsFinite(arg),"invalid wave phase");
                            var (s,c)=MathF.SinCos(arg);
                            phase[i*count+j]=new(amp*s,amp*c);
                        }
                    }
                    seas.Add(item,new Sea(item,speed,phase,k,height));
                }
            }
            if(tag>=0x33584645){
                int levels=Count(tag==0x33584645?1:0,Math.Min(32,no));
                const int words=(4*512*512-1)/3;
                Check(stream.Length-stream.Position==4L*(levels*(1+words)+no)+(tag==0x34584645?8+2048*512*6:0),"truncated material data");
                for(int i=0;i<levels;i++){
                    float span=F();
                    Check(span>=.0005f&&span<=1000,"invalid material scale");
                    uint[] map=new uint[words];
                    stream.ReadExactly(MemoryMarshal.AsBytes(map.AsSpan()));
                    stocks.Add((span,map));
                }
                foreach(var o in objects){
                    int slot=Count(0,64+levels);
                    if(slot>=64){
                        Check(slot>64 && o.finish.W==7,"invalid waterline binding");
                        slot-=64;o.seed=0x40000000u;
                    }
                    Check(slot<=levels,"invalid material slot");
                    if(slot==0||folk?.things.Contains(o)==true)continue;
                    Check(o.finish.W is <=4 or 7 or 8 or 10 or 11 or 12 or 15 && !seas.ContainsKey(o),"invalid material target");
                    bindings.Add((o,slot-1));
                }
            }
            if(tag==0x34584645){
                rotation=F();gain=F();
                Check(Math.Abs(rotation)<=1 && gain>0 && gain<=1000,"invalid horizon");
                horizon=new Half[2048*512*3];
                stream.ReadExactly(MemoryMarshal.AsBytes(horizon.AsSpan()));
                foreach(var channel in horizon)Check(Half.IsFinite(channel),"invalid horizon sample");
            }
            }
            Check(stream.Position==stream.Length,"unexpected surface data");
            stream.Position=start;
        }
        Check(nl<=24||lanterns!=null,"more than 24 lamps need their own block");
        lanterns?.Lamps(moment);
        int first=int.Parse(opt("start","0")), last=int.Parse(opt("end",frames.ToString()));
        int spp=int.Parse(opt("spp",packetSpp.ToString()));
        Check(spp>=1 && spp<=4096 && first>=0 && first<last && last<=frames,"invalid frame range or samples");
        var selected=has("picks") ? opt("picks","").Split(',').Select(int.Parse).Distinct().ToArray() : Enumerable.Range(first,last-first).ToArray();
        Check(selected.Length>0 && selected.All(f=>f>=first && f<last),"invalid picks");
        float shutter=float.Parse(opt("shutter","0"))/360;
        int samples=int.Parse(opt("samples","1"));
        Check(shutter>=0 && shutter<=1 && samples>=1 && samples<=32 && spp%samples==0,"invalid shutter settings");
        if(shutter==0)samples=1;
        var dir = opt("out","film/out/frames");
        Directory.CreateDirectory(dir);
        var r = room?.Renderer() ?? new Renderer();
        r.things=objects;r.denoise=!has("raw");r.deep=has("deep");
        r.F = new FrameData { seed=137, set=3, keyDir=V.UnitY, skyLow=env, skyHigh=env,
            exposure=exposure, bloom=bloom, bounces=depth, fogHeight=4 };
        r.F.vignette=float.Parse(opt("vignette","0"));
        r.F.grain=float.Parse(opt("grain","0"));
        // The studio kernel uses the final two frame slots for lens glare.
        r.F.bend=float.Parse(opt("starburst","1"));
        float rotationDegrees=float.Parse(opt("rotation","12"));
        Check(r.F.bend>=0 && r.F.bend<=3 && MathF.Abs(rotationDegrees)<=360,"invalid aperture diffraction");
        r.F.clay=rotationDegrees*(MathF.PI/180);
        Check(r.F.vignette>=0 && r.F.vignette<=1 && r.F.grain>=0 && r.F.grain<=1,"invalid lens or grain strength");
        r.F.wet=float.Parse(opt("wear","0"));
        Check(r.F.wet>=0 && r.F.wet<=1, "wear must be in 0..1");
        r.F.stainOn=float.Parse(opt("detail","0"));
        Check(r.F.stainOn>=0 && r.F.stainOn<=2, "detail must be in 0..2");
        string[] looks=has("styles")?opt("styles","").Split(',',StringSplitOptions.RemoveEmptyEntries):[];
        foreach(string look in looks){Check(Array.IndexOf(Renderer.Styles,look)>0,"Unknown style "+look);Directory.CreateDirectory(Path.Combine(opt("out","."),look));}
        if(has("style")){
            r.style=Array.IndexOf(Renderer.Styles,opt("style",""));
            Check(r.style>0,"Unknown style. Try "+string.Join(", ",Renderer.Styles.Skip(1)));
            r.styleMuch=float.Parse(opt("style-much","1"));r.styleBold=float.Parse(opt("line","1"));r.styleSize=float.Parse(opt("stroke","1"));r.boil=int.Parse(opt("boil","0"));
            Check(r.styleMuch is >=0 and <=2 && r.styleBold is >=0 and <=3.9f && r.styleSize is >=.25f and <=3.9f && r.boil is >=0 and <=48,"Invalid style numbers");
        }
        if(has("contrast")){
            float slope=float.Parse(opt("contrast","1.24"));
            float saturation=float.Parse(opt("saturation","0.96"));
            float balance=float.Parse(opt("warmth","0"));
            Check(slope>=.6f && slope<=1.8f && saturation>=0 && saturation<=2 && Math.Abs(balance)<=1,
                "invalid display settings");
            r.F.boxA=new V(slope,saturation,balance);
        }
        if(has("haze")){
            float density=float.Parse(opt("haze","0"));
            Check(density>=0 && density<=1, "haze must be in 0..1 per metre");
            r.F.fog=density;
            r.F.fogCol=new V(.048f,.088f,.148f);
        }
        Upload(r,objects.Where(o=>!seas.ContainsKey(o)&&!deforms.ContainsKey(o)&&folk?.things.Contains(o)!=true).ToList());
        if(horizon!=null){
            r.SetHorizon(horizon);
            r.F.boxB=new V(rotation,gain,chop>0?2:1);
        }
        foreach(var o in objects)if(o.splats!=null){
            o.textureAddress=r.g.Upload<float>(o.splats).addr;r.F.nSplat++;
        }
        if(stocks.Count>0){
            var maps=stocks.Select(tile=>r.g.Upload<uint>(tile.samples)).ToArray();
            foreach(var (o,slot) in bindings){
                o.textureAddress=maps[slot].addr;
                o.tint=stocks[slot].span;
                o.seed|=0x80000000u;
            }
        }
        land?.Upload(r);
        if(mist.X>=0)r.F.fogCol=mist;
        Action<float> weather=null;
        if(fadeTracks.Count+beams.Count>0||rain>0){
            var lamps=moment.lights.ToArray();
            var glow=objects.Select(o=>o.finish.Z).ToArray();
            weather=t=>{
                float at=Math.Clamp(t*fps,0,frames-1);int a=(int)at,b=Math.Min(a+1,frames-1);
                float sky=1,wet=1,open=1;
                for(int i=0;i<lamps.Length;i++)moment.lights[i]=lamps[i];
                foreach(var (kind,index,level) in fadeTracks){
                    float x=level[a]+(level[b]-level[a])*(at-a);
                    if(kind==0)moment.lights[index]=lamps[index] with {c=lamps[index].c*x};
                    else if(kind is 1 or 5){objects[index].finish.Z=glow[index]*x;objects[index].hidden=kind==5&&x<=0;}
                    else if(kind==2)sky=x;else if(kind==3)wet=x;else open=x;
                }
                foreach(var (light,heading,rate,pitch,width) in beams){
                    float yaw=(heading+rate*t)*MathF.PI/180,up=pitch*MathF.PI/180;
                    moment.lights[light]=moment.lights[light] with {
                        across=new(MathF.Sin(yaw)*MathF.Cos(up),MathF.Sin(up),-MathF.Cos(yaw)*MathF.Cos(up)),
                        vertical=default,beam=MathF.Cos(width*MathF.PI/180)};
                }
                r.F.skyLow=r.F.skyHigh=env*sky;
                if(mist.X>=0)r.F.fogCol=mist*sky;
                r.F.exposure=exposure*open;
                r.F.rain=rain*wet;
                r.F.keySoft=samples==1?.01f:shutter/(fps*samples);
            };
            r.UpdateWater=weather;
        }
        if(seas.Count>0){
            // Store wave animation on the actual mesh so still pools stay still.
            foreach(var o in seas.Keys)if(o.finish.W==9)o.seed|=0x20000000u;
            // Bound wet sheets in local space once. Transform just eight
            // corners per shutter sample, including nonuniform scales.
            var bounds=new Dictionary<Mesh,V[]>();
            var wet=objects.Where(o=>o.finish.W==7 && (o.seed&0x40000000u)!=0).ToArray();
            foreach(var m in wet.Select(o=>o.mesh).Distinct()){
                V lo=new(float.MaxValue),hi=new(float.MinValue);
                for(int j=0;j<m.nv;j++){
                    lo=V.Min(lo,m.v[j].p);
                    hi=V.Max(hi,m.v[j].p);
                }
                var corners=bounds[m]=new V[8];
                for(int j=0;j<8;j++)corners[j]=new((j&1)==0?lo.X:hi.X,(j&2)==0?lo.Y:hi.Y,(j&4)==0?lo.Z:hi.Z);
            }
            r.UpdateWater=t=>{
                weather?.Invoke(t);
                // The packet shader uses the two legacy key light vectors
                // as an expanded contact volume. An empty volume skips all rays.
                V lo=new(float.MaxValue),hi=new(float.MinValue);
                foreach(var o in wet)foreach(var corner in bounds[o.mesh]){
                    V p=V.Transform(corner,o.m);
                    lo=V.Min(lo,p);
                    hi=V.Max(hi,p);
                }
                r.F.keyDir=lo-new V(.085f);
                r.F.keyCol=hi+new V(.085f);
                foreach(var ocean in seas.Values)ocean.Update(r,t,chop,foam,fps);
            };
        }
        if(wakeData.field!=null&&seas.TryGetValue(objects[wakeData.seaIdx],out var targetSea)){
            targetSea.wake=wakeData.field;
            if(wetTracks.Count>0){
                var before=r.UpdateWater;
                r.UpdateWater=t=>{
                    before?.Invoke(t);
                    float at=Math.Clamp(t*fps,0,frames-1);int a=(int)at,b=Math.Min(a+1,frames-1);float f=at-a;
                    foreach(var (item,orig,wt) in wetTracks){
                        float w=wt[a]+(wt[b]-wt[a])*f;
                        float dark=1f-0.35f*w;
                        item.surface=new Vector4(orig.X*dark,orig.Y*dark,orig.Z*dark,orig.W+(0.12f-orig.W)*(0.75f*w));
                    }
                };
            }
        }
        if(dust!=null){
            var before=r.UpdateWater;
            dust.Upload(r);
            r.UpdateWater=t=>{before?.Invoke(t);dust.At(r,t*fps);};
        }
        if(heaps!=null){
            var before=r.UpdateWater;
            heaps.Upload(r);
            r.UpdateWater=t=>{before?.Invoke(t);heaps.At(t);};
        }
        if(lanterns!=null){
            var before=r.UpdateWater;
            lanterns.Upload(r);
            r.UpdateWater=t=>{before?.Invoke(t);lanterns.Update(r,moment,t*fps);};
        }
        if(deforms.Count>0){
            var before=r.UpdateWater;
            var list=deforms.Values.ToArray();
            r.UpdateWater=t=>{before?.Invoke(t);float at=t*fps;foreach(var df in list)df.Update(r,at);};
        }
        if(folk!=null){
            var before=r.UpdateWater;
            folk.Upload(r);
            var spots=objects.Select((o,i)=>(o,i)).Where(k=>folk.things.Contains(k.o)).ToDictionary(k=>k.o,k=>k.i);
            var known=new Dictionary<(int,int),Matrix4x4>();
            folk.place=(f,t)=>{
                f=Math.Clamp(f,0,frames-1);int j=spots[t];
                if(!known.TryGetValue((f,j),out var m)){
                    stream.Position=start+stride*f+4*9+4L*12*j;
                    known[(f,j)]=m=new Matrix4x4(F(),F(),F(),0,F(),F(),F(),0,F(),F(),F(),0,F(),F(),F(),1);
                }
                return m;
            };
            r.UpdateWater=t=>{before?.Invoke(t);folk.Update(r,Math.Clamp(t*fps,0,frames-1));};
            if(has("clothes")){foreach(int f in selected)foreach(var a in folk.actors)Console.WriteLine("clothes "+a.Clothes(r,f));return;}
            if(has("stretch")){foreach(int f in selected)foreach(var a in folk.actors)Console.WriteLine("stretch "+a.Stretch(r,f));return;}
            if(has("hair")){Console.WriteLine("hair "+folk.Measure(selected,opt("hair",""),r));return;}
        }
        var cache=new Dictionary<int,(Shot shot,Matrix4x4[] poses)>();
        (Shot shot,Matrix4x4[] poses) At(int frame) {
            if(cache.TryGetValue(frame,out var existing)) return existing;
            stream.Position=start+stride*frame;
            var eye=Vec(); var target=Vec();
            float fovY=F();
            float fovX=360/MathF.PI*MathF.Atan(MathF.Tan(fovY*MathF.PI/360)*w/h);
            var shot=new Shot(eye,target,fovX) { focus=F(), aperture=F() };
            var poses=new Matrix4x4[no];
            for(int j=0;j<no;j++)poses[j]=new Matrix4x4(F(),F(),F(),0,F(),F(),F(),0,F(),F(),F(),0,F(),F(),F(),1);
            if(samples>1) cache[frame]=(shot,poses);
            return (shot,poses);
        }
        // A locked exposure can reuse the final image only if every shutter
        // sample is identical. Preserve animated grain and skip sparse probes.
        bool canHold=seas.Count==0 && folk==null && deforms.Count==0 && wakeData.field==null && dust==null && heaps==null && lanterns==null && weather==null && r.F.grain==0 && !has("profile") && !has("picks");
        Shot[] lastViews=null;
        Moment[] lastMoments=null;
        byte[] lastPixels=null;
        int held=0;
        bool Identical(Shot[] views,Moment[] times){
            if(lastPixels==null)return false;
            for(int i=0;i<views.Length;i++){
                var a=lastViews[i]; var b=views[i];
                if(a.cam!=b.cam||a.look!=b.look||a.fov!=b.fov||a.focus!=b.focus||a.aperture!=b.aperture)return false;
                if(!lastMoments[i].transforms.AsSpan().SequenceEqual(times[i].transforms))return false;
            }
            return true;
        }
        // A picture is the mean of several moments while the shutter is open. own: a point of
        // view that is not the film's, for somebody who looks around in an editor.
        (Shot[] views,Moment[] times) Open(int f,Shot? own=null) {
            (Shot,Matrix4x4[]) Same(int k){var (c,p)=At(k);return (own is Shot o?o:c,p);}
            var (cam,now)=At(f);
            if(own is Shot free)cam=free;
            var views=new Shot[samples];
            var times=new Moment[samples];
            var prev=samples>1 && f>0?Same(f-1):(cam,now);
            var next=samples>1 && f<frames-1?Same(f+1):(cam,now);
            for(int i=0;i<samples;i++){
                float delta=((i+.5f)/samples-.5f)*shutter, u=MathF.Abs(delta);
                var (other,poses)=delta<0?prev:next;
                float Blend(float a,float b)=>a+(b-a)*u;
                views[i]=new Shot(V.Lerp(cam.cam,other.cam,u),V.Lerp(cam.look,other.look,u),Blend(cam.fov,other.fov)) {
                    focus=Blend(cam.focus,other.focus),aperture=Blend(cam.aperture,other.aperture)
                };
                var world=u==0?now:new Matrix4x4[no];
                if(u!=0)for(int j=0;j<no;j++){
                    // Teleported or newly emitted particles have no intermediate pose.
                    float distance=V.DistanceSquared(now[j].Translation,poses[j].Translation);
                    world[j]=distance>1f ? now[j] : Interpolate(now[j],poses[j],u);
                }
                times[i]=new Moment { time=(f+delta)/fps, lights=moment.lights, transforms=world };
            }
            return (views,times);
        }
        if(room!=null){
            // The renderer stays open beside an editor and draws one picture for each line that asks.
            // What somebody holds in the hand there is drawn as the hand has it, before the film is
            // built anew: things elsewhere, other colours, lamps, sky and exposure.
            room.Loaded(no,frames);
            var lumps=new Dictionary<Thing,Lump>();var lampsInHand=new Dictionary<int,Light>();float[] air=null;var weatherOfFilm=r.UpdateWater;
            r.UpdateWater=t=>{
                weatherOfFilm?.Invoke(t);
                foreach(var (i,l) in lampsInHand)moment.lights[i]=l;
                if(air!=null){r.F.skyLow=r.F.skyHigh=new V(air[0],air[1],air[2]);r.F.exposure=air[3];r.F.bloom=air[4];}
            };
            while(room.Listen() is string line){
                int id=-1;
                var lampsBefore=moment.lights.ToArray();var coatsBefore=new List<(Thing o,Vector4 surface,Vector4 finish)>();
                var airBefore=(r.F.skyLow,r.F.skyHigh,r.F.exposure,r.F.bloom);
                try {
                    using var asked=System.Text.Json.JsonDocument.Parse(line);var q=asked.RootElement;
                    int Whole(string name,int least,int most)=>Math.Clamp(q.GetProperty(name).GetInt32(),least,most);
                    IEnumerable<float[]> Rows(string name,int length,int most){
                        if(!q.TryGetProperty(name,out var list)||list.ValueKind!=System.Text.Json.JsonValueKind.Array)yield break;
                        foreach(var item in list.EnumerateArray()){
                            var n=item.EnumerateArray().Select(x=>x.GetSingle()).ToArray();
                            Check(n.Length==length&&n.All(float.IsFinite)&&n[0]>=0&&n[0]<most,"invalid "+name);yield return n;
                        }
                    }
                    id=q.GetProperty("id").GetInt32();int f=Whole("frame",0,frames-1);
                    if(q.TryGetProperty("bones",out var whose)){Check(folk!=null,"this film has no people");room.Say(id,0,0,System.Text.Encoding.UTF8.GetBytes(folk.Bones(whose.GetInt32(),f)));continue;}
                    var bends=new List<(int,string,V)>();
                    if(q.TryGetProperty("bend",out var bent))foreach(var one in bent.EnumerateArray()){var by=new V(one[2].GetSingle(),one[3].GetSingle(),one[4].GetSingle());Check(float.IsFinite(by.X+by.Y+by.Z),"invalid bend");bends.Add((one[0].GetInt32(),one[1].GetString(),by));}
                    folk?.Hold(bends);
                    w=Whole("width",16,8192)/2*2;h=Whole("height",16,8192)/2*2;samples=Whole("samples",1,32);spp=Math.Max(samples,Whole("spp",1,4096)/samples*samples);shutter=samples>1?Math.Clamp(q.GetProperty("shutter").GetSingle(),0,360)/360:0;
                    cache.Clear();Shot? own=null;
                    foreach(var n in Rows("eye",10,1))own=new Shot(new V(n[1],n[2],n[3]),new V(n[4],n[5],n[6]),360/MathF.PI*MathF.Atan(MathF.Tan(n[7]*MathF.PI/360)*w/h)){focus=n[8],aperture=n[9]};
                    foreach(var n in Rows("light",14,moment.lights.Count)){int i=(int)n[0];lampsInHand[i]=moment.lights[i] with {p=new(n[1],n[2],n[3]),r=n[4],c=new(n[5],n[6],n[7]),across=new(n[8],n[9],n[10]),vertical=new(n[11],n[12],n[13])};}
                    foreach(var n in Rows("paint",8,no)){var o=objects[(int)n[0]];coatsBefore.Add((o,o.surface,o.finish));o.surface=new(n[1],n[2],n[3],n[4]);o.finish=new(n[5],n[6],n[7],o.finish.W);}
                    foreach(var n in Rows("air",6,1))air=n[1..];
                    // What a brush has pressed stays pressed until another film is read.
                    foreach(var rows in Rows("clay",5,no).GroupBy(n=>(int)n[0])){var o=objects[rows.Key];if(folk?.Press(o,[..rows])==true)continue;Check(!seas.ContainsKey(o)&&!deforms.ContainsKey(o)&&folk?.things.Contains(o)!=true&&o.splats==null,"this thing cannot be pressed");if(!lumps.TryGetValue(o,out var lump))lumps[o]=lump=new Lump(r,o);lump.Press(r,[..rows]);}
                    if(q.TryGetProperty("mould",out var moulds))foreach(var one in moulds.EnumerateArray()){Check(folk!=null,"this film has no people");folk.Press(one[0].GetInt32(),one[1].GetString());}
                    folk?.Show(q.TryGetProperty("rest",out var still)&&still.GetInt32()!=0,q.TryGetProperty("hair",out var hairy)&&hairy.GetInt32()==0,q.TryGetProperty("stiff",out var stiff)&&stiff.GetInt32()!=0);
                    var (views,times)=Open(f,own);
                    var moved=Rows("move",13,no).Select(n=>((int)n[0],new Matrix4x4(n[1],n[2],n[3],0,n[4],n[5],n[6],0,n[7],n[8],n[9],0,n[10],n[11],n[12],1))).ToArray();
                    if(moved.Length>0){
                        var copies=new Dictionary<Matrix4x4[],Matrix4x4[]>();
                        foreach(var each in times){
                            if(!copies.TryGetValue(each.transforms,out var all)){all=(Matrix4x4[])each.transforms.Clone();foreach(var (j,m) in moved)all[j]=m;copies[each.transforms]=all;}
                            each.transforms=all;
                        }
                    }
                    if(r.Draw(times,views,w,h,spp,r.F.grain==0?0:f) is byte[] drawn)room.Say(id,w,h,drawn);else room.Old(id);
                } catch(Exception e) when(e is InvalidDataException or KeyNotFoundException or InvalidOperationException or FormatException or System.Text.Json.JsonException) {
                    room.Fail(id,e.Message);
                }
                lampsInHand.Clear();air=null;for(int i=0;i<lampsBefore.Length;i++)moment.lights[i]=lampsBefore[i];
                foreach(var (o,surface,finish) in Enumerable.Reverse(coatsBefore)){o.surface=surface;o.finish=finish;}
                (r.F.skyLow,r.F.skyHigh,r.F.exposure,r.F.bloom)=airBefore;
            }
            return;
        }
        double draw=0;
        var samplesMs=has("profile") ? new List<double>() : null;
        double prepareSeconds=clock.Elapsed.TotalSeconds;
        double lastFrame=prepareSeconds;
        // Bound the queue by memory as well as by core count. Only the main thread touches Vulkan.
        int slots=Math.Clamp(48_000_000/(w*h*12),1,Math.Min(3,Environment.ProcessorCount));
        var writers=new Queue<Task>();
        try {
        foreach(int f in selected) {
            if(cache.Count>0) foreach(var past in cache.Keys.ToArray()) if(Math.Abs(past-f)>1) cache.Remove(past);
            var (views,times)=Open(f);
            double t = clock.Elapsed.TotalSeconds;
            bool reuse=canHold && Identical(views,times);
            var rgba = reuse ? lastPixels : r.Draw(times,views,w,h,spp,r.F.grain==0?0:f);
            if(reuse)held++;
            if(canHold){lastViews=views;lastMoments=times;lastPixels=rgba;}
            draw += clock.Elapsed.TotalSeconds - t;
            string dest=Path.Combine(dir,$"{f:D6}");
            if (writers.Count>=slots) writers.Dequeue().GetAwaiter().GetResult();
            // Masters: 16 bits for each colour, or the open light itself as OpenEXR.
            if(has("exr")){var light=r.Radiance(spp);writers.Enqueue(Task.Run(()=>Renderer.Exr(dest+".exr",light,w,h)));}
            else if(r.deep)writers.Enqueue(Task.Run(()=>Renderer.Png16(dest+".png",rgba,w,h)));
            else writers.Enqueue(Task.Run(()=>Renderer.Png(dest+".png",rgba,w,h,fast:true)));
            // The same moment in other looks, each in a folder of its own. Only the last step differs.
            foreach(string look in looks) {
                var drawn=r.Again(Array.IndexOf(Renderer.Styles,look),spp,f);string to=Path.Combine(dir,look,$"{f:D6}.png");
                if (writers.Count>=slots) writers.Dequeue().GetAwaiter().GetResult();
                writers.Enqueue(Task.Run(()=>Renderer.Png(to,drawn,w,h,fast:true)));
            }
            if(samplesMs!=null) {
                double elapsed=clock.Elapsed.TotalSeconds;
                samplesMs.Add(1000*(elapsed-lastFrame));
                lastFrame=elapsed;
            }
            if (has("linear")) {
                var pixels = r.Radiance(spp);
                for (int j=0;j<pixels.Length;j++) pixels[j].W=1;
                using var raw=File.Create(dest+".rgba32f");
                raw.Write(MemoryMarshal.AsBytes(pixels.AsSpan()));
            }
        }
        } finally { Task.WaitAll(writers.ToArray()); }
        if(samplesMs!=null) {
            var profile=new {device=r.g.Name,prepareSeconds,samplesMs,drawSeconds=draw,rendererSeconds=clock.Elapsed.TotalSeconds};
            File.WriteAllText(opt("profile",""),System.Text.Json.JsonSerializer.Serialize(profile));
            return;
        }
        Console.WriteLine($"EIDOLON {r.g.Name} | {w}x{h} {spp} spp | {no} instances | {selected.Length} frames ({held} held) | draw {draw:F3}s total {clock.Elapsed.TotalSeconds:F3}s");
    }
}

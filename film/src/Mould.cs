// People and things whose shape was changed by hand or by number. The film builder works out
// where every point lies at rest (film/tools/studio/form.js and sculpt.js). Here the model takes
// those places over, before its skeleton moves it: skin, eyes, lids, joints, clothes and the body
// that the clothes feel. The same lines run when a film is read and while a brush moves beside an
// open renderer, so both give the same picture.
using System.Numerics;
using System.Runtime.InteropServices;
using V = System.Numerics.Vector3;
using Q = System.Numerics.Quaternion;
namespace EidolonFilm;

/// A surface that knows which triangles lie around each place, so that only the normals that
/// changed are worked out again. Points on one spot are one place, or a seam would show.
sealed class Hide {
    readonly int[] of, first, tri, members, start;
    readonly V[][] at, normal;            // for each part: places and normals
    readonly int[] from, part;
    readonly V[][] own;                   // the normals the model came with
    readonly V[] before;                  // what the net alone said then
    readonly (int part,int a,int b,int c)[] corners;
    readonly int[] seen;int turn;
    public Hide(V[][] places,V[][] normals,uint[][] index,int[] triangles) {
        at=places;normal=normals;own=normals.Select(n=>(V[])n.Clone()).ToArray();int all=places.Sum(p=>p.Length);
        from=new int[places.Length];part=new int[all];of=new int[all];var known=new Dictionary<V,int>(all);int o=0;
        for(int k=0;k<places.Length;k++){from[k]=o;foreach(V p in places[k]){part[o]=k;if(!known.TryGetValue(p,out int g))known[p]=g=known.Count;of[o++]=g;}}
        int n=known.Count,nt=triangles.Sum();corners=new (int,int,int,int)[nt];int t=0;
        first=new int[n+1];start=new int[n+1];
        for(int k=0;k<index.Length;k++)for(int i=0;i<triangles[k];i++){var q=corners[t++]=(k,(int)index[k][3*i],(int)index[k][3*i+1],(int)index[k][3*i+2]);first[of[from[k]+q.a]+1]++;first[of[from[k]+q.b]+1]++;first[of[from[k]+q.c]+1]++;}
        foreach(int g in of)start[g+1]++;
        for(int i=0;i<n;i++){first[i+1]+=first[i];start[i+1]+=start[i];}
        tri=new int[first[n]];members=new int[all];var a=(int[])first.Clone();var b=(int[])start.Clone();
        for(int i=0;i<nt;i++){var (k,x,y,z)=corners[i];tri[a[of[from[k]+x]]++]=i;tri[a[of[from[k]+y]]++]=i;tri[a[of[from[k]+z]]++]=i;}
        for(int i=0;i<all;i++)members[b[of[i]]++]=i;
        before=new V[n];seen=new int[n];Parallel.For(0,n,g=>before[g]=Face(g));
    }
    V Face(int g) {
        V sum=default;
        for(int k=first[g];k<first[g+1];k++){var (p,a,b,c)=corners[tri[k]];var x=at[p];sum+=V.Cross(x[b]-x[a],x[c]-x[a]);}
        float l=sum.Length();return l>1e-20f?sum/l:default;
    }
    /// New normals around the points that moved. They keep what they said beyond the net itself,
    /// such as the relief of veins, and a sharp edge stays sharp.
    public void Turn(List<(int part,int point)> moved) {
        turn++;var todo=new List<int>();
        void Add(int g){if(seen[g]!=turn){seen[g]=turn;todo.Add(g);}}
        foreach(var (p,i) in moved){int g=of[from[p]+i];for(int k=first[g];k<first[g+1];k++){var (q,a,b,c)=corners[tri[k]];Add(of[from[q]+a]);Add(of[from[q]+b]);Add(of[from[q]+c]);}}
        Set(todo);
    }
    public void Turn()=>Set([..Enumerable.Range(0,before.Length)]);
    void Set(List<int> todo)=>Parallel.For(0,(todo.Count+511)/512,block=>{
        for(int q=512*block;q<Math.Min(todo.Count,512*block+512);q++){
            int g=todo[q];V now=Face(g),was=before[g];
            for(int k=start[g];k<start[g+1];k++){
                int i=members[k],p=part[i],j=i-from[p];V n=own[p][j];
                if(now!=was){n+=now-was;float l=n.Length();n=l>1e-9f?n/l:now;}
                normal[p][j]=n;
            }
        }
    });
}

public sealed partial class GltfAsset {
    Hide hide;int[] bare;
    float standing0,lift0,height0;V[] bones0;Dictionary<GltfChannel,float[]> moves0;float flank0;V[] under0;
    /// Takes over a row of 32-bit words as form.js writes it. Says which parts moved.
    public HashSet<int> Press(ReadOnlySpan<int> w,bool first=false) {
        var touched=new HashSet<int>();int at=0;
        static void Check(bool ok,string reason){if(!ok)throw new InvalidDataException("EID1: "+reason);}
        int Take(ReadOnlySpan<int> w,int least,int most){Check(at<w.Length,"truncated shape");int n=w[at++];Check(n>=least&&n<=most,$"shape value {n} outside {least}..{most}");return n;}
        V[] Places(ReadOnlySpan<int> w,int n){Check(w.Length-at>=3L*n,"truncated shape");var a=MemoryMarshal.Cast<int,V>(w.Slice(at,3*n)).ToArray();at+=3*n;foreach(V p in a)Check(float.IsFinite(p.X+p.Y+p.Z)&&p.LengthSquared()<1e8f,"invalid place");return a;}
        int[] Row(ReadOnlySpan<int> w,int n){Check(w.Length-at>=n,"truncated shape");var a=w.Slice(at,n).ToArray();at+=n;return a;}
        // First the finer nets, then the places: normals compare the surface with what it was.
        var surfaces=new List<(int part,int[] ids,V[] at)>();var garments=new List<(int part,V[] at,float[] flat)>();var lids=new List<(int part,int shape,int[] ids,V[] way)>();V[] bones=null,below=null;
        for(int kind;(kind=Take(w,0,5))!=0;) {
            if(kind==1) {
                int i=Take(w,0,parts.Count-1),more=Take(w,0,4_000_000);var p=parts[i];Check(p.skinned&&p.restPos!=null,"this part has no place at rest");
                var pairs=Row(w,2*more);int nt=Take(w,0,24_000_000);var ix=Row(w,nt);
                if(more>0){Check(first&&nt%3==0&&nt>0,"a finer net needs the film anew");Grow(p,pairs,ix);}
                int n=Take(w,-1,p.restPos.Length);int[] ids=n<0?null:Row(w,n);var places=Places(w,n<0?p.restPos.Length:n);
                if(ids!=null)foreach(int k in ids)Check((uint)k<(uint)p.restPos.Length,"shape names a point that is not there");
                surfaces.Add((i,ids,places));
            } else if(kind==2) {
                int i=Take(w,0,parts.Count-1),n=Take(w,1,1_000_000);var net=nets.Find(k=>k.part==i);Check(net!=null&&net.points.restPos.Length==n,"this garment hangs on another net");
                var places=Places(w,n);int m=Take(w,0,12_000_000);Check(m==2*net.flat.Length,"this garment has another pattern");garments.Add((i,places,MemoryMarshal.Cast<int,float>(Row(w,m)).ToArray()));
            } else if(kind==3){int n=Take(w,1,4_000_000);Check(under!=null&&under.restPos.Length==n,"this model has another body");below=Places(w,n);}
            else if(kind==4){int n=Take(w,1,4096);Check(skins.Count>0&&skins[0].joints.Length==n,"this model has other joints");bones=Places(w,n);}
            else {
                int i=Take(w,0,parts.Count-1),s=Take(w,0,1023),n=Take(w,0,parts[i].restPos?.Length??0);var ids=Row(w,n);var way=Places(w,n);Check(parts[i].morphPos!=null&&s<parts[i].morphPos.Length,"this model has other face shapes");
                foreach(int k in ids)Check((uint)k<(uint)parts[i].restPos.Length,"shape names a point that is not there");lids.Add((i,s,ids,way));
            }
        }
        Check(at==w.Length,"unexpected shape data");
        if(hide==null&&surfaces.Any(s=>parts[s.part].flesh)){bare=[..Enumerable.Range(0,parts.Count).Where(i=>parts[i].flesh&&parts[i].restPos!=null)];hide=new Hide([..bare.Select(i=>parts[i].restPos)],[..bare.Select(i=>parts[i].restNorm)],[..bare.Select(i=>parts[i].mesh.ix)],[..bare.Select(i=>parts[i].mesh.nt)]);}
        var moved=new List<(int,int)>();bool whole=false;
        foreach(var (i,ids,places) in surfaces) {
            var p=parts[i];touched.Add(i);int k=p.flesh?Array.IndexOf(bare,i):-1;
            // Hair was grown on the shape that the film had. It is carried from there.
            if(!first)p.grown??=(V[])p.restPos.Clone();
            if(ids==null){places.CopyTo(p.restPos,0);whole|=k>=0;}
            else for(int j=0;j<ids.Length;j++){p.restPos[ids[j]]=places[j];if(k>=0)moved.Add((k,ids[j]));}
        }
        if(whole)hide.Turn();else if(moved.Count>0)hide.Turn(moved);
        // A pressed part beside the one that was touched shares its edge.
        if(moved.Count>0||whole)foreach(int i in bare)touched.Add(i);
        foreach(var (i,places,flat) in garments) {
            var net=nets.Find(k=>k.part==i);net.loaded??=first?null:(V[])net.points.restPos.Clone();net.points.restPos=places;net.points.restNorm=Outward(places,net.tri);
            for(int k=0;k<net.flat.Length;k++)net.flat[k]=new(flat[2*k],flat[2*k+1]);touched.Add(i);
        }
        foreach(var (i,s,ids,way) in lids){var d=new V[parts[i].restPos.Length];for(int k=0;k<ids.Length;k++)d[ids[k]]=way[k];parts[i].morphPos[s]=d;if(parts[i].morphNorm!=null)parts[i].morphNorm[s]=null;}
        if(below!=null){under0??=under.restPos;under.restPos=below;under.restNorm=Outward(below,underTri);}
        if(bones!=null||below!=null){Stand(bones);for(int i=0;i<parts.Count;i++)if(bones!=null)touched.Add(i);}
        return touched;
    }
    /// Gives a part the points that were put between its own. All it knows about its skin is
    /// handed on from the two points that each new one lies between.
    static void Grow(PbrPart p,int[] pairs,int[] ix) {
        int n=p.restPos.Length,m=pairs.Length/2,all=n+m,reach=p.reach;
        V[] More(V[] a,bool even=false){if(a==null)return null;var b=new V[all];a.CopyTo(b,0);for(int i=0;i<m;i++){V v=(b[pairs[2*i]]+b[pairs[2*i+1]])*.5f;if(even){float l=v.Length();v=l>1e-9f?v/l:b[pairs[2*i]];}b[n+i]=v;}return b;}
        for(int i=0;i<m;i++)if((uint)pairs[2*i]>=(uint)(n+i)||(uint)pairs[2*i+1]>=(uint)(n+i))throw new InvalidDataException("EID1: a new point has no parents");
        foreach(int k in ix)if((uint)k>=(uint)all)throw new InvalidDataException("EID1: index outside vertex range");
        p.restPos=More(p.restPos);p.restNorm=More(p.restNorm,true);
        if(p.morphPos!=null)for(int k=0;k<p.morphPos.Length;k++)p.morphPos[k]=More(p.morphPos[k]);
        if(p.morphNorm!=null)for(int k=0;k<p.morphNorm.Length;k++)p.morphNorm[k]=More(p.morphNorm[k]);
        var j=new ushort[all*reach];var w=new float[all*reach];p.joints0.CopyTo(j,0);p.weights0.CopyTo(w,0);
        var sum=new List<(ushort joint,float share)>();
        for(int i=0;i<m;i++) {
            sum.Clear();
            for(int s=0;s<2;s++)for(int k=0;k<reach;k++){int o=pairs[2*i+s]*reach+k;if(w[o]<=0)continue;int f=sum.FindIndex(q=>q.joint==j[o]);if(f<0)sum.Add((j[o],w[o]));else sum[f]=(j[o],sum[f].share+w[o]);}
            sum.Sort((a,b)=>b.share!=a.share?b.share.CompareTo(a.share):a.joint.CompareTo(b.joint));if(sum.Count>reach)sum.RemoveRange(reach,sum.Count-reach);
            float total=sum.Sum(q=>q.share);for(int k=0;k<sum.Count;k++){j[(n+i)*reach+k]=sum[k].joint;w[(n+i)*reach+k]=sum[k].share/total;}
        }
        p.joints0=j;p.weights0=w;
        // The table for the light: places in the picture first, then pictures, then where each
        // point lies at rest and which kind of skin it is.
        var old=p.table;int end=(old[14]&16)!=0?(int)old[15]:old.Length,uv=(int)old[1];var tab=new uint[end+2*m+((old[14]&16)!=0?5*all:0)];
        Array.Copy(old,tab,uv+2*n);Array.Copy(old,uv+2*n,tab,uv+2*all,end-uv-2*n);tab[0]=(uint)all;foreach(int k in new[]{4,7,10,13})tab[k]+=(uint)(2*m);
        static uint Mid(uint a,uint b)=>BitConverter.SingleToUInt32Bits((BitConverter.UInt32BitsToSingle(a)+BitConverter.UInt32BitsToSingle(b))*.5f);
        for(int i=0;i<m;i++)for(int c=0;c<2;c++)tab[uv+2*(n+i)+c]=Mid(tab[uv+2*pairs[2*i]+c],tab[uv+2*pairs[2*i+1]+c]);
        if((old[14]&16)!=0) {
            int b=end+2*m;tab[15]=(uint)b;Array.Copy(old,end,tab,b,5*n);
            for(int i=0;i<m;i++) {
                int o=b+5*(n+i),x=b+5*pairs[2*i],y=b+5*pairs[2*i+1];for(int c=0;c<3;c++)tab[o+c]=Mid(tab[x+c],tab[y+c]);
                for(int c=3;c<5;c++){uint word=0;for(int s=0;s<32;s+=8)word|=((tab[x+c]>>s&255)+(tab[y+c]>>s&255)+1)/2<<s;tab[o+c]=word;}
            }
        }
        p.table=tab;
        var mesh=p.mesh;Array.Resize(ref mesh.v,all);for(int i=0;i<m;i++)mesh.v[n+i]=new Vtx{p=(mesh.v[pairs[2*i]].p+mesh.v[pairs[2*i+1]].p)*.5f,n=Mesh.Pack(p.restNorm[n+i])};
        mesh.nv=all;mesh.ix=Array.ConvertAll(ix,k=>(uint)k);mesh.nt=ix.Length/3;mesh.at=new uint[mesh.nt];p.far=null;
    }
    int Node(string name)=>nodes.FindIndex(n=>n.name==name);
    // Longer bones, and what follows from them: where the ground is, how tall the person stands,
    // how far the hips travel when the legs bend as before, and how far the arms hang off the body.
    void Stand(V[] bones) {
        var joints=skins[0].joints;
        if(bones0==null) {
            bones0=new V[joints.Length];
            for(int j=0;j<joints.Length;j++){V p=default;for(int n=joints[j];n>=0;n=nodes[n].parent){if(MathF.Abs(nodes[n].r.W)<.99999f)throw new InvalidDataException("EID1: only a skeleton that stands straight at rest can change its bones");p+=nodes[n].t;}bones0[j]=p;}
            height0=height;standing0=height/normScale;lift0=normOffset.Y;
            moves0=anims.Values.SelectMany(a=>a.channels).ToDictionary(c=>c,c=>(float[])c.values.Clone());
        }
        if(bones==null){bones=new V[joints.Length];for(int j=0;j<joints.Length;j++)for(int n=joints[j];n>=0;n=nodes[n].parent)bones[j]+=nodes[n].t;}
        for(int j=0;j<joints.Length;j++) {
            var n=nodes[joints[j]];int up=Array.IndexOf(joints,n.parent);n.t=up<0?bones[j]:bones[j]-bones[up];
            n.restLocal=Matrix4x4.CreateTranslation(n.t);foreach(var s in skins)if(j<s.invBind.Length)s.invBind[j]=Matrix4x4.CreateTranslation(-bones[j]);
        }
        V[] B=bones;V Move(string name,out V was){int j=Array.IndexOf(joints,Node(name));was=j<0?default:bones0[j];return j<0?default:B[j]-bones0[j];}
        float Leg(V[] b){float sum=0;foreach(var s in "LR"){int t=Array.IndexOf(joints,Node("Thigh_"+s)),k=Array.IndexOf(joints,Node("Shin_"+s)),f=Array.IndexOf(joints,Node("Foot_"+s));if(t<0||k<0||f<0)return 0;sum+=V.Distance(b[t],b[k])+V.Distance(b[k],b[f]);}return sum;}
        float ground=(Move("Foot_L",out V foot).Y+Move("Foot_R",out _).Y)*.5f,taller=Move("Head",out _).Y-ground,was=Leg(bones0),longer=was>0?Leg(bones)/was:1;
        normOffset=new(normOffset.X,lift0+ground,normOffset.Z);normScale=height0/(standing0+taller);
        // How far hips and belly reach to the side, beside the hands.
        float Wide(V[] p){float w=0;var names=skins[0].joints.Select(n=>nodes[n].name).ToArray();for(int i=0;i<p.Length;i++){if(p[i].Y<foot.Y+.50f||p[i].Y>foot.Y+.98f)continue;int best=0;for(int c=1;c<under.reach;c++)if(under.weights0[under.reach*i+c]>under.weights0[under.reach*i+best])best=c;string s=names[under.joints0[under.reach*i+best]];if(s is "Hips" or "Spine"||s.StartsWith("Thigh",StringComparison.Ordinal))w=MathF.Max(w,MathF.Abs(p[i].X));}return w;}
        float off=0;if(under!=null&&under0!=null){if(flank0==0)flank0=Wide(under0);off=MathF.Max(0,Wide(under.restPos)-flank0-Move("UpperArm_L",out _).X);}
        int a=Array.IndexOf(joints,Node("UpperArm_L")),h=Array.IndexOf(joints,Node("Hand_L")),hips=Node("Hips");float turn=a>=0&&h>=0?Math.Min(.42f,MathF.Atan2(off,.9f*V.Distance(bones[a],bones[h]))):0;
        int armL=Node("UpperArm_L"),armR=Node("UpperArm_R"),foreL=Node("Forearm_L"),foreR=Node("Forearm_R");
        V rest=bones0[Math.Max(0,Array.IndexOf(joints,hips))];Move("Thigh_L",out V thigh);float drop=thigh.Y-rest.Y;
        foreach(var (c,old) in moves0) {
            if(c.node==hips&&c.path==0)for(int k=0;k<old.Length;k+=3){c.values[k]=rest.X+(old[k]-rest.X)*longer;c.values[k+2]=rest.Z+(old[k+2]-rest.Z)*longer;c.values[k+1]=was>0?foot.Y+ground-drop+longer*(old[k+1]+drop-foot.Y):old[k+1];}
            else if(c.path==1&&(c.node==armL||c.node==armR||c.node==foreL||c.node==foreR)) {
                float s=c.node==armL||c.node==foreL?1:-1;bool fore=c.node==foreL||c.node==foreR;var q=Q.CreateFromAxisAngle(V.UnitZ,s*turn*(fore?-.45f:1));
                for(int k=0;k<old.Length;k+=4){var r=new Q(old[k],old[k+1],old[k+2],old[k+3]);if(turn>0)r=q*r;c.values[k]=r.X;c.values[k+1]=r.Y;c.values[k+2]=r.Z;c.values[k+3]=r.W;}
            }
        }
    }
}

public sealed partial class Actor {
    /// The person as the model rests: no clip, eyes straight, clothes as they were laid. What is
    /// seen is then exactly what a brush touches.
    public bool Still {get=>still;set{if(still!=value){still=value;last=float.NaN;foreach(int i in Enumerable.Range(0,parts.Length))old.Add(i);}}}
    bool still;readonly HashSet<int> old=[];
    public void Press(ReadOnlySpan<int> words,bool first=false){foreach(int i in asset.Press(words,first))old.Add(i);last=float.NaN;lids=null;}
    // One moment of a person at rest. Only what a brush changed goes to the card again.
    bool Lie(Renderer r) {
        if(last==-2)return false;last=-2;
        staging??=new Buf[parts.Length];shape??=new Vtx[parts.Length][];float s=asset.normScale;V off=asset.normOffset;
        for(int i=0;i<parts.Length;i++)if(parts[i].g?.blas==null)old.Add(i);
        foreach(int i in old) {
            var p=asset.parts[i];int net=asset.nets.FindIndex(n=>n.part==i);shape[i]??=(Vtx[])p.mesh.v.AsSpan(0,p.mesh.nv).ToArray();
            if(net>=0&&asset.under!=null) {
                dress??=new Dress(asset){fps=fps,pose=Under,place=place};int from=0;for(int k=0;k<net;k++)from+=asset.nets[k].points.restPos.Length;
                var x=new V[dress.cloth.count];var q=asset.nets[net].points.restPos;for(int k=0;k<q.Length;k++)x[from+k]=(q[k]-off)*s;dress.Cover(net,x,Matrix4x4.Identity,shape[i]);
            }else if(p.restPos!=null){var to=shape[i];Parallel.For(0,(to.Length+4095)/4096,b=>{for(int k=4096*b;k<Math.Min(to.Length,4096*b+4096);k++){to[k].p=(p.restPos[k]-off)*s;to[k].n=Mesh.Pack(p.restNorm[k]);}});}
        }
        r.g.Begin();
        foreach(int i in old) {
            var m=asset.parts[i].mesh;var g=parts[i].g;
            if(g==null){r.g.End();g=parts[i].g=new GMesh{v=r.g.Make(16UL*(ulong)m.nv),ix=r.g.Upload<uint>(m.ix.AsSpan(0,m.nt*3)),nt=m.nt};g.at=g.ix;r.g.Begin();}
            staging[i]??=r.g.Make(16UL*(ulong)m.nv,true);shape[i].AsSpan(0,m.nv).CopyTo(staging[i].Span<Vtx>());
            r.g.Copy(staging[i],g.v,16UL*(ulong)m.nv);r.g.Barrier();g.blas=r.g.Blas(g.v,m.nv,g.ix,m.nt,true,g.blas);
        }
        r.g.End();old.Clear();return true;
    }
    /// For tests: how much longer or shorter the edges of the skin are at a moment than at rest,
    /// and how deep the skin around the eyes goes into the balls.
    public string Stretch(Renderer r,float at) {
        // Cloth says nothing about skin, and takes long.
        asset.nets.Clear();Update(r,at);int torn=0,edges=0;float most=0;var b=asset.normScale;
        for(int i=0;i<asset.parts.Count;i++) {
            var p=asset.parts[i];if(!p.flesh||p.restPos==null) continue;
            for(int k=0;k<3*p.mesh.nt;k++) {
                int u=(int)p.mesh.ix[k],v=(int)p.mesh.ix[k-k%3+(k%3+1)%3];float rest=V.Distance(p.restPos[u],p.restPos[v])*b,now=V.Distance(shape[i][u].p,shape[i][v].p);
                edges++;most=MathF.Max(most,now-rest);if(now-rest>.0025f&&now>2*rest)torn++;
            }
        }
        float deep=0;foreach(var ball in asset.parts.Select((p,i)=>(p,i)).Where(k=>k.p.hasRest&&!k.p.flesh&&k.p.name.StartsWith("Eye",StringComparison.Ordinal))) {
            V mid=world[asset.skins[ball.p.skinIndex].joints[ball.p.joints0[0]]].Translation;mid=(mid-asset.normOffset)*b;float round=0;V far=default;foreach(var q in shape[ball.i])far+=q.p;far/=shape[ball.i].Length;
            foreach(var q in shape[ball.i])if(V.Dot(q.p-mid,V.UnitZ)<0)round=MathF.Max(round,V.Distance(q.p,mid));
            for(int i=0;i<asset.parts.Count;i++)if(asset.parts[i].flesh)foreach(var q in shape[i]){float d=V.Distance(q.p,mid);if(d<round)deep=MathF.Max(deep,round-d);}
        }
        return FormattableString.Invariant($"{{\"frame\":{at},\"edges\":{edges},\"torn\":{torn},\"mostMm\":{most*1000:0.00},\"inEyeMm\":{deep*1000:0.00}}}");
    }
    // While a shape changes in the hand, the cloth keeps the folds it has and goes with the body.
    void Follow() {
        int from=0;Matrix4x4[] joints=null;
        foreach(var net in asset.nets) {
            var p=net.points;
            if(net.loaded!=null) {
                if(joints==null){joints=new Matrix4x4[asset.skins[0].joints.Length];asset.Resolve(0,joints,local,world,st,sr,ss);var room=place(Math.Max(0,last));for(int j=0;j<joints.Length;j++)joints[j]*=room;}
                for(int i=0;i<p.restPos.Length;i++) {
                    V d=p.restPos[i]-net.loaded[i];if(d==default)continue;int best=0;for(int c=1;c<p.reach;c++)if(p.weights0[p.reach*i+c]>p.weights0[p.reach*i+best])best=c;
                    cloth[from+i]+=V.TransformNormal(d,joints[p.joints0[p.reach*i+best]])*asset.normScale;
                }
            }
            from+=p.restPos.Length;
        }
    }
}

public sealed partial class Folk {
    /// The shapes that the film gives its people, read before them: how many, then for each the
    /// number of the person, how many words, and the words.
    public const uint ShapeTag=0x444C554D;
    public static Dictionary<int,int[]> ReadShapes(BinaryReader rdr,Stream stream) {
        int n=rdr.ReadInt32();if(n<1||n>64)throw new InvalidDataException("EID1: invalid number of shapes");var all=new Dictionary<int,int[]>();
        for(int i=0;i<n;i++) {
            int who=rdr.ReadInt32(),words=rdr.ReadInt32();if(who<0||who>63||words<1||stream.Length-stream.Position<4L*words)throw new InvalidDataException("EID1: truncated shape");
            var w=new int[words];stream.ReadExactly(MemoryMarshal.AsBytes(w.AsSpan()));if(!all.TryAdd(who,w))throw new InvalidDataException("EID1: two shapes for one person");
        }
        return all;
    }
    /// The bones of one person at a moment, as text, and bones that an editor holds: person, joint, three degrees.
    public string Bones(int who,float at)=>(uint)who<(uint)actors.Count?actors[who].Bones(at):throw new InvalidDataException("There is no such person");
    public void Hold(List<(int who,string joint,V degrees)> bones){
        foreach(var b in bones)if((uint)b.who>=(uint)actors.Count)throw new InvalidDataException("bend names a person that is not there");
        for(int i=0;i<actors.Count;i++)actors[i].Hold([..bones.Where(b=>b.who==i).Select(b=>(b.joint,b.degrees))]);
    }
    /// Shows everyone as the models rest, and hair or none.
    public void Show(bool rest,bool bare,bool stiff=false){foreach(var a in actors){a.Still=rest;a.Stiff=stiff;}foreach(var h in hair)if(wearer.ContainsKey(h))h.item.hidden=bare;}
    /// Loose points from an open window: for a garment the points of its net, for all else its own.
    public bool Press(Thing thing,List<float[]> rows) {
        var a=actors.Find(k=>Array.IndexOf(k.parts,thing)>=0);if(a==null)return false;int i=Array.IndexOf(a.parts,thing);var net=a.asset.nets.Find(k=>k.part==i);var w=new List<int>();
        void Put(V p){w.Add(BitConverter.SingleToInt32Bits(p.X));w.Add(BitConverter.SingleToInt32Bits(p.Y));w.Add(BitConverter.SingleToInt32Bits(p.Z));}
        if(net!=null){var x=(V[])net.points.restPos.Clone();foreach(var n in rows){if((uint)n[1]>=(uint)x.Length)throw new InvalidDataException("clay names a point that is not there");x[(int)n[1]]=new(n[2],n[3],n[4]);}w.AddRange([2,i,x.Length]);foreach(V p in x)Put(p);w.Add(2*net.flat.Length);foreach(var f in net.flat){w.Add(BitConverter.SingleToInt32Bits(f.X));w.Add(BitConverter.SingleToInt32Bits(f.Y));}}
        else{w.AddRange([1,i,0,0,rows.Count]);foreach(var n in rows)w.Add((int)n[1]);foreach(var n in rows)Put(new(n[2],n[3],n[4]));}
        w.Add(0);a.Press(CollectionsMarshal.AsSpan(w));return true;
    }
    public void Press(int who,string text) {
        if((uint)who>=(uint)actors.Count)throw new InvalidDataException("mould names a person that is not there");
        var b=Convert.FromBase64String(text);if(b.Length%4!=0)throw new InvalidDataException("mould is not a row of words");actors[who].Press(MemoryMarshal.Cast<byte,int>(b));
    }
}

/// A thing that is no person, pressed while its film stays open. It gets a mesh of its own.
sealed class Lump {
    readonly Thing item;readonly V[] at,normal;readonly Hide hide;readonly Buf staging;
    public Lump(Renderer r,Thing o) {
        item=o;var m=o.mesh;at=new V[m.nv];normal=new V[m.nv];for(int i=0;i<m.nv;i++){at[i]=m.v[i].p;normal[i]=Open(m.v[i].n);}hide=new Hide([at],[normal],[m.ix],[m.nt]);
        o.mesh=new Mesh{v=m.v.AsSpan(0,m.nv).ToArray(),ix=m.ix,nv=m.nv,nt=m.nt,lo=m.lo,hi=m.hi};
        staging=r.g.Make(16UL*(ulong)m.nv,true);o.g=new GMesh{v=r.g.Make(16UL*(ulong)m.nv),ix=r.g.Upload<uint>(m.ix.AsSpan(0,3*m.nt)),nt=m.nt};o.g.at=o.g.ix;
    }
    static V Open(uint u){float x=(u&65535)/65535f*2-1,y=(u>>16)/65535f*2-1;V n=new(x,1-MathF.Abs(x)-MathF.Abs(y),y);if(n.Y<0)(n.X,n.Z)=((1-MathF.Abs(n.Z))*(n.X>=0?1:-1),(1-MathF.Abs(n.X))*(n.Z>=0?1:-1));return V.Normalize(n);}
    public void Press(Renderer r,List<float[]> rows) {
        var moved=new List<(int,int)>();
        foreach(var n in rows){if((uint)n[1]>=(uint)at.Length)throw new InvalidDataException("clay names a point that is not there");at[(int)n[1]]=new(n[2],n[3],n[4]);moved.Add((0,(int)n[1]));}
        hide.Turn(moved);var m=item.mesh;
        for(int i=0;i<m.nv;i++){m.v[i].p=at[i];m.v[i].n=Mesh.Pack(normal[i]);m.lo=V.Min(m.lo,at[i]);m.hi=V.Max(m.hi,at[i]);}
        m.v.AsSpan(0,m.nv).CopyTo(staging.Span<Vtx>());item.g.areas=null;
        r.g.Begin();r.g.Copy(staging,item.g.v,16UL*(ulong)m.nv);r.g.Barrier();item.g.blas=r.g.Blas(item.g.v,m.nv,item.g.ix,m.nt,true,item.g.blas);r.g.End();
    }
}

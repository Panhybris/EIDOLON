"""Builds a person for films from the CC0 human base meshes of Blender Studio.

    python tools/film_person.py film/people female film/people/woman.glb --fine .95 --drape film/people/drape_female.npy

The body keeps its finest level on the head, every point knows where it lies at
rest and what kind of skin it is, and the eyes, joints and face shapes are added.
numpy and scipy are needed. film/people holds both bodies, packed by pack_body.py.
The bundle itself works too, inside Blender:
    blender --background --python tools/film_person.py -- BUNDLE.blend male OUT.glb
"""
import json, math, struct, sys
import numpy as np

# Places on each face in millimetres, measured on the meshes: x to the side from
# the middle, z up. The same names on both, so one set of rules fits both.
MALE = dict(
    lips_top=[(0,1509.5),(3.5,1510.7),(7,1511.7),(12,1510.7),(17,1508.6),(22,1505.7),(26,1503.3),(29.5,1501.6)],
    lips_low=[(0,1491.9),(6,1492.2),(12,1493.2),(18,1495.3),(22,1497.3),(26,1499.3),(29.5,1501.0)],
    brow=[(12,1588),(20,1591.5),(28,1594.5),(36,1596.5),(43,1596.5),(50,1593.5),(58,1587.5)],
    nose=(0,-162,1539), wing=(17,-143,1533), cheek=(45,-122,1541), chin=(0,-143,1471), axis=-45,
    # Hairline by angle around the head, 0 in front: hair grows above it.
    hair=[(0,1652),(15,1653.5),(28,1657),(38,1650),(47,1629),(55,1608),(62,1586),(67,1562),(74,1549),(83,1549),(89,1582),(104,1584),(112,1566),(121,1542),(135,1517),(150,1503),(180,1499)],
    # Beard: between these two lines.
    beard_top=[(0,1528),(12,1527),(17,1519),(24,1512),(33,1512),(42,1518),(52,1528),(62,1541),(70,1553),(80,1553),(84,1535),(95,1500)],
    beard_low=[(0,1437),(30,1437),(60,1444),(75,1464),(86,1500),(95,1500)],
    eye=1573.7)
FEMALE = dict(
    lips_top=[(0,1478.0),(5.5,1478.7),(10,1477.1),(15,1474.1),(20,1470.6),(24,1466.9),(26.2,1465.4)],
    lips_low=[(0,1456.5),(8,1456.8),(15,1457.8),(20,1459.8),(23,1462.1),(26.2,1464.8)],
    brow=[(12.5,1551),(20,1554),(28,1557),(36,1559.3),(43,1559.2),(50,1556),(57.5,1550)],
    nose=(0,-165,1504), wing=(15.5,-145,1497), cheek=(43,-123,1503), chin=(0,-144,1434), axis=-45,
    hair=[(0,1609),(15,1610),(28,1609.5),(38,1603),(47,1588),(55,1568),(62,1548),(67,1530),(74,1519),(83,1519),(89,1536),(104,1538),(112,1522),(121,1501),(135,1479),(150,1466),(180,1461)],
    eye=1534.4)

def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def blob(p,c,r):
    return np.exp(-(((p-np.asarray(c))/np.asarray(r))**2).sum(-1))
def along(points,line):
    """Distance to a broken line, and how far along it."""
    line=np.asarray(line,float); best=np.full(len(points),1e9); place=np.zeros(len(points))
    steps=np.r_[0,np.cumsum(np.linalg.norm(np.diff(line,axis=0),axis=1))]
    for k in range(len(line)-1):
        a,b=line[k],line[k+1]; t=np.clip(((points-a)@(b-a))/((b-a)@(b-a)),0,1)
        d=np.linalg.norm(points-a-t[:,None]*(b-a),axis=1); near=d<best
        best[near]=d[near]; place[near]=(steps[k]+t[near]*(steps[k+1]-steps[k]))/steps[-1]
    return best,place
def inside(points,outline):
    """Signed distance to a closed outline: above zero inside."""
    line=np.asarray(outline,float); d,_=along(points,np.r_[line,line[:1]])
    hit=np.zeros(len(points),bool); n=len(line)
    for k in range(n):
        a,b=line[k],line[(k+1)%n]; cross=(a[1]>points[:,1])!=(b[1]>points[:,1])
        with np.errstate(divide='ignore',invalid='ignore'):
            x=(b[0]-a[0])*(points[:,1]-a[1])/(b[1]-a[1])+a[0]
        hit^=cross&(points[:,0]<x)
    return np.where(hit,d,-d)
def normals(p,q):
    n=np.cross(p[q[:,2]]-p[q[:,0]],p[q[:,3]]-p[q[:,1]]); v=np.zeros_like(p)
    for c in range(3): v[:,c]=sum(np.bincount(q[:,k],n[:,c],len(p)) for k in range(4))
    return v/np.maximum(1e-12,np.linalg.norm(v,axis=1,keepdims=True))

def from_blender(bundle,sex):
    import bpy
    bpy.ops.wm.open_mainfile(filepath=bundle)
    scene=bpy.data.scenes.new('film person'); bpy.context.window.scene=scene
    body=bpy.data.objects['GEO-body_%s_realistic'%sex]; scene.collection.objects.link(body)
    body.hide_viewport=False; body.hide_set(False)
    fine=[m for m in body.modifiers if m.type=='MULTIRES'][0]; out={}
    for level in (0,2,3):
        fine.levels=fine.render_levels=level; fine.show_viewport=True
        bpy.context.view_layer.update()
        ready=body.evaluated_get(bpy.context.evaluated_depsgraph_get()); mesh=ready.to_mesh()
        p=np.empty(len(mesh.vertices)*3,'f4'); mesh.vertices.foreach_get('co',p)
        corners=np.empty(len(mesh.loops),'i4'); mesh.loops.foreach_get('vertex_index',corners)
        size=np.empty(len(mesh.polygons),'i4'); mesh.polygons.foreach_get('loop_total',size)
        M=np.array(body.matrix_world)
        out['p%d'%level]=(p.reshape(-1,3)@M[:3,:3].T+M[:3,3]).astype('f4'); out['lv%d'%level]=corners; out['lt%d'%level]=size
        ready.to_mesh_clear()
    sets=np.empty(len(body.data.polygons),'i4'); body.data.attributes['.sculpt_face_set'].data.foreach_get('value',sets); out['sets']=sets
    for side in 'LR': out['eye'+side]=np.array(bpy.data.objects['GEO-body_%s_realistic.eye.%s'%(sex,side)].matrix_world.translation)
    return out
def load(source,sex):
    import os
    if source.endswith('.blend'): d=from_blender(source,sex)
    elif os.path.exists(source+'/'+sex+'.body'): import pack_body; d=pack_body.read(source+'/'+sex+'.body')
    else: d=dict(np.load(source+'/'+sex+'.npz'))
    mid=(d['eyeL'][0]+d['eyeR'][0])/2
    for k in ('p0','p2','p3','eyeL','eyeR'): d[k]=d[k].astype('f8')-[mid,0,0]
    return d
def sets_at(d,level):
    """The marked area of every small face, from the face it was divided from."""
    return np.repeat(np.repeat(d['sets'],d['lt0']),4**(level-1))

def lids(p,n,eye,side):
    """The front edge of both eyelids, from the outer corner to the inner one, and
    the way out of the skin there. Points and ways in metres, in the mesh's places."""
    v=(p-eye)*[side,1,1]; r=np.linalg.norm(v,axis=1); m=n*[side,1,1]
    near=np.where((r>.0118)&(r<.0150)&(v[:,1]<-.001))[0]; v=v[near]; m=m[near]
    turn=np.arctan2(v[:,2],v[:,0]); out=[]
    for sign in (1,-1):
        edge=[]; way=[]
        for a in np.linspace(.10,math.pi-.18,44)*sign:
            k=np.where(np.abs(np.angle(np.exp(1j*(turn-a))))<.06)[0]
            # The edge faces half to the front and half to the gap between the lids.
            want=np.array([-math.cos(a)*.5,-1,-math.sin(a)]); want/=np.linalg.norm(want)
            w=np.exp(12*(m[k]@want-1)) if len(k) else np.zeros(0); full=w.sum()>1e-4
            edge.append(w@v[k]/w.sum() if full else [np.nan]*3); way.append(w@m[k]/w.sum() if full else [np.nan]*3)
        edge,way=np.array(edge),np.array(way); known=np.isfinite(edge[:,0]); at=np.arange(len(edge))
        for x in (edge,way):
            for c in range(3): x[:,c]=np.interp(at,at[known],x[known,c])
        for _ in range(4):
            for x in (edge,way): x[1:-1]=.25*x[:-2]+.5*x[1:-1]+.25*x[2:]
        way/=np.linalg.norm(way,axis=1,keepdims=True); out.append((edge*[side,1,1]+eye,way*[side,1,1]))
    return out

def regions(p,q,area,d,M):
    """Kinds of skin, 0 to 1: lips flush oily socket, scalp beard brow wet."""
    dz=M['eye']-MALE['eye']; mm=p*1000-[0,0,dz]; x=np.abs(mm[:,0]); y=mm[:,1]; z=mm[:,2]; n=len(p)
    M={k:[(a,b-dz) for a,b in v] if isinstance(v,list) else (v[0],v[1],v[2]-dz) if isinstance(v,tuple) else v for k,v in M.items()}
    of=np.zeros((n,0)); member={}
    for name,ids in dict(eyes=(2,3),ears=(4,5),mouth=(7,8),face=(17,22,7,8,2,3)).items():
        m=np.zeros(n,bool); m[q[np.isin(area,ids)].ravel()]=True; member[name]=m
    front=smooth(-112,-124,y); flat=np.stack([x,z],1); xyz=np.stack([x,y,z],1)
    turn=np.degrees(np.arctan2(x,-(y-M['axis'])))
    lips=smooth(-.5,.6,inside(flat,M['lips_top']+M['lips_low'][::-1]))*front
    within=member['mouth']&(y>-138)&(np.abs(z-1502)<30)&(x<31); lips=np.maximum(lips,within*1.)
    eye=np.stack([np.abs(d['eyeL'][0]),d['eyeL'][1],d['eyeL'][2]])*1000-[0,0,dz]
    deep=np.linalg.norm(xyz-eye,axis=1); by=(deep<20)&(y<-112); rim=np.full(n,99.)
    for edge,_ in lids(p,d['n3'],d['eyeL'],1):
        rim[by]=np.minimum(rim[by],along(xyz[by],np.abs(edge*1000*[1,-1,1])*[1,-1,1]-[0,0,dz])[0])
    # Behind the front edge of the lid the skin is wet.
    wet=np.where(by,smooth(.9,.1,rim)*smooth(13.5,12.9,deep),0); wet=np.maximum(wet,member['eyes']*1.); wet=np.maximum(wet,by*smooth(12.5,12.1,deep))
    inner=blob(xyz,(18.6,-122,1569.8),(2.0,7,2.0))*by
    wet=np.maximum(wet,smooth(.3,.7,inner)); lips=np.maximum(lips,.75*smooth(.3,.7,inner)+.35*wet*by)
    wet=np.maximum(wet,.5*within)
    nose=blob(xyz,M['nose'],(17,26,15)); wing=blob(xyz,M['wing'],(8,12,9))
    red=M.get('nose_red',1); flush=.52*M.get('flush',1)*blob(xyz,M['cheek'],(26,40,22))+.75*red*nose+.7*red*wing+.35*blob(xyz,M['chin'],(17,30,14))+.85*member['ears']+.12
    flush+=np.where(by,.5*smooth(3.2,.4,rim),0)
    oily=.95*nose+.8*wing+.55*blob(xyz,(0,-140,1615),(38,40,30))+.45*blob(xyz,(24,-134,1547),(13,20,15))+.45*blob(xyz,M['chin'],(16,30,13))+.15
    socket=.9*blob(xyz,(31,-128,1562.5),(17,18,6))+.55*blob(xyz,(33,-130,1582),(18,20,6))+.6*blob(xyz,(17,-125,1573),(6,20,8))
    line=np.array(M['hair']); edge=np.interp(turn,line[:,0],line[:,1])
    scalp=smooth(-5,7,z-edge)*(~member['ears'])*member['face']
    scalp[(z<1490)|(x>82)]=0
    top=np.array(M.get('beard_top',[(0,0)])); low=np.array(M.get('beard_low',[(0,0)]))
    beard=smooth(-4,4,np.interp(turn,top[:,0],top[:,1])-z)*smooth(-6,6,z-np.interp(turn,low[:,0],low[:,1]))*(turn<95)
    beard*=(1-smooth(-1.6,.2,inside(flat,M['lips_top']+M['lips_low'][::-1])))*(~member['ears'])*(~member['mouth']|(y<-135))
    beard*=1-.85*blob(flat,(20,1489),(7,4.5))
    # Painted or very full lips: the light reads it where lips and blood come together.
    flush=np.where(lips>.3,np.maximum(flush,.5+.5*M.get('lip_red',0)*lips),flush) if M.get('lip_red') else flush
    gap,place=along(flat,M['brow']); half=np.interp(place,[0,.08,.3,.6,.85,1],[1.6,4.6,5.2,4.4,2.6,.5])*M.get('brow_wide',1)
    brow=smooth(1.,-1.,gap-half)*front
    if M.get('lips',1)!=1: lips=lips*np.where(by,1,M['lips'])
    return np.clip(np.stack([lips,flush,oily,socket,scalp,beard,brow,wet],1),0,1)

def eyeball(steps=96,rings=150,iris=1.):
    """A ball with the clear dome of the cornea, looking along z, in metres. iris: how large
    the coloured part is, as a share of the usual."""
    R,rim,dome=.012,.00585*iris,.0078*iris
    a=np.r_[np.linspace(0,.66,rings*2//3),np.linspace(.66,math.pi,rings-rings*2//3+1)[1:]]
    at=math.sqrt(R*R-rim*rim)-math.sqrt(dome*dome-rim*rim)
    # Along each direction, the dome or the ball, whichever is further out, blended.
    c,s=np.cos(a),np.sin(a); far=at*c+np.sqrt(np.maximum(0,dome*dome-(at*s)**2))
    k=.00022; over=np.where(a<1.2,far,0); r=k*np.logaddexp(over/k,R/k); r=np.where(a>.9,R,r-k*math.log(2)*np.exp(-((over-R)/k)**2*.35))
    t=np.linspace(0,2*math.pi,steps,endpoint=False)
    p=np.stack([(r*s)[:,None]*np.cos(t),(r*s)[:,None]*np.sin(t),np.repeat((r*c)[:,None],steps,1)],-1).reshape(-1,3)
    i=np.arange(len(a)-1)[:,None]*steps; j=np.arange(steps); k_=(j+1)%steps
    q=np.stack([i+j,i+steps+j,i+steps+k_,i+k_],-1).reshape(-1,4)
    dr=np.gradient(r,a); n=np.stack([(r*s-dr*c)[:,None]*np.cos(t),(r*s-dr*c)[:,None]*np.sin(t),np.repeat((r*c+dr*s)[:,None],steps,1)],-1).reshape(-1,3)
    return p,q,n/np.linalg.norm(n,axis=1,keepdims=True)

def gl(v):
    """From the mesh, z up and looking along -y, to the film, y up and looking along z."""
    return np.stack([v[...,0],v[...,2],-v[...,1]],-1)
class Glb:
    """Writes a person. small: directions and shares in two bytes, and only the moved
    points of a face shape, as a game wants them."""
    def __init__(s,small=False): s.bin=bytearray(); s.views=[]; s.accessors=[]; s.small=small
    def ways(s,v):
        if not s.small: return s.put(np.ascontiguousarray(v,'<f4'),'VEC3',5126)
        a=np.zeros((len(v),4),'<i2'); a[:,:3]=np.round(np.clip(v,-1,1)*32767); k=s.put(a,'VEC3',5122,norm=True); s.views[-1]['byteStride']=8; return k
    def follows(s,j,w):
        """Which joints a point follows and how much, four in each set."""
        a=np.asarray(w,'<f4')
        if s.small: a=np.round(w*65535).astype(int); a[np.arange(len(a)),a.argmax(1)]+=65535-a.sum(1); a=a.astype('<u2')
        out={}
        for k in range(a.shape[1]//4):
            four=slice(4*k,4*k+4); out['JOINTS_%d'%k]=s.put(np.ascontiguousarray(j[:,four],'u1'),'VEC4',5121)
            out['WEIGHTS_%d'%k]=s.put(np.ascontiguousarray(a[:,four]),'VEC4',5123 if s.small else 5126,norm=s.small)
        return out
    def corners(s,t,n): return s.put(t.astype('<u2' if s.small and n<65536 else '<u4').ravel(),'SCALAR',5123 if s.small and n<65536 else 5125)
    def moved(s,v):
        v=np.ascontiguousarray(v,'<f4')
        if not s.small: return s.put(v,'VEC3',5126,True)
        i=np.where(np.abs(v).max(1)>2e-6)[0]
        def raw(a):
            while len(s.bin)%4: s.bin.append(0)
            b=a.tobytes(); s.views.append(dict(buffer=0,byteOffset=len(s.bin),byteLength=len(b))); s.bin.extend(b); return len(s.views)-1
        s.accessors.append(dict(componentType=5126,count=len(v),type='VEC3',min=[float(x) for x in v.min(0)],max=[float(x) for x in v.max(0)],
            sparse=dict(count=len(i),indices=dict(bufferView=raw(i.astype('<u4')),componentType=5125),values=dict(bufferView=raw(v[i]))))); return len(s.accessors)-1
    def put(s,a,kind,component,bounds=False,norm=False):
        while len(s.bin)%4: s.bin.append(0)
        raw=a.tobytes(); s.views.append(dict(buffer=0,byteOffset=len(s.bin),byteLength=len(raw))); s.bin+=raw
        e=dict(bufferView=len(s.views)-1,componentType=component,count=len(a),type=kind)
        if bounds: e['min']=[float(x) for x in a.min(0)]; e['max']=[float(x) for x in a.max(0)]
        if norm: e['normalized']=True
        s.accessors.append(e); return len(s.accessors)-1
    def under(s,b):
        """The whole body for clothes to feel. Nothing draws it."""
        f=lambda a:np.ascontiguousarray(a,'<f4')
        return dict(points=s.put(f(b['points']),'VEC3',5126),core=s.put(f(b['core']),'VEC3',5126),joints=s.put(b['j'].astype('u1').ravel(),'SCALAR',5121),
            weights=s.put(f(b['w']).ravel(),'SCALAR',5126),indices=s.put(b['t'].astype('<u4').ravel(),'SCALAR',5125))
    def net(s,g):
        """A garment's net of points, with the flat pattern it was cut from."""
        f=lambda a:np.ascontiguousarray(a,'<f4')
        skin=dict(skin=s.put(f(g.touch[:,:3]),'VEC3',5126),out=s.put(f(g.touch[:,3:]),'VEC3',5126)) if hasattr(g,'touch') else {}
        return dict(skin,points=s.put(f(g.x),'VEC3',5126),indices=s.put(g.net.astype('<u4').ravel(),'SCALAR',5125),flat=s.put(f(g.corner.reshape(-1,2)),'VEC2',5126),
            hold=s.put(f(g.held),'SCALAR',5126),lift=s.put(f(g.off()),'SCALAR',5126),joints=s.put(g.j.astype('u1').ravel(),'SCALAR',5121),weights=s.put(f(g.w).ravel(),'SCALAR',5126),
            fabric=[dict(count=int(n),**{k:float(v) for k,v in c.items()}) for n,c in g.fabrics])
    def write(s,path,parts,joints,extras,animate=None):
        f=lambda a:np.ascontiguousarray(a,'<f4'); nodes=[]; meshes=[]; materials=[]; images=[]; names=[j[0] for j in joints]
        for name,parent,at in joints:
            base=joints[names.index(parent)][2] if parent else np.zeros(3)
            nodes.append(dict(name=name,translation=[float(x) for x in gl(np.asarray(at)-base)],children=[names.index(j[0]) for j in joints if j[1]==name]))
            if not nodes[-1]['children']: del nodes[-1]['children']
        bind=np.zeros((len(joints),16),'<f4')
        for k,(_,_,at) in enumerate(joints): m=np.eye(4); m[3,:3]=-gl(np.asarray(at)); bind[k]=m.ravel()
        skin=dict(joints=list(range(len(joints))),inverseBindMatrices=s.put(bind,'MAT4',5126))
        roots=[0]
        for part in parts:
            at=dict(POSITION=s.put(f(gl(part['p'])),'VEC3',5126,True),NORMAL=s.ways(gl(part['n'])),**s.follows(part['j'],part['w']))
            if 'rest' in part: at['_REST']=at['POSITION'] if s.small and np.abs(part['rest']-gl(part['p'])).max()<1e-6 else s.put(f(part['rest']),'VEC3',5126)
            if 'regions' in part:
                r=np.round(part['regions']*255).astype('u1')
                at['_REGION0']=s.put(np.ascontiguousarray(r[:,:4]),'VEC4',5121,norm=True); at['_REGION1']=s.put(np.ascontiguousarray(r[:,4:]),'VEC4',5121,norm=True)
            if 'net' in part: at['_BIND']=s.put(f(part['net'].bind),'VEC3',5126); at['_SHARE']=s.put(f(np.c_[part['net'].share,part['net'].up]),'VEC4',5126)
            prim=dict(attributes=at,indices=s.corners(part['t'],len(part['p'])),material=len(materials))
            if 'far' in part: prim['extras']=dict(far=s.corners(part['far'],len(part['p'])))
            mesh=dict(name=part['name'],primitives=[prim])
            if 'net' in part: mesh['extras']=dict(cloth=s.net(part['net']))
            if 'ride' in part: k,bind_,share,up=part['ride']; at['_BIND']=s.put(f(bind_),'VEC3',5126); at['_SHARE']=s.put(f(np.c_[share,up]),'VEC4',5126); mesh['extras']=dict(ride=k)
            if part.get('shapes'):
                prim['targets']=[dict(POSITION=s.moved(gl(v))) for v in part['shapes'].values()]
                mesh['weights']=[0]*len(part['shapes']); mesh['extras']=dict(mesh.get('extras',{}),targetNames=list(part['shapes']))
            r,g,b,rough=part.get('colour',(.8,.8,.8,.7))
            materials.append(dict(name=part['name'],pbrMetallicRoughness=dict(baseColorFactor=[r,g,b,1],roughnessFactor=rough,metallicFactor=part.get('metal',0))))
            if 'weave' in part: materials[-1]['extras']=dict(weave=part['weave'],**({'wear':round(float(part['wear']),3)} if part.get('wear') else {}))
            if 'tint' in part:
                # A picture of the skin. It gives off no light, so other programs leave it alone.
                png,lies=part['tint']
                while len(s.bin)%4: s.bin.append(0)
                s.views.append(dict(buffer=0,byteOffset=len(s.bin),byteLength=len(png))); s.bin+=png; images.append(dict(bufferView=len(s.views)-1,mimeType='image/png')); materials[-1]['emissiveTexture']=dict(index=len(images)-1); mesh.setdefault('extras',{})['tint']=lies
            meshes.append(mesh); nodes.append(dict(name=part['name'],mesh=len(meshes)-1,skin=0)); roots.append(len(nodes)-1)
        if 'under' in extras: extras=dict(extras,under=s.under(extras['under']))
        doc=dict(asset=dict(version='2.0',generator='EIDOLON film_person'),scene=0,scenes=[dict(nodes=roots)],nodes=nodes,meshes=meshes,
            materials=materials,skins=[skin],accessors=s.accessors,bufferViews=s.views,buffers=[dict(byteLength=len(s.bin))],extras=extras)
        if images: doc['images']=images; doc['textures']=[dict(source=i) for i in range(len(images))]
        if s.small: doc['extensionsUsed']=doc['extensionsRequired']=['KHR_mesh_quantization']
        if animate:
            animate(s,doc)
            doc['buffers'][0]['byteLength']=len(s.bin)
        text=json.dumps(doc,separators=(',',':')).encode(); text+=b' '*(-len(text)%4); s.bin+=b'\0'*(-len(s.bin)%4)
        with open(path,'wb') as out:
            out.write(struct.pack('<III',0x46546C67,2,28+len(text)+len(s.bin))+struct.pack('<II',len(text),0x4E4F534A)+text+struct.pack('<II',len(s.bin),0x004E4942)+s.bin)

# No face is the same on both sides. Each entry pulls the flesh around a place:
# where, which way and how far it reaches, all in millimetres.
UNEVEN=[((0,-150,1545),(.9,0,.3),(16,40,24)),((38,-130,1596),(.3,0,1.3),(22,40,14)),((-36,-130,1596),(0,0,-.5),(22,40,14)),
    ((30,-140,1502),(.4,0,1.1),(16,40,13)),((-28,-140,1502),(-.3,0,-.6),(16,40,13)),((-58,-90,1480),(1.9,0,.4),(30,50,34)),((0,-145,1468),(-1.3,0,0),(24,40,18)),
    ((78,-40,1555),(1.8,-1,1.4),(18,24,34)),((-78,-40,1555),(.6,.8,-.8),(18,24,34)),((46,-120,1548),(-.9,.8,.3),(20,40,20)),((33,-122,1574),(.3,0,.45),(15,24,11))]
def pull(p,places,up=0):
    """Moves points by soft pulls. One set of pulls can turn one face into another."""
    mm=p*1000; move=np.zeros_like(mm)
    for at,way,size in places: move+=np.exp(-(((mm-np.array(at)-[0,0,up])/np.array(size,float))**2).sum(1))[:,None]*np.array(way,float)
    return p+move/1000

# One smooth change of the whole head. Every place pulls the skin near it along, the more
# the closer it lies: a broad part that shapes the head, a finer one for its features, and a
# small one for lips and lids. Of all changes that bring the places where they belong it is
# the smoothest. (Regression with a Gaussian process, an old and free method.)
BROAD=((5.5,46.),(3.2,19.),(1.6,8.5),(.9,4.2))
def near(a,b):
    """How much skin at a goes along when b is pulled. Millimetres."""
    d=(a**2).sum(1)[:,None]+(b**2).sum(1)[None]-2*a@b.T; return sum(h*h*np.exp(-np.maximum(d,0)/(2*l*l)) for h,l in BROAD)
def warp(p,W,eye):
    """p in metres, W from fit_face.py. Nothing moves below the neck."""
    mm=p*1000; at=np.array(W['at'],float); weight=np.array(W['weight'],float); use=np.where(mm[:,2]>eye-190)[0]; out=mm.copy()
    for i in range(0,len(use),20000): k=use[i:i+20000]; out[k]+=near(mm[k],at)@weight*smooth(eye-188,eye-150,mm[k,2])[:,None]
    return out/1000
def closing(p,eye,side,edges,much):
    """Moves the lids over the ball. much: 0 open, 1 shut."""
    v=(p-eye)*[side,1,1]*1000; near=np.where((np.linalg.norm(v,axis=1)<27)&(v[:,1]<1))[0]; w=v[near]
    lift=np.arctan2(w[:,2],-w[:,1]); line=[]
    for edge,_ in edges:
        # One smooth line per lid, so that no crease appears where its edge ends.
        e=(edge-eye)*[side,1,1]*1000; c=np.polyfit(e[:,0],np.arctan2(e[:,2],-e[:,1]),4); line.append(np.polyval(c,np.clip(w[:,0],-11.5,12.5)))
    top,low=line; gap=np.maximum(0,top-low)*smooth(17.5,12.8,np.abs(w[:,0]))*smooth(23,15.5,np.linalg.norm(w,axis=1)); mid=low+.42*(top-low)
    upper=lift>mid; share=np.where(upper,1-smooth(0,.80,lift-top),1-smooth(0,.55,low-lift))
    turn=much*share*gap*np.where(upper,-.90,.10)
    far=np.hypot(w[:,1],w[:,2]); new=w.copy(); new[:,1]=-far*np.cos(lift+turn); new[:,2]=far*np.sin(lift+turn)
    # A moving lid keeps clear of the dome of the eye.
    out=np.zeros_like(p); out[near]=(new-w)/1000*[side,1,1]; return out

def shirt(d,colour,dz=0,low=1409):
    """A plain shirt: the body's shape without its muscles, a little way off the
    skin, with a ribbed band around the neck."""
    p=d['p2']; q=d['lv2'].reshape(-1,4); area=sets_at(d,2); mm=p*1000
    neckline=lambda y:low+6+dz+(y+80)*.34
    keep=np.isin(area,(1,17,19,20,21,11,12))&(mm[q,2]<neckline(mm[q,1])-2).all(1)&(mm[q,2]>960+dz).all(1)&(np.abs(mm[q,0])<330).all(1)
    used,t=cut(p,q,keep); body=p[used]; n=normals(body,t); m=body*1000; rng=np.random.default_rng(4)
    inner=smooth(0,26,neckline(m[:,1])-2-m[:,2])
    soft=relax(body,t,70,hold=.02+.98*inner); soft=relax(soft+normals(soft,t)*.0062,t,14,hold=.05+.95*inner)
    away=((soft-body)*n).sum(1); soft+=n*np.maximum(0,.0042-away)[:,None]; soft=relax(soft,t,3)
    # Soft folds that run from the shoulders down.
    k=soft*1000; fold=np.zeros(len(k))
    for a in range(7):
        way=rng.normal(size=3)*[1.2,.6,.45]; fold+=np.sin(k@way/ (24+9*a)+rng.uniform(0,6.28))/(1+.3*a)
    soft+=normals(soft,t)*(.0011*fold*smooth(0,40,neckline(m[:,1])-m[:,2]))[:,None]
    parts=[(soft,t)]
    # The band: how far the neck is from its middle, all around, at three heights.
    steps=1200; turn=np.linspace(0,2*math.pi,steps,endpoint=False); near=(np.abs(mm[:,0])<120)&(mm[:,2]>1340+dz)&(mm[:,2]<1500+dz)&(mm[:,1]>-140)
    def ring(up):
        sel=near&(np.abs(mm[:,2]-neckline(mm[:,1])-up)<3.2); x=mm[sel,0]; y=mm[sel,1]+24; a=np.arctan2(x,-y); r=np.hypot(x,y); out=np.zeros(72)
        for b in range(72):
            c=np.abs(np.angle(np.exp(1j*(a-b*math.pi/36))))<.10; out[b]=np.median(r[c]) if c.any() else np.nan
        ok=np.isfinite(out); out=np.interp(np.arange(72),np.arange(72)[ok],out[ok],period=72); f=np.fft.rfft(out); f[7:]=0
        return np.fft.irfft(f*(steps/72),steps)
    # It starts at the shirt's own edge and climbs the neck.
    e=np.sort(np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,3]],t[:,[3,0]]]),1); key,many=np.unique(e,axis=0,return_counts=True); rim=np.unique(key[many==1])
    k=soft[rim]*1000; k=k[(np.hypot(k[:,0],k[:,1]+24)<125)&(k[:,2]>neckline(k[:,1])-25)]; a=np.arctan2(k[:,0],-(k[:,1]+24)); o=np.argsort(a)
    def round_(v):
        v=np.interp(turn,np.r_[a[o]-2*math.pi,a[o],a[o]+2*math.pi],np.r_[v[o],v[o],v[o]]); f=np.fft.rfft(v); f[16:]=0; return np.fft.irfft(f,steps)
    far=round_(np.hypot(k[:,0],k[:,1]+24)); high=round_(k[:,2]); low_,top_=ring(0),ring(11); rows=[]
    def row(r,z): rows.append(np.stack([r*np.sin(turn),-r*np.cos(turn)-24,z],1))
    rib=.28*np.cos(turn*165); row(far+1.,high-9.); row(far+3.2+rib,high-7.); row(far+2.6+rib,high-2.)
    for off,up in [(6.3,2),(5.6,6),(4.8,9.4),(3.9,11.2),(2.9,11.4),(2.3,10),(2.3,4)]:
        r=np.maximum(low_,0)*(1-up/11)+top_*(up/11)+off+rib*(off>3.5); z=neckline(-r*np.cos(turn)-24)+up; row(r,z)
    band=np.concatenate(rows)/1000; i=np.arange(len(rows)-1)[:,None]*steps; j=np.arange(steps); k_=(j+1)%steps
    bq=np.stack([i+j,i+k_,i+steps+k_,i+steps+j],-1).reshape(-1,4)
    parts.append((band,bq)); out=[]
    for name,(v,f) in zip(('Shirt','Collar'),parts): out.append(dict(name=name,p=v,n=normals(v,f),t=tri(f),rest=gl(v),colour=colour))
    return out

def cut(p,q,keep):
    """Only the faces that are kept, with the points they use."""
    q=q[keep]; used=np.unique(q); new=np.full(len(p),-1); new[used]=np.arange(len(used)); return used,new[q]
def tri(q): return np.concatenate([q[:,[0,1,2]],q[:,[0,2,3]]],1).reshape(-1,3)
def relax(p,q,times,hold=None,amount=.5):
    n=len(p); e=np.concatenate([q[:,[0,1]],q[:,[1,2]],q[:,[2,3]],q[:,[3,0]]]); a=np.r_[e[:,0],e[:,1]]; b=np.r_[e[:,1],e[:,0]]
    count=np.maximum(1,np.bincount(a,minlength=n)); p=p.copy()
    for _ in range(times):
        mean=np.stack([np.bincount(a,p[b,c],n) for c in range(3)],1)/count[:,None]
        step=amount*(mean-p); p+=step if hold is None else step*hold[:,None]
    return p

def xyz(v):
    """From the film's axes back to the mesh's."""
    return np.stack([v[...,0],-v[...,2],v[...,1]],-1)
def settle(path,garments,renderer):
    """Lets new clothes hang on the body in the renderer's own cloth solver."""
    import os,subprocess,tempfile
    renderer=renderer or os.path.join(os.path.dirname(os.path.abspath(__file__)),'../film/build/bin/eidolon-film'+('.exe' if os.name=='nt' else ''))
    out=os.path.join(tempfile.gettempdir(),'eid-drape-%d.bin'%os.getpid())
    try:
        subprocess.run([renderer,'drape','--in',path,'--out',out],check=True); x=np.fromfile(out,'<f4').reshape(-1,3).astype('f8')
    finally:
        if os.path.exists(out): os.remove(out)
    for g in garments: g.x,x=x[:len(g.x)],x[len(g.x):]
    assert len(x)==0
def nearest(p,to,w,k=8):
    """Shares for cloth from the skin beside it."""
    from scipy.spatial import cKDTree
    d,i=cKDTree(to).query(p,k); s=1/np.maximum(1e-4,d)**2; return (w[i]*(s/s.sum(1,keepdims=True))[...,None]).sum(1)
def hung(g,back=None):
    """The drawn points of a garment, from its net: places and the way out of the cloth."""
    x=g.x; t=g.net; n=np.cross(x[t[:,1]]-x[t[:,0]],x[t[:,2]]-x[t[:,0]]); v=np.stack([sum(np.bincount(t[:,k],n[:,c],len(x)) for k in range(3)) for c in range(3)],1)
    v/=np.maximum(1e-12,np.linalg.norm(v,axis=1,keepdims=True)); m=(v[g.bind]*g.share[...,None]).sum(1); m/=np.maximum(1e-12,np.linalg.norm(m,axis=1,keepdims=True))
    return (x[g.bind]*g.share[...,None]).sum(1)+m*g.up[:,None],m
def throat(v,dz):
    """How much of a point follows the head and the neck. The head turns on top of the
    neck: the change runs from under the chin to the nape. The chin itself belongs to the head,
    or every nod would change the face."""
    mm=v*1000-[0,0,dz]; lean=mm[:,2]-(1455+(mm[:,1]+130)*.48); head=smooth(-50,-3,lean); return head,(1-head)*smooth(1380,1448,mm[:,2]-.12*(mm[:,1]+40))
def shoulders(v,full,names,dz):
    """Below the neck the skin follows the shoulders too."""
    head,neck=throat(v,dz); k=[names.index('Head'),names.index('Neck')]; w=full.copy(); w[:,k]=0; w/=np.maximum(1e-6,w.sum(1,keepdims=True)); w*=(1-head-neck)[:,None]; w[:,k[0]]=head; w[:,k[1]]=neck; return w
def dressed(d,sex,size,renderer,drape=None,look={}):
    """Everything below the neck: joints, the hidden body, shoes and clothes."""
    import film_body as B, film_clothes as C, film_shoes as S
    joints=d.get('joints') or B.skeleton(d); names=[j[0] for j in joints]; base=d['weights'] if 'weights' in d else B.weights(d,joints); at={n:gl(x) for n,_,x in joints}; m=C.MAN if sex=='male' else C.WOMAN
    lt=d['lt0']; start=np.r_[0,np.cumsum(lt)[:-1]]; lv=d['lv0']; ids=[1,19,18]+[v for k in (B.ARM,B.FOREARM,B.PALM,B.THIGH,B.SHIN,B.FOOT) for v in k.values()]
    low=d.get('o0',d['p0'])[lv[start],2]<1.48+((MALE if sex=='male' else FEMALE)['eye']-1573.7)/1000; z=d['p0'][lv,2]; above=np.maximum.reduceat(z,start)>S.JOIN
    # One closed shape: below the ankle the cloth feels only the shoe, never the foot in it.
    bare=look.get('feet')=='bare'; toes=range(25,64)
    face=(np.isin(d['sets'],ids+list(toes))&(above|bare))|(np.isin(d['sets'],(17,))&low)
    q1,own=B.halved(d); used,t=cut(d['p2'],tri(q1),np.repeat(face[own]&((d['p2'][q1][:,:,2].min(1)>S.JOIN-.006)|bare),2)); p=d['p2'][used]; w=B.lift(d,2,base)[used]; core=np.zeros_like(p)
    # The shirt feels the same neck and shoulders that are drawn.
    up=np.zeros(len(d['p2']),bool); up[q1[np.isin(d['sets'],(1,17))[own]]]=True; up=up[used]; w[up]=shoulders(d.get('o2',d['p2'])[used][up],w[up],names,(MALE if sex=='male' else FEMALE)['eye']-MALE['eye'])
    for name,q in B.bones(joints,d).items():
        k=names.index(name); near=np.full(len(p),1e9); c=np.zeros_like(p)
        for a,b in zip(q[:-1],q[1:]):
            s=np.clip(((p-a)@(b-a))/max(1e-12,(b-a)@(b-a)),0,1); z=a+s[:,None]*(b-a); e=np.linalg.norm(p-z,axis=1); win=e<near; near[win]=e[win]; c[win]=z[win]
        core+=w[:,k:k+1]*c
    # The ankle fills the top of the shoe from the start, or cloth would fall in.
    b=smooth(.34,.17,p[:,2])[:,None]; core=core*(1-b)+p*b
    # Trousers lie on the sock, not on the ankle in it.
    sock=normals(d['p2'],d['lv2'].reshape(-1,4))[used]*(.0046*smooth(.235,.212,p[:,2])*(not bare))[:,None]; p=p+sock; core=core+sock
    jj,ww=B.strongest(w); under=dict(points=gl(p),core=gl(core),j=jj,w=ww,t=t); shoes,shells=S.pair(gl(d['p2']),joints,look.get('feet')=='boots')
    boots=look.get('feet')=='boots'
    if boots: shoes=S.boots(shoes,gl(d['p2']),joints)
    for q,f,a,b in [] if bare else shells:
        # Shoes keep their size while the body grows into the clothes.
        n=len(under['points']); a,b=(np.pad(x,((0,0),(0,under['j'].shape[1]-x.shape[1]))) for x in (a,b)); under=dict(points=np.r_[under['points'],q],core=np.r_[under['core'],q],j=np.r_[under['j'],a],w=np.r_[under['w'],b],t=np.r_[under['t'],f+n])
    feet={}
    for s,(q,f,_,_) in zip('LR',shells): feet[s]=S.measure(gl(d['p2']),d,s); feet[s]['outline']=S.outline(q,f,feet[s])
    garments=wardrobe(at,look,size,gl(d['p0'][np.unique(d['lv0'][np.isin(np.repeat(d['sets'],d['lt0']),(1,18,19))])])) if look.get('clothes') else [C.jeans(at,m['jeans'],size=size*1.1,feet=feet),C.tshirt(at,m['shirt'],size=size)]; skin=gl(d['p0']); colours=dict(Jeans=C.JEANS,Shirt=C.SHIRT[sex]); weave=dict(Jeans=2,Shirt=1)
    def part(g):
        g.j,g.w=B.strongest(nearest(g.x,gl(p),w)); q,n=hung(g); j,s=B.strongest(nearest(q,gl(p),w)); e=np.clip(g.edge/.06,0,1)
        return dict(name=g.name,p=xyz(q),n=xyz(n),j=j,w=s,rest=np.c_[g.uv,g.inner],t=g.faces,net=g,colour=g.colour if look.get('clothes') else colours[g.name],weave=getattr(g,'weave',weave.get(g.name,1)),wear=getattr(g,'wear',0),regions=np.c_[e,g.marks(q),np.zeros((len(q),4))])
    import os
    for g in garments: g.part=part; g.part_weights=lambda x:B.strongest(nearest(x,gl(p),w))
    if drape and os.path.exists(drape):
        x=np.load(drape).astype('f8'); assert len(x)==sum(len(g.x) for g in garments),'this settled cloth belongs to other clothes'
        for g in garments: g.x,x=x[:len(g.x)],x[len(g.x):]
        if look.get('clothes'): order(garments,None,look,under['points'])
    else:
        rough=renderer and None or os.path.join(os.path.dirname(os.path.abspath(__file__)),'../film/build/rough_%d.glb'%os.getpid())
        Glb().write(rough,[part(g) for g in garments],joints,dict(standing=float(gl(d['p3'])[:,1].max()),under=under))
        placed={g.name:g.x.copy() for g in garments}
        try: settle(rough,garments,renderer)
        finally: os.environ.get('EIDOLON_KEEP') or os.remove(rough)
        if look.get('clothes'): order(garments,placed,look,under['points'])
        if drape: np.save(drape,np.concatenate([g.x for g in garments]))
    parts=[part(g) for g in garments]+fittings(look,garments,d,joints,gl(p),w)
    if bare: return joints,base,under,parts+jewels(look,at,joints,gl(d['p2']))
    # Socks: the skin of the ankle, a little way off it.
    a2=sets_at(d,2); q2=d['lv2'].reshape(-1,4); p2=d['p2']; n2=normals(p2,q2); keep=np.isin(a2,list(B.FOOT.values())+list(B.SHIN.values()))&(p2[q2,2]>.035).all(1)&(p2[q2,2]<.215).all(1)
    used,f=cut(p2,q2,keep); v=relax(p2[used]+n2[used]*.0022,f,2); high=p2[used,2]; j,s=B.strongest(B.lift(d,2,base)[used]); way=np.arctan2(v[:,0]-np.where(v[:,0]>0,1,-1)*np.abs(v[:,0]).mean(),v[:,1])*.045
    worn=footwear(look.get('boots',{}),sex,boots)
    if not boots: parts.append(dict(name='Socks',p=v,n=normals(v,f),j=j,w=s,rest=np.c_[way,high,0*high],t=tri(f),colour=(.68,.67,.64,.9),weave=3,regions=np.c_[np.clip((.215-high)/.06,0,1),np.ones((len(v),1)),np.zeros((len(v),6))]))
    for k,v in shoes.items():
        m=len(v['p']); parts.append(dict(name=k,p=xyz(v['p']),n=xyz(v['n']),j=v['j'],w=v['w'],rest=v['q']/100,t=v['t'],colour=worn[k][0],weave=worn[k][1],wear=worn[k][2],regions=np.c_[np.ones((m,2)),np.zeros((m,2)),np.clip(.5+v['seam']/.02,0,1),np.zeros((m,3))]))
    under['cut']=lambda s,m=C.MAN if sex=='male' else C.WOMAN,**k:[C.jeans(at,m['jeans'],size=s*1.1,feet=feet,**k),C.tshirt(at,m['shirt'],size=s,**k)]
    return joints,base,under,parts
def footwear(own,sex,boots):
    """Colour, kind and wear of every part of a shoe. own: what the person's file says under "boots"."""
    if not boots: return dict(Shoe=((.74,.73,.70,.46),4,0),Sole=((.80,.79,.76,.55),5,0),Tab=((.045,.10,.075,.5) if sex=='male' else (.42,.27,.17,.5),4,0),Lining=((.60,.57,.51,.9),6,0),Tongue=((.72,.71,.68,.5),4,0),Lace=((.82,.81,.78,.85),6,0))
    dark=tuple(own.get('colour',(.020,.018,.017,.44))); used=own.get('wear',0); leather=(dark,4,used); sole=tuple(own.get('sole',(.012,.011,.011,.62)))
    return dict(Shoe=leather,Shaft=leather,Tab=leather,Tongue=leather,Sole=(sole,4 if 'sole' in own else 5,used if 'sole' in own else 0),Lining=((.03,.025,.02,.8),6,0),Lace=((.014,.013,.013,.75),6,0),Eyelet=((.35,.33,.30,.32),0,0))
def wardrobe(at,look,size,trunk=None):
    """The clothes that a description names, with its own measures and colours."""
    import film_clothes as C; out=[]
    kinds=dict(joggers=(C.joggers,1.1),hoodie=(C.hoodie,1.),jeans=(C.jeans,1.1),tshirt=(C.tshirt,1.),shirt=(C.shirt,1.),coat=(C.coat,1.35),strap=(C.strap,1.05))
    # From the inside out. A shirt with a collar is tucked in, other tops lie over the trousers.
    for name in sorted(look['clothes'],key=('shirt','jeans','joggers','tshirt','hoodie','coat','strap').index):
        want=look['clothes'][name]; make,coarse=kinds[name]; m=dict(C.COLLARED.get(name) or C.LOOSE.get(name) or C.WOMAN.get(dict(tshirt='shirt').get(name,name),{})); m.update(C.COLLARED['tucked'] if look.get('feet')=='boots' and name=='jeans' else {}); m.update(want.get('measures',{}))
        if name=='strap': m=dict(want.get('measures',{}),trunk=trunk,over=sum(g.thick+.0026 for g in out if g.name!='Jeans'))
        g=make(at,m,size=size*coarse,**{k:tuple(v) if isinstance(v,list) else v for k,v in want.items() if k in ('colour','fabric','thick')})
        if 'weave' in want: g.weave=want['weave']
        if 'wear' in want: g.wear=want['wear']
        g.over='shirt' in look['clothes'] and name in ('jeans','joggers'); out.append(g)
    return out
def order(garments,placed,look,body):
    """What lies over what, once the clothes have settled. Settled ones from a file only need
    to know again where the belt is and how long the strap was cut."""
    import film_clothes as C, film_fittings as T
    by={g.name:g for g in garments}; belt=None
    if 'belt' in look.get('wears',{}) and 'Jeans' in by: path,out=T.waistline(by['Jeans']); wide=look['wears']['belt'].get('wide',.036); belt=(path+out*.0015,float(path[:,1].mean()),wide/2)
    C.layers(garments,placed,belt,body)
EARS=(4,5)
def fittings(look,garments,d,joints,skin,w):
    """Belt, strap, buttons, chain and earrings, as the description names them."""
    import film_fittings as T, film_body as B
    want=look.get('wears',{}); hooks={g.name:T.Hook(g,i) for i,g in enumerate(garments)}; out=[]; of=lambda k:{a:tuple(b) if isinstance(b,list) else b for a,b in want[k].items()}
    for g in garments:
        if getattr(g,'buttons',None): out+=T.buttons(hooks[g.name],r=.0105 if g.name=='Coat' else .0054,lift=g.thick/2+.0024 if g.name=='Coat' else .0016)
    if 'belt' in want: out+=T.belt(hooks['Jeans'],**of('belt'))
    if 'Strap' in hooks: out+=T.clasp(hooks['Strap'])
    q=d['lv2'].reshape(-1,4)
    if 'chain' in want:
        p,t,c=T.chain(gl(d['p2']),tri(q)[:,[0,1,2]],d['eyeL'][2],**of('chain')); j,s=B.strongest(nearest(p,skin,w)); out.append(dict(name='Chain',gl=p,t=t,j=j,w=s,rest=p,colour=c,metal=1))
    for side in want.get('earring',{}).get('sides',[]):
        k=1 if side=='L' else -1; ear=d['p3'][np.unique(d['lv3'].reshape(-1,4)[np.isin(sets_at(d,3),EARS)])]; ear=gl(ear[ear[:,0]*k>0]); low=ear[ear[:,1]<ear[:,1].min()+.0035]; lobe=low.mean(0)+[0,.0030,0]; p,t,c=T.dagger(lobe,np.array([k,0,.25])); j=np.zeros((len(p),4),int); j[:,0]=[x[0] for x in joints].index('Head'); s=np.zeros((len(p),4)); s[:,0]=1; out.append(dict(name='Earring '+side,gl=p,t=t,j=j,w=s,rest=p,colour=c,metal=1))
    for x in out: p=x.pop('gl'); x['p']=xyz(p); x['n']=xyz(T.ways(p,x['t'])); x.setdefault('regions',np.zeros((len(p),8)))
    return out
def jewels(look,at,joints,skin):
    """A smooth ring of metal that lies around the hand, just below the wrist."""
    out=[]; names=[j[0] for j in joints]
    for s in look.get('bracelet',{}).get('sides',[]):
        b=look['bracelet']; E,H=at['Forearm_'+s],at['Hand_'+s]; way=unit_(H-E); tip=unit_(way*.93+np.array([.0,.0,.30])); x=unit_(np.cross(tip,[0,0,1.])); y=np.cross(tip,x); u,v=[a.ravel() for a in np.meshgrid(np.linspace(0,2*math.pi,180,endpoint=False),np.linspace(0,2*math.pi,20,endpoint=False),indexing='ij')]
        # It takes the measure of the skin there, all around, and lies a little off it.
        t=b.get('thick',.0011); c=H+way*b.get('below',.030); w_=skin-c; k=(np.abs(w_@tip)<.004)&(np.linalg.norm(w_,axis=1)<.06); g=np.arctan2(w_[k]@y,w_[k]@x); r_=np.hypot(w_[k]@y,w_[k]@x); far=np.array([max([(r_*np.cos(g-a)).max()]) for a in np.linspace(0,2*math.pi,73)[:-1]]); far=np.fft.irfft(np.fft.rfft(far)*np.exp(-(np.arange(37)/7.)**2),72)+t+.0012
        R=np.interp(u,np.linspace(0,2*math.pi,73),np.r_[far,far[:1]]); D=np.interp(u,np.linspace(0,2*math.pi,73),np.gradient(np.r_[far,far,far])[72:145])*72/(2*math.pi); ring=(R*np.cos(u)-D*np.sin(u))[:,None]*x+(R*np.sin(u)+D*np.cos(u))[:,None]*y; way_=unit_rows(np.cos(u)[:,None]*x+np.sin(u)[:,None]*y); n=np.cos(v)[:,None]*way_+np.sin(v)[:,None]*tip; p=c+ring+n*t*np.r_[1.,1.,1.]
        i=np.arange(180)[:,None]*20; j=np.arange(20); q=np.stack([i+j,(i+20)%3600+j,(i+20)%3600+(j+1)%20,i+(j+1)%20],-1).reshape(-1,4); J=np.zeros((3600,4),int); J[:,0]=names.index('Hand_'+s); W=np.zeros((3600,4)); W[:,0]=1
        out.append(dict(name='Bracelet '+s,p=xyz(p),n=xyz(n),j=J,w=W,rest=p,t=tri(q),colour=tuple(b.get('colour',(.93,.92,.90,.16))),metal=1))
    return out
def soles(d,base,joints,p,n,q,area):
    """Bare feet at the finest level, with their nails."""
    import film_body as B
    w=B.lift(d,3,base); at={k:x for k,_,x in joints}; out=[]; nail_={1:(47,51,55,59,63),-1:(37,42,43,44,45)}
    for s,k in (('L',1),('R',-1)):
        mid=p[q].mean(1); mine=(np.isin(area,(B.FOOT[s],))|(np.isin(area,(B.SHIN[s],))&(mid[:,2]<.36)))|(np.isin(area,range(25,64))&(mid[:,0]*k>0))
        used,f=cut(p,q,mine); v=p[used]; m=n[used]; part=area[mine]; z=np.zeros((len(v),8)); toe=at['Toe_'+s]; ahead=-(v[:,1]-toe[1])
        nail=np.zeros(len(v),bool); nail[f[np.isin(part,nail_[k])].ravel()]=True; rim=np.zeros(len(v),bool); rim[f[~np.isin(part,nail_[k])].ravel()]=True; nail&=~rim
        # Blood shows where the foot bears weight: toes, ball, outer edge and heel.
        under=smooth(.2,.8,-m[:,2]); z[:,1]=.10+.34*smooth(.012,.045,ahead)+.30*under+.30*smooth(.045,.012,v[:,2])*smooth(.02,.06,v[:,1]-at['Foot_'+s][1]+.01)
        z[:,2]=.08; z[:,6]=z[:,7]=nail*1.; z[~nail,4]=(.55*smooth(-.004,.010,ahead)*smooth(.045,.020,ahead)*smooth(.1,.7,m[:,2]))[~nail]; z[:,3]=z[:,5]=1
        for a in nail_[k]:
            g=np.zeros(len(v),bool); g[f[part==a].ravel()]=True; t=-v[g,1]; z[g,4]=.7*smooth(t.max()-.0012,t.max()-.0004,t)
        j,share=B.strongest(w[used]); out.append(dict(name='Skin foot '+s,ids=used,p=v,n=m,j=j,w=share,rest=gl(v),regions=np.clip(z,0,1),t=tri(f)))
    return out
def limbs(d,base,joints,p,n,q,area,sex):
    """Arms and hands at the finest level: how they follow the joints, where blood
    shows through, the veins and the nails."""
    import film_body as B, film_veins as V
    w=B.twist(B.lift(d,3,base),p,joints); at={k:x for k,_,x in joints}; out=[]
    for s,k in (('L',1),('R',-1)):
        i=0 if s=='L' else 1; marks=[v[i] for v in B.FINGERS.values()]; nails=[m+3 for m in marks]; ids=[B.ARM[s],B.FOREARM[s],B.PALM[s]]+[m+j for m in marks for j in range(4)]
        used,f=cut(p,q,np.isin(area,ids)); v=p[used]; m=n[used]; z=np.zeros((len(v),8)); hand=at['Hand_'+s]; flush=.10+0*v[:,0]; part=area[np.isin(area,ids)]
        ball=lambda c,r:np.exp(-(np.linalg.norm(v-c,axis=1)/r)**2)
        # The side of the palm: the way the fingers bend.
        palm=sum(np.cross(at[x+'3_'+s]-at[x+'2_'+s],at[x+'2_'+s]-at[x+'1_'+s]) for x in ('Index','Middle','Ring','Little')); across=unit_(at['Little1_'+s]-at['Index1_'+s]); ahead=unit_(at['Middle1_'+s]-hand); palm=unit_(np.cross(across,ahead)); tip=at['Middle3_'+s]-at['Middle1_'+s]; palm*=np.sign(palm@(unit_(tip)-ahead)) or 1
        inner=np.clip(m@palm,0,1)*smooth(-.02,.02,(v-hand)@ahead)
        flush+=.32*inner+.30*ball(at['Forearm_'+s]-palm*.0,.035)*np.clip(m[:,1],0,1)
        for x in B.FINGERS:
            for j in (1,2,3): flush+=(.30 if j<3 else .18)*ball(at[x+'%d_'%j+s],.0085)*np.clip(-(m@palm)+.3,0,1)
            mark=B.FINGERS[x][i]; c=p[np.unique(q[area==mark+3])].mean(0); end=unit_(c-at[x+'3_'+s]); flush+=.45*smooth(.006,.018,(v-at[x+'3_'+s])@end)*ball(c,.016)
        nail=np.zeros(len(v),bool); nail[f[np.isin(part,nails)].ravel()]=True; rim=np.zeros(len(v),bool); rim[f[~np.isin(part,nails)].ravel()]=True
        z[:,1]=np.clip(flush,0,1); z[:,2]=.12; z[:,6]=z[:,7]=nail*1.
        for x in B.FINGERS:
            # The white edge of a nail lies towards the tip of the finger.
            mark=B.FINGERS[x][i]+3; g=np.zeros(len(v),bool); g[f[part==mark].ravel()]=True; end=unit_(at[x+'3_'+s]-at[x+'2_'+s]); t=v[g]@end; z[g,4]=.75*smooth(t.max()-.0015,t.max()-.0006,t)
        # Veins lift the skin. The light finds them, and the wrinkles over the knuckles, in
        # places that mean lips and hair on a face: eye socket and beard together say arm.
        vein=V.veins(v,m,at,s,palm,V.SEED[sex]+i)
        # As soft as the net of points is fine, or a vein gets teeth on the forearm.
        for _ in range(2): vein=.5*vein+.5*sum(np.bincount(f[:,k],vein[f].mean(1),len(v)) for k in range(4))/np.maximum(1,np.bincount(f.ravel(),minlength=len(v)))
        old=normals(v,f); v=v+m*(vein*V.LIFT[sex])[:,None]; m=unit_rows(m+normals(v,f)-old)
        fold=np.zeros(len(v)); above=np.clip(-(m@palm)+.25,0,1)
        for x in B.FINGERS:
            for j,much,size in ((1,.55,.0105),(2,1.,.0085),(3,.75,.0065)): fold=np.maximum(fold,much*ball(at[x+'%d_'%j+s]-palm*(.006 if x!='Thumb' else 0),size)*above)
        bare_=~nail; z[:,0]=vein*bare_; z[bare_,4]=np.clip(fold[bare_]*1.5,0,1); z[:,3]=z[:,5]=1
        j,share=B.strongest(w[used]); out.append(dict(name='Skin arm '+s,ids=used,p=v,n=m,j=j,w=share,rest=gl(v),regions=z,t=tri(f)))
    return out
def bared(part,cloth):
    """Only the skin that can be seen: what lies deep under the clothes is left out."""
    from scipy.spatial import cKDTree
    d,i=cKDTree(cloth).query(part['p'],6); off=((cloth[i]-part['p'][:,None])*part['n'][:,None]).sum(2).max(1); open_=(d[:,0]>.024)|(off<-.012)
    t=part['t']; near=cKDTree(part['p'][open_][::7]).query(part['p'],distance_upper_bound=.06)[0]<.06; used,t=cut(part['p'],t,near[t].all(1)); out=dict(part,t=t)
    for k in ('p','n','j','w','rest','regions','ids'): out[k]=part[k][used]
    if 'shapes' in part: out['shapes']={k:v[used] for k,v in part['shapes'].items()}
    return out
def corners(edges,eye,ball,k):
    """What fills the corners of an eye, where the lids are wider than the ball: at the nose a small
    red lump on a fold, at the temple the white of the eye. Each is a sheet that begins in
    the small hollow behind the corner, meets the ball at its side and ends in it."""
    up,low=(e[0]*1000-eye*1000 for e in edges); R=ball*1000+.06; out={}; many,rows=25,17
    def along(e,t): i=np.arange(len(e)); return np.stack([np.interp(t*(len(e)-1),i,e[:,c]) for c in range(3)],-1)
    s=np.linspace(-.25,1.25,rows); g=np.linspace(0,1,many)
    for name,ends,inner in ((' out',(0.,.30),False),('',(1.,.66),True)):
        a,b,a2,b2=along(up,ends[0]),along(low,ends[0]),along(up,ends[1]),along(low,ends[1]); way=(a+b-a2-b2)/2; way=way/np.linalg.norm(way)
        P=a+(b-a)*s[:,None]+way*1.3+[0,2.1 if inner else 1.7,0]; z_end=a2[2]+(b2[2]-a2[2])*s; q=np.zeros((many,rows,3))
        for i,f in enumerate(g):
            z=P[:,2]+(z_end-P[:,2])*f; r=np.sqrt(np.maximum(.01,R*R-z*z)); D=np.hypot(P[:,0],P[:,1]); u=P[:,:2]/D[:,None]; turn=math.radians(13 if inner else 11); c=np.full(len(z),math.cos(turn)); h=np.full(len(z),math.sin(turn))
            # A little further to the front than the corner itself lies, seen from the middle of the ball.
            T=[r[:,None]*(c[:,None]*u+m*h[:,None]*np.stack([-u[:,1],u[:,0]],1)) for m in (1,-1)]; T=np.where((T[0][:,1]<T[1][:,1])[:,None],T[0],T[1]); w=min(1,f/.8); xy=P[:,:2]*(1-w)+T*w
            if f>.8: d=(T-P[:,:2]); d=d/np.maximum(1e-6,np.linalg.norm(d,axis=1,keepdims=True)); xy=xy+d*(f-.8)/.2*1.2-T/np.linalg.norm(T,axis=1,keepdims=True)*.35*(f-.8)/.2
            q[i]=np.c_[xy,z]
        G,S_=np.meshgrid(g,s,indexing='ij'); q[...,1]+=1.2*np.maximum(0,np.abs(S_-.5)-.55)/.2
        z_=np.zeros((many,rows,8)); z_[...,7]=.8; z_[...,1]=.30; z_[...,4]=.16
        if inner:
            lump=np.exp(-((G-.36)/.14)**2-((S_-.55)/.30)**2); rim=np.exp(-((G-.60)/.07)**2); q[...,1]-=.65*lump+.12*rim; z_[...,0]=.15+.55*np.clip(1.3*lump,0,1); z_[...,1]=.5+.4*lump; z_[...,7]=.75-.3*lump; z_[...,4]=.26-.10*lump
        p_=(q.reshape(-1,3)+eye*1000)/1000; i=np.arange(many-1)[:,None]*rows; j=np.arange(rows-1); f=np.stack([i+j,i+rows+j,i+rows+j+1,i+j+1],-1).reshape(-1,4)
        if normals(p_,f)[:,1].mean()>0: f=f[:,::-1]
        out[name]=(p_,f,np.clip(z_.reshape(-1,8),0,1))
    return out
def near_eye(p,edge,k,eye):
    """Where points lie over the upper lid: 0 at the inner corner to 1 at the outer one, and
    how many millimetres above its edge. k: 1 for her left eye, -1 for the right one."""
    e=edge*1000; x=e[:,0]*k; o=np.argsort(x); X=p[:,0]*1000*k; t=(X-x[o[0]])/(x[o[-1]]-x[o[0]])
    return t,p[:,2]*1000-np.interp(X,x[o],e[o,2])
def fold_high(t,above):
    """How high the fold of the upper lid runs over its edge. Near the nose it comes down to it."""
    return above*np.interp(t,[-.05,.10,.32,.60,.85,1.08],[.35,.66,.97,1.,.93,.70])
def fold_shown(t): return smooth(-.04,.10,t)*smooth(1.14,.98,t)
def fold(d,n,edges,look):
    """The fold that an open eye has above its upper lid: a soft groove, and the lid below it a little fuller."""
    above,deep=float(look.get('above',2.8)),float(look.get('deep',.45)); v=d['p3'].copy()
    for s,k in (('L',1),('R',-1)):
        edge=edges[s][0][0]; c=d['eye'+s]; by=np.where((np.linalg.norm(v-c,axis=1)<.030)&(v[:,1]<c[1]-.002)&(np.linalg.norm(v-c,axis=1)>.0124))[0]; t,up=near_eye(v[by],edge,k,c); h=fold_high(t,above); on=fold_shown(t)*(up>.3)
        v[by]+=n[by]*((-np.exp(-((up-h)/.75)**2)+.35*np.exp(-((up-h+1.5)/.9)**2))*on*deep/1000)[:,None]
    return v
def cavities(p,n,q,M,kinds):
    """The inside of the nostrils: skin from which hardly any way leads out into the open.
    Little light comes in there, and it is red and moist. Marked as scalp and wet together."""
    from scipy.spatial import cKDTree
    mm=p*1000; w=M['wing']; near=np.where((np.abs(mm[:,0])<26)&(np.abs(mm[:,2]-w[2])<17)&(mm[:,1]<w[1]+22))[0]; box=near[(np.abs(mm[near,0])<15)&(np.abs(mm[near,2]-w[2])<12)&(mm[near,1]<w[1]+14)]
    if not len(box): return kinds
    tree=cKDTree(mm[near]); k=np.arange(36)+.5; up=1-2*k/36; r=np.sqrt(1-up*up); a=k*2.39996; ways=np.stack([r*np.cos(a),r*np.sin(a),up],1); shut=np.zeros(len(box)); seen=np.zeros(len(box))
    for d in ways:
        # Steps of 0.7 mm along one way, until skin is in it.
        c=n[box]@d; go=np.where(c>.15)[0]; seen[go]+=c[go]; left=go
        for s in np.arange(1.4,15.,.7):
            if not len(left): break
            hit=tree.query(mm[box[left]]+n[box[left]]*.4+d*s,distance_upper_bound=.55)[0]<.55; shut[left[hit]]+=c[left[hit]]; left=left[~hit]
    mark=np.zeros(len(p)); mark[box]=.62*smooth(.40,.68,shut/np.maximum(seen,1e-6))
    # Even over about a millimetre.
    many=np.maximum(1,np.bincount(q.ravel(),minlength=len(p)))
    for _ in range(4): mark=.4*mark+.6*np.bincount(q.ravel(),np.repeat(mark[q].mean(1),4),len(p))/many
    kinds=kinds.copy(); kinds[:,4]=np.maximum(kinds[:,4],mark); kinds[:,7]=np.maximum(kinds[:,7],.45*mark); return kinds
def nostrils(p,q,kinds,size,soft):
    """Smaller openings with a round rim. The base head has them wide and with a hard double edge.
    size: against the usual one. soft: how far the rim is rounded, 0 to 1."""
    from scipy.spatial import cKDTree
    v=p*1000; mark=kinds[:,4]*(kinds[:,7]>.02); box=(np.abs(v[:,0])<24)&(np.abs(v[:,2]-v[mark>.3][:,2].mean())<16)&(v[:,1]<v[mark>.3][:,1].max()+12); far=np.full(len(v),99.)
    for side in (1,-1):
        rim=box&(mark>.16)&(mark<.5)&(v[:,0]*side>1)
        if rim.sum()<8: continue
        c=v[rim].mean(0); by=np.where(box&(v[:,0]*side>.0))[0]; e=v[by]-c; r=np.linalg.norm(e,axis=1); v[by]-=e*((1-size)*np.exp(-(r/6.5)**2)*smooth(0,2.5,v[by,0]*side))[:,None]; far[by]=np.minimum(far[by],cKDTree(v[rim]).query(v[by])[0])
    pull=(.75*soft*np.exp(-(far/3.3)**2))[:,None]; count=np.maximum(1,np.bincount(q.ravel(),minlength=len(v)))[:,None]; near=np.isin(q,np.where(far<10)[0]).any(1); f=q[near]; some=np.unique(f); n_=np.bincount(f.ravel(),minlength=len(v))
    for _ in range(18):
        # Each point goes toward the middle of the small faces around it.
        m=v[f].mean(1); s=np.stack([np.bincount(f.ravel(),np.repeat(m[:,c],4),len(v)) for c in range(3)],1)[some]/n_[some,None]; whole=(n_[some]==count[some,0])[:,None]; v[some]+=(s-v[some])*pull[some]*whole
    return v/1000
def unit_(v): return v/np.maximum(1e-12,np.linalg.norm(v))
def unit_rows(v): return v/np.maximum(1e-12,np.linalg.norm(v,axis=1,keepdims=True))

def person(source,sex,out,whole=True,size=.8,renderer=None,drape=None,look={}):
    d=load(source,sex); M=dict(MALE if sex=='male' else FEMALE,brow_wide=look.get('brows',{}).get('wide',1),flush=look.get('flush',1),lip_red=look.get('lip_red',0),lips=look.get('lips',1),nose_red=look.get('nose_red',1))
    p=d['p3']; q=d['lv3'].reshape(-1,4); area=sets_at(d,3); n=d['n3']=normals(p,q); kinds=regions(p,q,area,d,M)
    dz=M['eye']-MALE['eye']
    for k in ('p3','p2'): d[k]=pull(d[k],UNEVEN,dz)
    for side in 'LR': d['eye'+side]=pull(d['eye'+side][None],UNEVEN,dz)[0]
    # A description pulls the face further, both sides alike where it says so.
    own=[(a,b,c) for a,b,c in look.get('face',[])]; own+=[((-a[0],a[1],a[2]),(-b[0],b[1],b[2]),c) for a,b,c in own if a[0]>0]
    if own:
        for k in ('p3','p2'): d[k]=pull(d[k],own)
        # The ball of the eye keeps its shape and follows as one piece.
        for side in 'LR': d['eye'+side]=pull(d['eye'+side][None],[x for x in own if not look.get('fixed_eyes')])[0]
    if 'warp' in look:
        # The edges of the lids are known on the base head. They go along, nobody looks for them again.
        n_=normals(d['p3'],q); carried={s:[(warp(e,look['warp'],M['eye']),way) for e,way in lids(d['p3'],n_,d['eye'+s],k)] for s,k in (('L',1),('R',-1))}
        # A larger ball lies deeper, so that its front stays where it was.
        for side in 'LR': d['eye'+side]=d['eye'+side]+[0,(look.get('ball',1.)-1)*.012,0]
        for k in ('p3','p2'): d[k]=warp(d[k],look['warp'],M['eye'])
        for side in 'LR': d['eye'+side]=warp(d['eye'+side][None],look['warp'],M['eye'])[0]
    if look.get('ears'):
        # Larger or smaller ears, grown from where they meet the cheek.
        for k,l in (('p3',3),('p2',2)):
            v=d[k]; f=d['lv%d'%l].reshape(-1,4); mine=np.zeros(len(v),bool); mine[f[np.isin(sets_at(d,l),EARS)].ravel()]=True
            for side in (1,-1):
                e=v[mine&(v[:,0]*side>0)]; root=np.array([np.percentile(e[:,0]*side,8)*side,np.percentile(e[:,1],12),np.percentile(e[:,2],12)]); far=np.linalg.norm((v-e.mean(0))/[.020,.030,.042],axis=1); w=np.where(mine,1.,smooth(1.5,.95,far))*(v[:,0]*side>0)*(far<1.6); v=v+(v-root)*((look['ears']-1)*w)[:,None]
            d[k]=v
    p=d['p3']; n=normals(p,q); eyes=[('L',1),('R',-1)]; edges={s:lids(p,n,d['eye'+s],k) for s,k in eyes}
    shut=lambda s,k,much:closing(p,d['eye'+s],k,edges[s],much)
    # Awake but at ease: the lids rest a little lower than in a scan.
    p=d['p3']=p+sum(shut(s,k,look.get('lids',.10)) for s,k in eyes); n=normals(p,q); edges={s:lids(p,n,d['eye'+s],k) for s,k in eyes}
    if 'warp' in look and not look.get('lids'): edges=carried
    shapes={}
    for s,k in eyes: shapes['blink_%s_half'%s]=shut(s,k,.5); shapes['blink_%s'%s]=shut(s,k,1)
    big=look.get('eye_size',1)
    if big!=1:
        # Larger eyes: ball, lids and lashes grow together, and the skin around gives way.
        def grow(v):
            for s in 'LR': w=v-d['eye'+s]; r=np.linalg.norm(w,axis=-1,keepdims=True); v=v+w*(big-1)*smooth(.030,.0145,r)
            return v
        wide=grow(p); shapes={k:grow(p+v)-wide for k,v in shapes.items()}; edges={s:[(grow(e),way) for e,way in edges[s]] for s in 'LR'}; p=d['p3']=wide; d['p2']=grow(d['p2']); n=normals(p,q)
    if look.get('fold'): d['p3']=fold(d,n,edges,look['fold']); p=d['p3']; n=normals(p,q)
    if look.get('warp') and not look.get('stylise'): kinds=cavities(p,n,q,dict(M,wing=tuple(np.array(look.get('places',{}).get('wing_L',M['wing'])))),kinds)
    if look.get('nostrils') and look.get('warp') and not look.get('stylise'): d['p3']=nostrils(p,q,kinds,float(look['nostrils'].get('size',1)),float(look['nostrils'].get('soft',.6))); p=d['p3']; n=normals(p,q)
    if look.get('lash_line'):
        # Where the lashes stand close, the rim of the upper lid is dark between their roots.
        for s,k in eyes: by=np.where((np.linalg.norm(p-d['eye'+s],axis=1)<.020)&(p[:,1]<d['eye'+s][1]-.004))[0]; t_,up_=near_eye(p[by],edges[s][0][0],k,d['eye'+s]); low=edges[s][1][0]*1000; x_=low[:,0]*k; o_=np.argsort(x_); under=p[by,2]*1000-np.interp(p[by,0]*1000*k,x_[o_],low[o_,2]); on_=float(look['lash_line'])*smooth(-.1,.9,under-np.abs(up_))*smooth(.95,.40,up_)*smooth(.06,.22,t_)*smooth(1.08,1.,t_); kinds=kinds.copy(); kinds[by,4]=np.maximum(kinds[by,4],on_); kinds[by,7]=np.maximum(kinds[by,7],.45*on_); rim_=look.get('lower_rim',.3)*smooth(.9,.1,np.abs(under))*smooth(1.,2.,up_*-1); kinds[by,4]=np.maximum(kinds[by,4],rim_*(kinds[by,7]>.1))
    kept=d['p3'].copy()
    if look.get('stylise'):
        # Drawn proportions. The skin remembers where it was, so its colours go along.
        import film_style as Style
        kind,much=look['stylise'].get('kind','anime'),float(look['stylise'].get('much',1)); import os; look['tint']=look['stylise'].get('paint') and os.path.basename(Style.paint(look,M,os.path.join(look.get('folder','.'),look['stylise']['paint']),look.get('draw',{}))) or look.get('tint'); edges=Style.head(d,M,kind,much,look,edges); p=d['p3']; n=normals(p,q); shapes={k:v for k,v in shapes.items()}; look['body']=Style.body(look.get('body',{}),kind,much)
    if look.get('body') and whole:
        import film_shape as Build
        move=Build.shape(d,M,look['body'],lambda v,w,names:shoulders(v,w,names,dz)); p=d['p3']; n=normals(p,q); shapes={k:v*d['head'][1] for k,v in shapes.items()}; edges={s:[(move(e),way) for e,way in edges[s]] for s in 'LR'}; big*=d['head'][1]
    body=dressed(d,sex,size,renderer,drape,look) if whole else None
    mm=p*1000; low=dz/1000; joints=body[0] if whole else [('Hips',None,(0,0,.93)),('Chest','Hips',(0,.0,1.28+low)),('Neck','Chest',(0,.022,1.425+low)),('Head','Neck',(0,-.032,1.532+low)),
        ('Eye_L','Head',d['eyeL']),('Eye_R','Head',d['eyeR'])]
    names=[j[0] for j in joints]
    def bones(v):
        head,neck=throat(v,dz); return weights([('Head',head),('Neck',neck),('Chest',1-head-neck)],len(v))
    def weights(columns,count):
        j=np.zeros((count,4),int); w=np.zeros((count,4))
        for k,(name,v) in enumerate(columns): j[:,k]=names.index(name); w[:,k]=v
        return j,w
    j,w=bones(p)
    first=d.get('o3',p); bare=np.isin(area,(17,22,7,8,2,3,4,5))|((area==1)&((first[q,2]*1000>(1290 if whole else 1345)+dz).all(1)))
    if whole:
        import film_body as B
        j,w=B.strongest(shoulders(first,B.lift(d,3,body[1]),names,dz))
    # Colours and pores lie on the skin as it was before any drawing.
    rest_=p if not look.get('stylise') else kept
    used,t=cut(p,q,bare); parts=[dict(name='Skin',ids=used,p=p[used],n=n[used],j=j[used],w=w[used],rest=gl(rest_[used]),regions=kinds[used],t=tri(t),shapes={k:v[used] for k,v in shapes.items()})]
    d.setdefault('head',(np.zeros(3),1.))
    if look.get('tint'):
        import trace_skin as K, os
        parts[0]['tint']=(open(os.path.join(look.get('folder','.'),look['tint']),'rb').read(),dict(axis=K.AXIS,low=M['eye']/1000-K.LOW,tall=K.TALL,turn=K.TURN) if look.get('stylise') else dict(axis=K.AXIS*d['head'][1]-d['head'][0][1],low=(M['eye']/1000-K.LOW)*d['head'][1]+d['head'][0][2],tall=K.TALL*d['head'][1],turn=K.TURN))
    own_=look.get('iris',1.)/look.get('ball',1.); bp,bq,bn=eyeball(iris=own_); usual=eyeball()[0]
    if abs(own_-1)>1e-6:
        # The colours know only the usual eye: every ring keeps its colour and moves outward.
        a=np.arctan2(np.hypot(bp[:,0],bp[:,1]),bp[:,2]); edge_=lambda f:math.asin(min(.99,.00585*f/.012)); b=np.interp(a,[0,edge_(own_),math.pi],[0,edge_(1.),math.pi]); ring=np.arctan2(np.hypot(usual[:,0],usual[:,1]),usual[:,2]).reshape(-1,96)[:,0]; far=np.linalg.norm(usual,axis=1).reshape(-1,96)[:,0]; r=np.interp(b,ring,far); c=np.hypot(bp[:,0],bp[:,1]); usual=np.stack([r*np.sin(b)*bp[:,0]/np.maximum(c,1e-9),r*np.sin(b)*bp[:,1]/np.maximum(c,1e-9),r*np.cos(b)],1)
    for side in 'LR':
        # The ball looks along z in its own places. Each eye turns in a little to meet the other.
        # The line of sight is not the middle line of the eye: the iris stands a few degrees further
        # out than where somebody looks. "gaze": [out, up] says by how many, or a face squints a little.
        out_,up_=look.get('gaze',(0,0)); a=math.radians((-1.6+out_)*(1 if side=='L' else -1)); b_=math.radians(up_); aim=np.array([[math.cos(a),0,math.sin(a)],[0,1,0],[-math.sin(a),0,math.cos(a)]])@np.array([[1,0,0],[0,math.cos(b_),math.sin(b_)],[0,-math.sin(b_),math.cos(b_)]])
        at=bp@aim.T*big*look.get('ball',1.); un=bn@aim.T; to=lambda v:np.stack([v[:,0],-v[:,2],v[:,1]],1)
        jj=np.zeros((len(bp),4),int); jj[:,0]=names.index('Eye_'+side); ww=np.zeros((len(bp),4)); ww[:,0]=1
        if look.get('warp') and not look.get('stylise'):
            for name,(q_,f_,z_) in corners(edges[side],d['eye'+side],12.*big*look.get('ball',1.)/1000,1 if side=='L' else -1).items():
                j0=np.zeros((len(q_),4),int); j0[:,0]=names.index('Head'); w0=np.zeros((len(q_),4)); w0[:,0]=1; parts.append(dict(name='Skin corner '+side+name,ids=np.arange(len(q_)),p=q_,n=normals(q_,f_),j=j0,w=w0,rest=gl(q_),regions=z_,t=tri(f_)))
        if look.get('stylise'):
            # A drawn figure has painted plates for eyes. They belong to the head.
            q_,o_,r_,f_=(plates_:=Style.plates(d,edges,look,look['stylise'].get('kind','anime'),float(look['stylise'].get('much',1))))[side]; j0=np.zeros((len(q_),4),int); j0[:,0]=names.index('Head'); w0=np.zeros((len(q_),4)); w0[:,0]=1; parts.append(dict(name='Eye_'+side,p=q_,n=o_,j=j0,w=w0,rest=r_,t=tri(f_))); continue
        parts.append(dict(name='Eye_'+side,p=to(at)+d['eye'+side],n=to(un),j=jj,w=ww,rest=usual,t=tri(bq)))
    if whole:
        parts+=limbs(d,body[1],joints,p,n,q,area,sex)+(soles(d,body[1],joints,p,n,q,area) if look.get('feet')=='bare' else []); cloth=np.concatenate([x['p'] for x in body[3] if 'net' in x]); parts=[bared(x,cloth) if x['name'].startswith('Skin') and not (x['name']=='Skin' and look.get('open_neck')) else x for x in parts]+body[3]
    for part in [] if whole else shirt(d,*((.055,.065,.085,.92),) if sex=='male' else ((.30,.27,.24,.92),dz,1398)):
        part['j'],part['w']=bones(part['p']); part['w'][:,1]*=.6; part['w']/=part['w'].sum(1,keepdims=True); parts.append(part)
    places=lambda v:np.round(gl(v),6).tolist()
    edges={side:[dict(edge=places(e),way=places(w)) for e,w in edges[side]] for side in 'LR'}
    # Where the head of the base body went, for cameras that were found on it.
    at_,large=d.get('head',(np.zeros(3),1.)); extras=dict(standing=float(p[:,2].max()),head=[float(v) for v in gl(np.asarray(at_))]+[float(large)],lids=edges,look={k:look[k] for k in ('brows','hair','lashes','fold','down','stylise','locks','lock_share','lock_from','hair_outline') if k in look}); poses=None
    if whole:
        import film_shoes as S, film_pose as P
        extras.update(under=body[2],sole=0 if look.get('feet')=='bare' else S.SOLE); 
        # How far hips, thighs and the clothes on them reach to the side, for the arms.
        x=gl(p[np.unique(q[np.isin(area,(1,18,19,23,24))])]); hs=np.arange(.60,1.12,.01); reach=np.array([np.abs(x[np.abs(x[:,1]-h)<.008][:,0]).max() for h in hs])+.011
        def poses(s,doc):
            P.stand(s,doc,joints,(hs,reach),5. if sex=='male' else 9.)
            # A recorded performance, done with this body's own bones.
            if look.get('perform'): P.perform(s,doc,joints,look['perform'],sole=extras['sole'])
    d['body']=body
    if out is None: return parts,joints,extras,d
    Glb().write(out,parts,joints,extras,poses)
    print(out,[(x['name'],len(x['p']),len(x['t'])) for x in parts])
if __name__=='__main__':
    a=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:]
    # --bust builds only head and shoulders; --fine 0.7 sets how fine the cloth is, in
    # centimetres; --drape FILE keeps the settled cloth there, for a second run.
    at=lambda k,x:float(a[a.index(k)+1]) if k in a else x
    # --look FILE describes another person in JSON: clothes, feet, face, brows, jewellery.
    look=json.load(open(a[a.index('--look')+1],encoding='utf8')) if '--look' in a else {}
    if '--perform' in a: look['perform']=a[a.index('--perform')+1]
    if '--look' in a: import os; look['folder']=os.path.dirname(os.path.abspath(a[a.index('--look')+1]))
    person(a[0].replace('\\','/'),a[1],a[2],'--bust' not in a,at('--fine',.8),None,a[a.index('--drape')+1] if '--drape' in a else None,look)

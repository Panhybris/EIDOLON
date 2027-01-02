"""Draws a built person by hand, so to speak: ink lines and flat colours from the real body.

    python tools/draw_person.py PERSON.glb LOOK.json OUT.ink [--turns 0,-35,-90,180] [--clip stand] [--at 3.2]

Nothing is filtered out of a finished picture. The body stands in front of a flat camera, and
from its shape come the lines (where one thing stands before another), the flat colours and one
step of shadow. So hands, feet and posture are right from every side and in every movement. The
result is the same file that tools/trace_drawing.py makes, and film/tools/drawn.js paints it.

"drawing" in LOOK.json says how it is drawn: "line" how thick, "ink" how dark the lines are,
"shadow" how much of the body lies in shadow, "light" where the light comes from.
"""
import json,math,os,sys
import numpy as np
import numba as nb
from scipy import ndimage as I
import trace_drawing as T, draw_head as Head
S=3            # fine points in one point of the drawing
TALL=1000.     # points of the drawing in the height of the person
TYPES={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}; WIDE={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
unit=lambda v:v/np.maximum(1e-12,np.linalg.norm(v,axis=-1,keepdims=True))

class Person:
    """A person out of a GLB file: its parts, its bones, and where they are at a moment."""
    def __init__(s,path):
        b=open(path,'rb').read(); n=int.from_bytes(b[12:16],'little'); s.doc=json.loads(b[20:20+n]); s.raw=b[28+n:]; s.extras=s.doc['extras']; s.nodes=s.doc['nodes']; s.name={x['name']:i for i,x in reversed(list(enumerate(s.nodes)))}; s.up={k:i for i,x in enumerate(s.nodes) for k in x.get('children',[])}; skin=s.doc['skins'][0]; s.joints=skin['joints']; s.back=s.get(skin['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1); s.parts=[]
        for x in s.nodes:
            if 'mesh' not in x: continue
            p=s.doc['meshes'][x['mesh']]['primitives'][0]; a=p['attributes']; J=[s.get(a[k]) for k in ('JOINTS_0','JOINTS_1') if k in a]; W=[s.get(a[k]) for k in ('WEIGHTS_0','WEIGHTS_1') if k in a]; m=s.doc['materials'][p['material']].get('pbrMetallicRoughness',{}).get('baseColorFactor',[.8,.8,.8,1]); s.parts.append(dict(name=x['name'],p=s.get(a['POSITION']).astype('f8'),t=s.get(p['indices']).reshape(-1,3).astype('i8'),j=np.concatenate(J,1).astype('i8'),w=np.concatenate(W,1),colour=m[:3]))
        for x in s.parts: x['piece']=s.pieces(x) if not x['name'].startswith(('Skin','Eye')) else np.zeros(len(x['t']),int)
        s.clips={c['name']:c for c in s.doc.get('animations',[])}
    def pieces(s,x):
        """Clothes are sewn from pieces that share no point. Each triangle learns which one it belongs
        to. Long thin ones are cords. They become a part of their own."""
        from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components as joined
        t,n=x['t'],len(x['p']); k,l=joined(coo_matrix((np.ones(2*len(t),np.int8),(np.r_[t[:,0],t[:,1]],np.r_[t[:,1],t[:,2]])),(n,n)),False); o=np.argsort(l,kind='stable'); at=np.searchsorted(l[o],np.arange(k)); lo=np.minimum.reduceat(x['p'][o],at); size=np.sort(np.maximum.reduceat(x['p'][o],at)-lo,1); cord=(size[:,0]<.014)&(size[:,2]>.06); x['cord']=cord[l[t[:,0]]]; return l[t[:,0]]
    def get(s,i):
        a=s.doc['accessors'][i]; v=s.doc['bufferViews'][a['bufferView']]; t=TYPES[a['componentType']]; n=WIDE[a['type']]; at=v.get('byteOffset',0)+a.get('byteOffset',0); step=v.get('byteStride',0); size=np.dtype(t).itemsize*n
        if step and step!=size: q=np.ndarray((a['count'],n),t,s.raw,at,(step,np.dtype(t).itemsize)).copy()
        else: q=np.frombuffer(s.raw,t,a['count']*n,at).reshape(a['count'],n).copy()
        return q/np.iinfo(t).max if a.get('normalized') else q
    def pose(s,clip=None,t=0.,turns={},aim={}):
        """World places of all bones. turns: a matrix for a bone that is turned by hand. aim: for a
        bone the next one and the angle from straight down, forward plus, as seen from the side."""
        R={}; M={}
        if clip:
            c=s.clips[clip]
            for h in c['channels']:
                a=c['samplers'][h['sampler']]; x=s.get(a['input'])[:,0]; y=s.get(a['output']); u=min(max(t,x[0]),x[-1]); i=max(0,min(len(x)-2,int(np.searchsorted(x,u,'right'))-1)); f=(u-x[i])/max(1e-9,x[i+1]-x[i]); q=y[i+1]*(-1 if h['target']['path']=='rotation' and (y[i]*y[i+1]).sum()<0 else 1); v=y[i]*(1-f)+q*f; R.setdefault(h['target']['node'],{})[h['target']['path']]=unit(v) if h['target']['path']=='rotation' else v
        def at(i):
            if i in M: return M[i]
            x={**{k:s.nodes[i][k] for k in ('translation','rotation','scale') if k in s.nodes[i]},**R.get(i,{})}; m=np.eye(4); a,b,c,d=x.get('rotation',(0,0,0,1)); m[:3,:3]=np.array([[1-2*(b*b+c*c),2*(a*b-c*d),2*(a*c+b*d)],[2*(a*b+c*d),1-2*(a*a+c*c),2*(b*c-a*d)],[2*(a*c-b*d),2*(b*c+a*d),1-2*(a*a+b*b)]])*np.array(x.get('scale',(1,1,1))); m[:3,3]=x.get('translation',(0,0,0)); k=s.nodes[i]['name']
            if k in turns: m=m@turns[k]
            m=(at(s.up[i])@m) if i in s.up else m
            if k in aim:
                end,want=aim[k]; d=(m@np.r_[s.nodes[s.name[end]].get('translation',[0,0,0]),1.])[:3]-m[:3,3] if isinstance(end,str) else m[:3,:3]@np.array(end,float); u=math.radians(want)-math.atan2(d[2],-d[1]); q=np.eye(4); q[1:3,1:3]=[[math.cos(u),math.sin(u)],[-math.sin(u),math.cos(u)]]; w=m[:3,3].copy(); m=q@m; m[:3,3]=w
            M[i]=m; return m
        return [at(i) for i in range(len(s.nodes))]
    def stand(s,M):
        """All points of all parts for these bones, with the ground at zero."""
        B=np.stack([M[j] for j in s.joints])@s.back; out=[]
        for x in s.parts: A=np.einsum('nk,nkij->nij',x['w'],B[x['j']][...,:3,:]); out.append(np.einsum('nij,nj->ni',A[...,:3],x['p'])+A[...,3]+[0,s.extras.get('sole',0),0])
        return out

@nb.njit(cache=True)
def _draw(t,x,y,z,who,depth,pick,bary,W,H):
    """Flat projection with a depth buffer. Keeps which triangle is in front, and where in it."""
    for i in range(len(t)):
        a,b,c=t[i]; x0,y0,x1,y1,x2,y2=x[a],y[a],x[b],y[b],x[c],y[c]; l=max(0,int(math.ceil(min(x0,x1,x2)-.5))); r=min(W-1,int(math.floor(max(x0,x1,x2)-.5))); o=max(0,int(math.ceil(min(y0,y1,y2)-.5))); u=min(H-1,int(math.floor(max(y0,y1,y2)-.5)))
        if l>r or o>u: continue
        d=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0)
        if d==0: continue
        for v in range(o,u+1):
            for h in range(l,r+1):
                px,py=h+.5,v+.5; p=((x1-px)*(y2-py)-(x2-px)*(y1-py))/d; q=((x2-px)*(y0-py)-(x0-px)*(y2-py))/d; s=1-p-q
                if p<-1e-9 or q<-1e-9 or s<-1e-9: continue
                e=p*z[a]+q*z[b]+s*z[c]
                if e>depth[v,h]: depth[v,h]=e; pick[v,h]=i+who; bary[v,h,0]=p; bary[v,h,1]=q
@nb.njit(cache=True,parallel=True)
def _mix(t,f,pick,bary):
    """A value of the points, spread over the picture."""
    H,W=pick.shape; n=f.shape[1]; o=np.zeros((H,W,n),np.float32)
    for v in nb.prange(H):
        for h in range(W):
            i=pick[v,h]
            if i<0: continue
            p,q=bary[v,h]; r=1-p-q; a,b,c=t[i]
            for k in range(n): o[v,h,k]=p*f[a,k]+q*f[b,k]+r*f[c,k]
    return o
@nb.njit(cache=True,parallel=True,fastmath=True)
def _blur(f,k):
    H,W=f.shape; r=len(k)//2; g=np.empty((H,W),np.float32); o=np.empty((H,W),np.float32)
    for y in nb.prange(H):
        for x in range(W):
            a=np.float32(0)
            if x>=r and x<W-r:
                for i in range(-r,r+1): a+=k[i+r]*f[y,x+i]
            else:
                for i in range(-r,r+1): a+=k[i+r]*f[y,min(W-1,max(0,x+i))]
            g[y,x]=a
    for y in nb.prange(H):
        o[y]=0
        for i in range(-r,r+1):
            q=g[min(H-1,max(0,y+i))]; c=k[i+r]
            for x in range(W): o[y,x]+=c*q[x]
    return o
def blur(f,s): r=max(1,int(3*s+.5)); k=np.exp(-.5*(np.arange(-r,r+1)/s)**2).astype(np.float32); return _blur(np.ascontiguousarray(f,dtype=np.float32),k/k.sum())
def normals(p,t):
    c=np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]]); n=np.stack([sum(np.bincount(t[:,j],c[:,k],len(p)) for j in range(3)) for k in range(3)],1); return unit(n)
def soft(f,m,s):
    """A blur that stays inside a mask."""
    w=blur(m.astype(np.float32),s); return blur(np.where(m,f,0).astype(np.float32),s)/np.maximum(w,1e-4)
def rings(f,level=0.,least=1.5,tol=.03,smooth=.5):
    """The closed outlines of a field, in points of the drawing."""
    return [T.few(T.relax((p-2+.5)/S,smooth,True),tol,True) for p in T.loops(np.pad(f.astype(float),2,constant_values=level-1),level) if abs(T.area(p))>S*S*least]
def deeper(c,k=.62,turn=.10,warm=False):
    """The colour of a thing in shadow: darker, a little cooler and stronger, never grey."""
    l=T.lab(np.array([c]))[0]/T.HUE
    if warm: return T.rgb(((l*[.845,1,1.0]+[0,.050,.020])*T.HUE)[None])[0]   # light goes through skin, so its shadow is red
    l=l*[k,k*.98,k*.98]+[0,0,0]; l[1]+=turn*.06; l[2]-=turn*.16; l[1:]*=1.10; return T.rgb((l*T.HUE)[None])[0]

def draw(person,M,turn,look,ready=None):
    """One drawing of the person, seen from one side. ready: the hair, when it is made already."""
    D=look.get('drawing',{}); P=person.stand(M); locks,K=ready or Head.hair(person,M,P,look); own_parts=len(person.parts); parts=[dict(x,p=p) for x,p in zip(person.parts,P)]+list(locks); a=math.radians(turn); R=np.array([[math.cos(a),0,math.sin(a)],[0,1,0],[-math.sin(a),0,math.cos(a)]]); k=TALL/person.extras['standing']*S
    for x in parts:
        if x.get('cord') is not None and x['cord'].any(): x['p']=x['p'].copy(); u=np.unique(x['t'][x['cord']]); x['p'][u]+=normals(x['p'],x['t'])[u]*.0022+[0,0,.0015]
    V=[x['p']@R.T for x in parts]; allv=np.concatenate(V); pad=14*S; x0,x1=allv[:,0].min()*k-pad,allv[:,0].max()*k+pad; top=allv[:,1].max()*k+pad; low=min(0,allv[:,1].min()*k)-pad; W,H=int(x1-x0),int(top-low); depth=np.full((H,W),-9e9); pick=np.full((H,W),-1,np.int64); bary=np.zeros((H,W,2)); own=[]; tris=[]; o=0; base=0
    piece=[]
    for i,(x,v) in enumerate(zip(parts,V)):
        piece.append(x['piece']+1000*i if 'piece' in x else np.full(len(x['t']),1000*i))
        if i==own_parts: bare=depth.copy()   # the body without its hair, for the face
        _draw(x['t'],v[:,0]*k-x0,top-v[:,1]*k,v[:,2]*1.,base,depth,pick,bary,W,H); tris.append(x['t']+o); o+=len(v); base+=len(x['t']); own+=[i]*len(x['t'])
    if len(parts)==own_parts: bare=depth
    tris=np.concatenate(tris); own=np.array(own); body=pick>=0; part=np.where(body,own[np.maximum(pick,0)],-1); n=_mix(tris,np.concatenate([normals(v,x['t']) for v,x in zip(V,parts)]).astype(np.float32),pick,bary); n=np.where(n[...,2:]<0,-n,n)
    piece=np.where(body,np.concatenate(piece)[np.maximum(pick,0)],-1)
    # What is one thing in the drawing: all skin together, each garment, each lock of hair.
    kinds=[]; kind_of=[]
    for x in parts: g=x.get('kind') or ('skin' if x['name'].startswith(('Skin','Eye')) else x['name']); kinds.append(g) if g not in kinds else None; kind_of.append(kinds.index(g))
    thing=np.where(body,np.array(kind_of)[np.maximum(part,0)],-1); string=np.concatenate([x.get('cord',np.zeros(len(x['t']),bool)) for x in parts])
    if string.any(): thing=np.where(body&string[np.maximum(pick,0)],len(kinds),thing); kinds.append('cords'); parts=parts+[dict(name='cords',colour=[.93,.90,.89],p=np.zeros((0,3)),t=np.zeros((0,3),int))]; kind_of.append(len(kinds)-1); V=V+[np.zeros((0,3))]
    z=np.where(body,depth,-9.)
    # Lines. Where the depth jumps, the nearer thing has an edge. The line is as strong as the jump.
    strong=np.zeros((H,W),np.float32); wide=float(D.get('line',1.)); outer=2.5*wide; inner=1.75*wide; seam=1.25*wide; group=np.array([x.get('lock',-1) for x in parts]); lock=np.where(body,group[np.maximum(part,0)],-1)
    for dy,dx in ((0,1),(0,-1),(1,0),(-1,0)):
        zz=np.roll(z,(dy,dx),(0,1)); tt=np.roll(thing,(dy,dx),(0,1)); jump=z-zz; slope=np.abs(n[...,0] if dx else n[...,1])/np.maximum(n[...,2],.12)/k; hh=thing==(kinds.index('hair') if 'hair' in kinds else -9); w=np.where(tt<0,outer,np.where(hh&(tt==thing),.78*inner*T_(.0035,.011,jump-1.6*slope)*(lock!=np.roll(lock,(dy,dx),(0,1))),inner*T_(.006,.022,jump-2.5*slope))); w=np.where((tt!=thing)&(tt>=0)&(jump>-.004),np.maximum(w,seam),w); w=np.where((piece!=np.roll(piece,(dy,dx),(0,1)))&(tt==thing)&~hh&(jump>-.002)&(jump<.02),np.maximum(w,.72*seam),w); strong=np.maximum(strong,np.where(body&(jump>-.004),w,0))
    # Nose, lips and lids are drawn as a face later. Here the front of the head stays empty.
    if K:
        yy,xx=np.nonzero((part>=0)&(part<own_parts)&(thing==kinds.index('skin'))); X=np.stack([(xx+.5+x0)/k,(top-yy-.5)/k,z[yy,xx]],1)@R; h=K.home(X)-[K.eye[0]*0,K.eye[1],K.c[2]]; f_=(h[:,2]>.0)&(h[:,1]<.07)&(h[:,1]>-.095)&(np.abs(h[:,0])<.066); g0=np.zeros((H,W),bool); g0[yy,xx]=f_; rim_=I.binary_dilation(~((thing==kinds.index('skin'))),iterations=2); strong=np.where(g0&~rim_,0,strong); front=g0
    # Ink never fills a thin thing: a line takes at most a part of what it runs around.
    cut_=np.zeros((H,W),bool); cell=np.where(lock>=0,lock+1000,thing)
    for dy,dx in ((0,1),(1,0)): q=cell!=np.roll(cell,(dy,dx),(0,1)); cut_|=q|np.roll(q,(-dy,-dx),(0,1))
    thick=I.distance_transform_edt(~cut_); thick=I.maximum_filter(np.where(body,thick,0),int(3.5*S)|1); strong=np.minimum(strong,.25*wide+.62*thick/S)
    edge=strong>.25*wide; far,at=I.distance_transform_edt(~edge,return_indices=True); g=blur(np.where(edge,strong,0),2.2*S)/np.maximum(blur(edge.astype(np.float32),2.2*S),1e-4); ink=g[at[0],at[1]]*S/2-far; ink=blur(ink,.45*S)
    # Light and shadow. The surface is made calm first, so that the border is one clean curve.
    L=unit(np.array(D.get('light',[-.38,.62,.72]),float)); shade=np.zeros((H,W),np.float32); much=float(D.get('shadow',.06)); cast=_shadow(V,parts,R,L,k,z,pick,body,x0,top,W,H)
    for i,g_ in enumerate(kinds):
        m=thing==i
        if not m.any(): continue
        q=np.stack([soft(n[...,c],m,(2.2 if g_=='skin' else 4.5)*S) for c in range(3)],-1); lit=(unit(q)*L).sum(-1)-much+(.22*front if g_=='skin' and K else 0); f=np.minimum(lit*3.2,1-2*soft(cast,m,1.0*S)); shade=np.where(m,f,shade)
    areas=[]; colours=[]; say=look.get('colours',{})
    def add(c,f,**o_):
        q=rings(f,**o_)
        if not q: return
        h='#%02x%02x%02x'%tuple(int(round(255*min(1,max(0,v)))) for v in c); colours.append(h) if h not in colours else None; areas.append(dict(c=colours.index(h),d=q))
    def own_(g_):
        c=say.get(g_); return np.array([int(c[i:i+2],16)/255 for i in (1,3,5)]) if c else np.array([.988,.784,.643]) if g_=='skin' else T.srgb(np.array(next(x['colour'] for x,i in zip(parts,kind_of) if kinds[i]==g_)))
    for i,g_ in enumerate(kinds):
        # Every colour reaches under its neighbours and under the ink, so no gap opens.
        m=thing==i
        if not m.any(): continue
        c=own_(g_); d=I.distance_transform_edt(~m); add(c,blur(1.0*S-d,.5*S),least=3)
    for i,g_ in enumerate(kinds):
        m=thing==i
        if not m.any(): continue
        f=np.where(m,shade,0); near=I.distance_transform_edt(~m,return_indices=True); f=f[near[1][0],near[1][1]]; dark=np.minimum(blur(-f,.8*S),(1.0*S-near[0])/S); add(deeper(own_(g_),**({'warm':True} if g_=='skin' else D.get('deep',{}))),dark,least=40 if g_=='skin' else 14)
    gloss=None
    if 'hair' in kinds and D.get('shine',1):
        gl_=np.concatenate([np.asarray(x.get('gloss',np.full(len(v),-9.)),np.float32) for v,x in zip(V,parts)])[:,None]; m=thing==kinds.index('hair'); gloss=np.where(m,_mix(tris,gl_,pick,bary)[...,0],-9); gloss=blur(np.clip(gloss,-1,1),.5*S); c=own_('hair'); l=T.lab(c[None])[0]; shine=T.rgb((l+[.15,.03,.0])[None])[0]; add(shine,gloss,least=3)
    add(np.array(D.get('ink',[.13,.07,.08])),ink,least=1.,smooth=.45,tol=.02)
    foot=np.array([-x0/S,top/S]); put=lambda p:np.round((p-foot)*[1,-1],2).ravel().tolist(); edge_=[put(p) for p in rings(blur(np.maximum(np.where(body,1.,-1.),np.clip(ink,-1,1)),.4*S),least=6)]
    extra={}
    if K:
        to=lambda p:((np.asarray(p)@R.T)[...,:2]*k/S)
        def seen(p,slack=.014):
            q=np.asarray(p)@R.T; h,v=int(q[0]*k-x0),int(top-q[1]*k); return 0<=h<W and 0<=v<H and bare[v,h]<q[2]+slack
        extra['face']=Head.face(person,M,K,look,turn,to,seen)
        # Hair that hangs before the face is painted once more, over the eyes.
        pts=[v for e in extra['face']['eyes'] for v in np.reshape(e['top']+e['low'],(-1,2)).tolist()]+[v for b in extra['face']['brows'] for v in np.reshape(b['d'],(-1,2)).tolist()]
        if pts and 'hair' in kinds:
            lo,hi=np.min(pts,0)-10,np.max(pts,0)+10; box=np.zeros((H,W),bool); box[max(0,int(top-hi[1]*S)):max(0,int(top-lo[1]*S)),max(0,int(lo[0]*S-x0)):max(0,int(hi[0]*S-x0))]=True; i=kinds.index('hair'); m=(thing==i)&box; n_=len(areas)
            if m.any():
                d=I.distance_transform_edt(~m); inside_=blur(.9*S-d,.4*S)/S; add(own_('hair'),inside_,least=3); f=np.where(m,shade,0); near=I.distance_transform_edt(~m,return_indices=True)[1]; add(deeper(own_('hair'),**D.get('deep',{})),np.minimum(blur(-f[near[0],near[1]],.8*S),inside_),least=14); add(np.array(D.get('ink',[.13,.07,.08])),np.minimum(ink,(1.6*S-d)),least=1.,smooth=.45,tol=.02)
                extra['over']=[dict(c=a_['c'],d=[put(p) for p in a_['d']]) for a_ in areas[n_:]]; del areas[n_:]
    return dict(cel=1,height=TALL,**extra,areas=[dict(c=a_['c'],d=[put(p) for p in a_['d']]) for a_ in areas],black=[],shine=[],lines=[],edge=edge_,rim=[],at=[0,0]),colours
def T_(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def _shadow(V,parts,R,L,k,z,pick,body,x0,top,W,H):
    """Which visible places the light does not reach, because something else is in the way."""
    f=L/np.linalg.norm(L); r=unit(np.cross([0,1.,0],f)); u=np.cross(f,r); s=k*.45; Q=[np.stack([v@r,v@u,v@f],1) for v in V]; A=np.concatenate(Q); lo=A.min(0); w,h=int((A[:,0].max()-lo[0])*s)+4,int((A[:,1].max()-lo[1])*s)+4; d=np.full((h,w),-9e9); p_=np.full((h,w),-1,np.int64); b_=np.zeros((h,w,2))
    for x,q in zip(parts,Q): _draw(x['t'],(q[:,0]-lo[0])*s+2,(q[:,1]-lo[1])*s+2,q[:,2]*1.,0,d,p_,b_,w,h)
    yy,xx=np.nonzero(body); X=np.stack([(xx+.5+x0)/k,(top-yy-.5)/k,z[yy,xx]],1); g=np.stack([X@r,X@u,X@f],1); i=np.clip(((g[:,0]-lo[0])*s+2).astype(int),0,w-1); j=np.clip(((g[:,1]-lo[1])*s+2).astype(int),0,h-1); o=np.zeros((H,W),np.float32); o[yy,xx]=d[j,i]>g[:,2]+.012; return o

def join(pairs):
    """Several drawings in one file, with one list of colours."""
    all_=[]; out={}
    for name,(d,c) in pairs.items():
        for h in c: all_.append(h) if h not in all_ else None
        for a in d['areas']+d.get('over',[]): a['c']=all_.index(c[a['c']])
        out[name]=d
    return all_,out
SIDES=dict(N='L',F='R')
def step(person,move,f,base='stand',at=3.2):
    """The bones at one moment of a movement from film/tools/moves.json. Her left side is the near one."""
    a=dict(zip(move['bones'],move['angles'][int(f)%len(move['angles'])])); aim={}
    for k,bone in (('hips','Hips'),('chest','Chest'),('head','Head')):
        if k in a: aim[bone]=([0,1,0],180-a[k])
    for s,S_ in SIDES.items(): aim.update({'Thigh_'+S_:('Shin_'+S_,a['thigh'+s]),'Shin_'+S_:('Foot_'+S_,a['shin'+s]),'Foot_'+S_:([0,-.35,1],a['foot'+s]),'UpperArm_'+S_:('Forearm_'+S_,a['arm'+s]),'Forearm_'+S_:('Hand_'+S_,a['fore'+s]),'Hand_'+S_:([0,-1,0],a['hand'+s])})
    M=person.pose(base if base in person.clips else None,at,aim=aim); skin=[x for x in person.parts if x['name'].startswith('Skin foot')]; P=person.stand(M); low=min(p[:,1].min() for x,p in zip(person.parts,P) if x['name'].startswith(('Skin foot','Shoe','Sole','Boot')) or not skin)
    for m in M: m[1,3]-=low
    return M
def _step(job):
    glb,look,move,f,turn=job; p=Person(glb); return draw(p,step(p,move,f),turn,json.load(open(look,encoding='utf8')))
def _one(job):
    glb,look,clip,at,turn,ready=job; p=Person(glb); return draw(p,p.pose(clip,at),turn,json.load(open(look,encoding='utf8')),ready)
def pace(person,move,frames):
    """How far she gets from each drawing to the next, read off the foot that carries her, so that
    it never slides. In points of the drawing."""
    k=TALL/person.extras['standing']; where=[]
    for f in frames: M=step(person,move,f); where.append([np.r_[M[person.name['Foot_'+s]][1:3,3],M[person.name['Toe_'+s]][1:3,3]] for s in 'LR'])
    w=np.array(where); nxt=np.roll(w,-1,0); low=np.minimum(w[...,0],w[...,2])+np.minimum(nxt[...,0],nxt[...,2]); i=low.argmin(1); r=np.arange(len(w)); return [round(float(v),2) for v in (w[r,i,3]-nxt[r,i,3])*k]
def _any(job): return (_one if job[0]=='side' else _step)(job[1])
def main(a):
    opt=lambda k,d:a[a.index(k)+1] if k in a else d
    glb,look,out=a[:3]; names={0:'front',180:'back',-90:'side',90:'other side'}; turns=[float(v) for v in opt('--turns','0,-35,-90,180').split(',')]; clip,at=opt('--clip','stand'),float(opt('--at','3.2')); p=Person(glb); clip=clip if clip in p.clips else None; M=p.pose(clip,at); ready=Head.hair(p,M,p.stand(M),json.load(open(look,encoding='utf8'))); jobs=[(glb,look,clip,at,t,ready) for t in turns]
    from concurrent.futures import ProcessPoolExecutor as Pool
    clips={}; moves=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../film/tools/moves.json'))); side=float(opt('--side','-90')); work=[('side',j) for j in jobs]; told=[names.get(int(t),'three' if abs(t)<90 else 'turn %d'%t) for t in turns]
    for name in [m for m in opt('--moves','').split(',') if m]:
        # Movements are drawn on twos: one drawing for two pictures of a film.
        m=moves[name]; n=int(opt('--drawings',str(max(6,round(m['seconds']*12))))); at_=[i*len(m['angles'])/n for i in range(n)]; work+=[('move',(glb,look,m,f,side)) for f in at_]; told+=['%s_%d'%(name,i) for i in range(n)]; clips[name]=dict(drawings=told[-n:],seconds=m['seconds'],steps=pace(p,m,at_))
    with Pool(min(4,len(work))) as pool: pairs=dict(zip(told,pool.map(_any,work)))
    c,d=join(pairs); json.dump(dict(eidolon='drawing',version=1,ink='#1c0e10',colours=c,clips=clips,drawings=d),open(out,'w'),separators=(',',':')); print(out,len(c),'colours',os.path.getsize(out)//1024,'KB')
if __name__=='__main__': main(sys.argv[1:])

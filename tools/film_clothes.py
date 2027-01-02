"""Clothes for film people, cut from flat patterns and sewn together.

A tailor draws every piece flat, from the measures of the body. So does this: the
pieces are outlines in centimetres, cut into a fine net, sewn where two edges carry
the same name, and put loosely around a thin body. The renderer's cloth solver then
lets the body grow to its size and the cloth settle on it, with its own folds.
Needs numpy and scipy.
"""
import math
import numpy as np
from scipy.spatial import Delaunay
from film_body import unit

def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def line(*q): return np.array(q,float)
def curve(a,b,c,d,n=48):
    """From a to d. b and c say which way it leaves and arrives."""
    t=np.linspace(0,1,n)[:,None]; a,b,c,d=[np.array(v,float) for v in (a,b,c,d)]
    return (1-t)**3*a+3*(1-t)**2*t*b+3*(1-t)*t*t*c+t**3*d
def through(points,n=24):
    """A smooth line through places, without waves."""
    from scipy.interpolate import PchipInterpolator
    q=np.array(points,float); s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(q,axis=0),axis=1))]; u=np.linspace(0,s[-1],n*(len(q)-1)+1)
    return np.stack([PchipInterpolator(s,q[:,k])(u) for k in (0,1)],1)
def long(q): return np.linalg.norm(np.diff(q,axis=0),axis=1).sum()
def even(q,n):
    s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(q,axis=0),axis=1))]; u=np.linspace(0,s[-1],n+1); return np.stack([np.interp(u,s,q[:,k]) for k in (0,1)],1)
def away(p,q):
    """Distance from points to a broken line."""
    d=np.full(len(p),1e9)
    for a,b in zip(q[:-1],q[1:]):
        t=np.clip(((p-a)@(b-a))/max(1e-12,(b-a)@(b-a)),0,1); d=np.minimum(d,np.linalg.norm(p-a-t[:,None]*(b-a),axis=1))
    return d
def within(p,q):
    hit=np.zeros(len(p),bool)
    for a,b in zip(q,np.roll(q,-1,0)):
        c=(a[1]>p[:,1])!=(b[1]>p[:,1])
        with np.errstate(divide='ignore',invalid='ignore'): hit^=c&(p[:,0]<(b[0]-a[0])*(p[:,1]-a[1])/(b[1]-a[1])+a[0])
    return hit

class Garment:
    """Pieces of cloth. size: how far apart the points of the net are, in centimetres."""
    def __init__(s,name,size,fabric,thick,hem,colour):
        s.split=3; s.name=name; s.size=size; s.fabric=fabric; s.thick=thick; s.hem=hem; s.colour=colour
        s.cut={}; s.sewn={}; s.flat=[]; s.at=[]; s.tri=[]; s.start=[0]; s.hold=[]; s.edges=[]; s.seam=[]; s.fabrics=[]; s.names=[]; s.labels=[]
    def piece(s,name,edges,place,hold=0,fabric=None,free=()):
        """edges: names and lines, once around against the clock. The same name on two
        pieces means a seam. A leading minus turns the direction around."""
        rim=[]; ids={}; base=s.start[-1]; h=s.size
        for label,q in edges:
            key=label.lstrip('-'); n=s.cut.setdefault(key,max(1,round(long(q)/h))); e=even(q,n); i=np.arange(n+1)+len(rim); rim+=list(e[:-1]); ids[label]=i
        rim=np.array(rim); count=len(rim)
        for label,i in ids.items():
            i=i%count; s.sewn.setdefault(label.lstrip('-'),[]).append(base+(i[::-1] if label[0]=='-' else i))
        low=rim.min(0); high=rim.max(0); y=np.arange(low[1],high[1],h*math.sqrt(3)/2); x=np.arange(low[0]-h,high[0]+h,h)
        X,Y=np.meshgrid(x,y); X=X+h/2*(np.arange(len(y))%2)[:,None]; q=np.stack([X.ravel(),Y.ravel()],1); ring=np.r_[rim,rim[:1]]
        q=q[within(q,rim)]; q=q[away(q,ring)>.62*h]; p=np.r_[rim,q]
        for turn in range(4):
            t=Delaunay(p).simplices; mid=p[t].mean(1); a=p[t[:,1]]-p[t[:,0]]; b=p[t[:,2]]-p[t[:,0]]; full=a[:,0]*b[:,1]-a[:,1]*b[:,0]
            t=t[within(mid,rim)&(np.abs(full)>.02*h*h)]
            if turn==3: break
            e=np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]); e=np.r_[e,e[:,::-1]]; c=np.maximum(1,np.bincount(e[:,0],minlength=len(p)))
            mean=np.stack([np.bincount(e[:,0],p[e[:,1],k],len(p)) for k in (0,1)],1)/c[:,None]; p[count:]+=.5*(mean-p)[count:]
        a=p[t[:,1]]-p[t[:,0]]; b=p[t[:,2]]-p[t[:,0]]; turned=(a[:,0]*b[:,1]-a[:,1]*b[:,0])<0; t[turned]=t[turned][:,[0,2,1]]
        at,out=place(p); n=np.cross(at[t[:,1]]-at[t[:,0]],at[t[:,2]]-at[t[:,0]])
        if (n*out[t].mean(1)).sum()<0: t=t[:,[0,2,1]]
        s.flat.append(p/100); s.at.append(at); s.tri.append(t+base); s.start.append(base+len(p)); s.hold.append(hold(p) if callable(hold) else np.full(len(p),float(hold))); s.fabrics.append((len(t),fabric or s.fabric)); s.names.append(name)
        # How far every point is from a free edge and from a seam.
        d=np.full((len(p),2),9.); 
        for label,q in edges: k=0 if label.lstrip('-') in free else 1; d[:,k]=np.minimum(d[:,k],away(p,q)/100)
        s.seam.append(d); s.labels.append({label.lstrip('-'):ids[label]%count for label,_ in edges if label.lstrip('-') in free})
    def off(s):
        """How far each point keeps from the skin: the shirt leaves room for the trousers."""
        base=np.full(len(s.x),s.fabric['lift']); return base+(.0026*(1-smooth(.98,1.06,s.x[:,1])) if s.name=='Shirt' and not getattr(s,'tucked',False) else 0)+(.0022*smooth(.80,.86,s.x[:,1]) if getattr(s,'over',False) else 0)+(np.maximum(0,s.room-s.fabric['lift']) if hasattr(s,'room') else 0)
    def sew(s):
        """One net: seams become one line of points."""
        n=s.start[-1]; up=np.arange(n)
        def top(i):
            while up[i]!=i: up[i]=up[up[i]]; i=up[i]
            return i
        for name,sides in s.sewn.items():
            if len(sides)==2:
                for a,b in zip(*sides):
                    a,b=top(a),top(b)
                    if a!=b: up[max(a,b)]=min(a,b)
        root=np.array([top(i) for i in range(n)]); keep,point=np.unique(root,return_inverse=True); at=np.concatenate(s.at); many=np.bincount(point)
        s.point=point; s.x=np.stack([np.bincount(point,at[:,k]) for k in range(3)],1)/many[:,None]; s.net=point[np.concatenate(s.tri)]
        s.held=np.bincount(point,np.concatenate(s.hold))/many; flat=np.concatenate(s.flat); s.corner=flat[np.concatenate(s.tri)]
        # A piece's own threads start anywhere, so no pattern runs on over a seam.
        s.rest=np.concatenate([f+[1.37*k+.11,.53*k+.07] for k,f in enumerate(s.flat)]); return s
    def marks(s,q):
        """For every drawn point: how worn the cloth is, and whether it is ribbed."""
        n=len(q); worn=np.zeros(n); rib=np.zeros(n); owner=np.zeros(len(s.net),int); names=s.names; count=np.cumsum([0]+[c for c,_ in s.fabrics])
        piece=np.concatenate(s.owner); k=np.array([names[i]=='band' for i in piece]); rib[k]=1
        if s.name=='Jeans':
            y=q[:,1]; front=q[:,2]>np.interp(y,[.1,.46,.9],[-.03,0.,.01]); blob=lambda h,r:np.exp(-((y-h)/r)**2)
            worn=np.where(front,.75*blob(.66,.13)+.55*blob(.48,.07),.60*blob(.84,.09)+.35*blob(.46,.06)); mid=np.abs(np.abs(q[:,0])-np.interp(y,[.1,.46,.8],[.16,.13,.10])); worn*=np.exp(-(mid/.055)**2)
        return np.stack([worn,rib],1)
    def skin(s):
        """What is drawn: the outer side and every free edge folded inward. Each
        point hangs on three points of the net, and lies a little above or below it."""
        bind=[]; share=[]; lift=[]; rest=[]; seam=[]; tri=[]; inner=[]; n=0; s.owner=[]; spot=[]; m_=s.split; cells_=[(i,j) for j in range(m_+1) for i in range(m_+1-j)]; at_={c:k for k,c in enumerate(cells_)}
        small=[v for j in range(m_) for i in range(m_-j) for v in ([(i,j),(i+1,j),(i,j+1)],[(i+1,j),(i+1,j+1),(i,j+1)]) if sum(v[1])<=m_ and max(map(sum,v))<=m_]; small=np.array([[at_[tuple(c)] for c in v] for v in small]); uv=np.array(cells_,float)/m_; uv=np.c_[1-uv.sum(1),uv]
        for k,(flat,edges) in enumerate(zip(s.flat,s.labels)):
            # The drawn cloth is finer than the net: every triangle is cut into small ones.
            base=s.start[k]; t=s.tri[k]-base; q=flat; full=np.repeat(t,len(uv),0); w=np.tile(uv,(len(t),1)); place=(q[full]*w[:,:,None]).sum(1); key,first,back=np.unique(np.round(place/2e-6).astype(np.int64),axis=0,return_index=True,return_inverse=True); back=back.ravel()
            bind.append(s.point[full[first]+base]); share.append(w[first]); lift.append(np.full(len(first),s.thick/2)); rest.append((s.rest[base+full[first]]*w[first][:,:,None]).sum(1)); seam.append((s.seam[k][full[first]]*w[first][:,:,None]).sum(1)); inner.append(np.zeros(len(first))); tri.append(back[(np.arange(len(t))[:,None,None]*len(uv)+small[None]).reshape(-1,3)]+n); n+=len(first); s.owner.append(np.full(len(first),k)); spot.append(place[first])
            for label,i in edges.items():
                # Whole length of the edge, and the way into the cloth from it.
                e=q[i]; e=np.r_[(e[:-1,None]+(e[1:]-e[:-1])[:,None]*(np.arange(m_)/m_)[None,:,None]).reshape(-1,2),e[-1:]]; offset=s.rest[base+i[0]]-q[i[0]]; way=np.gradient(e,axis=0); m=unit(np.stack([-way[:,1],way[:,0]],1)); centre=q.mean(0)
                if ((centre-e)*m).sum()<0: m=-m
                rows=[]; fold=s.hem[1]
                for deep,up in [(0.,s.thick/2),(-.35*fold,.2*s.thick-.35*fold),(-.25*fold,-.8*fold),(.0004,-fold),(.35*s.hem[0],-fold),(s.hem[0],-fold),(s.hem[0]+.0006,-.5*s.thick)]:
                    o=e+m*max(0,deep); tt=q[t]; out=np.zeros(len(o),int); w=np.zeros((len(o),3))
                    for j,v in enumerate(o):
                        a=tt[:,0]; u1=tt[:,1]-a; u2=tt[:,2]-a; d=v-a; D=u1[:,0]*u2[:,1]-u1[:,1]*u2[:,0]; b=(d[:,0]*u2[:,1]-d[:,1]*u2[:,0])/D; c=(u1[:,0]*d[:,1]-u1[:,1]*d[:,0])/D
                        g=np.argmax(np.minimum(np.minimum(b,c),1-b-c)); out[j]=g; w[j]=np.clip([1-b[g]-c[g],b[g],c[g]],0,1)
                    w/=w.sum(1,keepdims=True); rows.append(np.arange(len(o))+n); n+=len(o); s.owner.append(np.full(len(o),k)); spot.append(o)
                    bind.append(s.point[t[out]+base]); share.append(w); lift.append(np.full(len(o),up)); rest.append(e+offset+m*abs(deep)); inner.append(np.full(len(o),1. if up<0 else 0))
                    d=np.stack([np.full(len(o),abs(deep)),(s.seam[k][t[out],1]*w).sum(1)],1); seam.append(d)
                for a,b in zip(rows[:-1],rows[1:]):
                    f=np.concatenate([np.stack([a[:-1],b[:-1],b[1:]],1),np.stack([a[:-1],b[1:],a[1:]],1)]); tri.append(f)
        # What is sewn on top: cords and pockets. Each of their points hangs on the net below.
        for k,q,up_,faces,edge_ in [x for make in getattr(s,'extra',[]) for x in make(s)]:
            base=s.start[k]; t=s.tri[k]-base; tt=s.flat[k][t]; a=tt[:,0]; u1=tt[:,1]-a; u2=tt[:,2]-a; D=u1[:,0]*u2[:,1]-u1[:,1]*u2[:,0]; out=np.zeros(len(q),int); w=np.zeros((len(q),3))
            for j,v in enumerate(q):
                d=v-a; b=(d[:,0]*u2[:,1]-d[:,1]*u2[:,0])/D; c=(u1[:,0]*d[:,1]-u1[:,1]*d[:,0])/D; g=np.argmax(np.minimum(np.minimum(b,c),1-b-c)); out[j]=g; w[j]=np.clip([1-b[g]-c[g],b[g],c[g]],0,1)
            w/=w.sum(1,keepdims=True); bind.append(s.point[t[out]+base]); share.append(w); lift.append(up_); rest.append(q+s.rest[base]-s.flat[k][0]); inner.append(np.zeros(len(q))); seam.append(edge_); s.owner.append(np.full(len(q),k)); spot.append(q); tri.append((faces if D.mean()>0 else faces[:,[0,2,1]])+n); n+=len(q)
        # The folded edge must face outward: take the turn of the piece it belongs to.
        s.bind=np.concatenate(bind); s.share=np.concatenate(share); s.up=np.concatenate(lift); s.uv=np.concatenate(rest); s.edge=np.concatenate(seam); s.inner=np.concatenate(inner); s.faces=np.concatenate(tri); s.spot=np.concatenate(spot); return s

def cord(k,line_,r,knot=0):
    """A round cord that lies on piece k along a line, in centimetres, with a knot at its end."""
    def make(g):
        p=through(line_,40)/100; way=unit(np.gradient(p,axis=0)); side=np.stack([-way[:,1],way[:,0]],1); far=np.linalg.norm(p-p[-1],axis=1); R=r/100*(1+knot*np.exp(-((far-.011)/.0045)**2)); R[-1]*=.35; a=np.linspace(0,2*math.pi,12,endpoint=False)
        q=(p[:,None]+side[:,None]*(R[:,None]*np.cos(a))[...,None]).reshape(-1,2); up=(g.thick/2+R[:,None]*(1.02+np.sin(a))).ravel(); i=np.arange(len(p)-1)[:,None]*12; j=np.arange(12); l=(j+1)%12; f=np.stack([i+j,i+l,i+12+l,i+12+j],-1).reshape(-1,4); f=np.concatenate([f[:,[0,1,2]],f[:,[0,2,3]]])
        from film_fittings import lids
        q,f=lids(np.c_[q,up],f,12); return [(k,q[:,:2],q[:,2],f,np.full((len(q),2),.06))]
    return make
def pocket(k,low,high,wide,top):
    """A pocket for both hands on piece k: from height low to high, in centimetres, wide
    below and narrower above, open on both slanting sides."""
    def make(g):
        n,m=46,70; v=np.linspace(0,1,n); y=low+(high-low)*v; half=np.interp(v,[0,.42,1],[wide/2,wide/2,top/2]); u=np.linspace(-1,1,m); q=np.stack([half[:,None]*u[None],np.repeat(y[:,None],m,1)],-1)/100
        dx=(half[:,None]*(1-np.abs(u)[None]))/100*np.where(v>.42,.9,1.)[:,None]; dy=np.minimum(y-low,high-y)[:,None]/100; d=np.minimum(dx,dy+0*dx); gape=.0035*np.exp(-(dx/.016)**2)*(smooth(.42,.55,v)*smooth(1,.9,v))[:,None]
        up=g.thick/2+(g.thick*1.15+.0006)*smooth(0,.0022,d)+gape*smooth(0,.0012,d); i=np.arange(n-1)[:,None]*m; j=np.arange(m-1); f=np.stack([i+j,i+j+1,i+m+j+1,i+m+j],-1).reshape(-1,4); f=np.concatenate([f[:,[0,1,2]],f[:,[0,2,3]]])
        return [(k,q.reshape(-1,2),up.ravel(),f,np.stack([np.minimum(d+.0125,.06).ravel(),np.full(n*m,.06)],1))]
    return make
def tshirt(at,m,size=.9,**look):
    """A plain T-shirt. at: places of the joints in film axes. m: measures in centimetres."""
    # Jersey: gives in every direction, bends easily.
    g=Garment('Shirt',size,dict(weight=.17,warp=190,weft=130,shear=42,bend=6e-6,rub=.38,lift=.0016),.0006,(.019,.0016),look.get('colour',(.055,.065,.085,.92))); g.split=look.get('split',3)
    W=m['chest']/4; waist=m['waist']/4; low=m['low']/4; sh=m['shoulder']/2; neck=m['neck']/2; depth=m['depth']; L=m['length']; slope=m['slope']
    mid=.5*(depth+L)
    def body(drop,back):
        side=lambda k:through([(k*low,-L),(k*waist,-mid),(k*W,-depth)]); dip=.8 if back else 2.1
        arm=lambda k:curve((k*W,-depth),(k*(sh-dip+.6),-depth+.2),(k*(sh-dip),-.62*depth),(k*sh,-slope))
        hole=np.r_[curve((neck,0),(neck-.2,-.62*drop),(.62*neck,-drop),(0,-drop)),curve((0,-drop),(-.62*neck,-drop),(-neck+.2,-.62*drop),(-neck,0))[1:]]
        n='B' if back else 'F'
        return [('hem'+n,line((-low,-L),(low,-L))),('sideL',side(1)),('hole%sL'%n,arm(1)),('shoulderL',line((sh,-slope),(neck,0))),('neck'+n,hole),
            ('shoulderR',line((-neck,0),(-sh,-slope))),('-hole%sR'%n,arm(-1)[::-1]),('-sideR',side(-1)[::-1])]
    top=m['top']; z0=at['Chest'][2]+.002
    def around(back):
        def place(p):
            x,y=p[:,0]/100,p[:,1]/100; wide=np.interp(-p[:,1],[slope,depth,mid,L],[sh,W,waist,low])/100; t=np.clip((-depth-p[:,1])/-(depth-slope),0,1); t=1-t
            a=.155*wide/(W/100); u=np.clip(x/wide,-1,1)*math.pi/2; up=smooth(-depth-2,-slope,p[:,1]); b=.112*np.sqrt(np.clip(1-(.97*up)**2,0,1))
            X=(1-up)*a*np.sin(u)+up*x*.95; Z=b*np.cos(u)**.8; s=-1 if back else 1
            return np.stack([X,top+y+.008*up,z0+s*(Z+.004)],1),np.stack([np.sin(u)*.5,.3*up,s*np.cos(u)+1e-3*s],1)
        return place
    front=body(m['drop'],False); rear=body(2.0,True); free=('hemF','hemB','cuffL','cuffR','bandtop')
    g.piece('front',front,around(False),free=free); g.piece('back',rear,around(True),free=free)
    need=long(front[2][1])+long(rear[2][1]); B=m['sleeve']/2; H=m['cuff']/2; l=m['sleevelength']
    def cap(h): return curve((B,-h),(.60*B,-h+.3),(.50*B,0),(0,0)),curve((0,0),(-.52*B,0),(-.66*B,-h+.9),(-B,-h))
    a,b=2.,24.
    for _ in range(40):
        h=(a+b)/2
        if sum(map(long,cap(h)))<need*1.015: a=h
        else: b=h
    F,R=cap(h); k0=dict(L=1,R=-1)
    for s in 'LR':
        k=k0[s]; S,E=at['UpperArm_'+s],at['Forearm_'+s]; e=unit(E-S); out=unit(np.array([k,0,0])-e*(e[0]*k)); fwd=np.array([0,0,1.])
        def place(p):
            r=.8*B/100/math.pi*np.interp(-p[:,1],[0,h,l],[1,1,H/B]); u=p[:,0]/np.interp(-p[:,1],[0,h,l],[B,B,H])*math.pi; w=np.cos(u)[:,None]*out+np.sin(u)[:,None]*fwd
            return S+[k*.0,.012,0]+e*(-p[:,1:]/100-.018)+w*r[:,None],w
        edges=[('cuff'+s,line((-H,-l),(H,-l))),('under'+s,line((H,-l),(B,-h))),('holeF'+s,F),('-holeB'+s,R),('-under'+s,line((-B,-h),(-H,-l)))]
        g.piece('sleeve'+s,edges,place,free=free)
    lf,lb=[long(e[4][1])*.90 for e in (front,rear)]; hb=m['band']
    def ring(p):
        u=np.where(p[:,0]<lf,p[:,0]/lf*math.pi,math.pi+(p[:,0]-lf)/lb*math.pi); r=(neck/100*.86)-p[:,1]/100*.3; front_=np.sin(u)
        y=top+.004-np.where(front_>0,front_*m['drop'],-front_*2.0)/100+p[:,1]/100*.9; w=np.stack([np.cos(u),0*u,np.sin(u)],1)
        return np.stack([r*np.cos(u),y,z0+.012+r*.95*np.sin(u)],1),w
    rib=dict(g.fabric,warp=240,weft=110,bend=2.4e-5,weight=.36)
    g.piece('band',[('neckF',line((0,0),(lf,0))),('-neckB',line((lf,0),(lf+lb,0))),('bandend',line((lf+lb,0),(lf+lb,hb))),('bandtop',line((lf+lb,hb),(0,hb))),('-bandend',line((0,hb),(0,0)))],ring,fabric=rib,free=free)
    return g.sew().skin()
def hoodie(at,m,size=.9,**look):
    """A loose sweater with a hood that hangs on the back, and ribbed bands that gather
    the wide sleeves at the wrist and the body below the waist."""
    # Fleece: thick and soft, gives a little in every direction.
    g=Garment('Shirt',size,dict(weight=.30,warp=170,weft=130,shear=40,bend=2.2e-5,rub=.42,lift=.0021),.0014,(.012,.0024),look.get('colour',(.55,.16,.20,.9))); g.split=look.get('split',3)
    W=m['chest']/4; waist=m['waist']/4; low=m['low']/4; sh=m['shoulder']/2; neck=m['neck']/2; depth=m['depth']; L=m['length']; slope=m['slope']; mid=.5*(depth+L); top=m['top']; z0=at['Chest'][2]+.002
    def body(drop,back):
        side=lambda k:through([(k*low,-L),(k*waist,-mid),(k*W,-depth)]); dip=.8 if back else 2.1; n='B' if back else 'F'
        arm=lambda k:curve((k*W,-depth),(k*(sh-dip+.6),-depth+.2),(k*(sh-dip),-.62*depth),(k*sh,-slope))
        return [('hem'+n,line((-low,-L),(low,-L))),('sideL',side(1)),('hole%sL'%n,arm(1)),('shoulderL',line((sh,-slope),(neck,0))),
            ('neck%sL'%n,curve((neck,0),(neck-.2,-.62*drop),(.62*neck,-drop),(0,-drop))),('neck%sR'%n,curve((0,-drop),(-.62*neck,-drop),(-neck+.2,-.62*drop),(-neck,0))),
            ('shoulderR',line((-neck,0),(-sh,-slope))),('-hole%sR'%n,arm(-1)[::-1]),('-sideR',side(-1)[::-1])]
    def around(back):
        def place(p):
            x,y=p[:,0]/100,p[:,1]/100; wide=np.interp(-p[:,1],[slope,depth,mid,L],[sh,W,waist,low])/100
            a=.165*wide/(W/100); u=np.clip(x/wide,-1,1)*math.pi/2; up=smooth(-depth-2,-slope,p[:,1]); b=.125*np.sqrt(np.clip(1-(.97*up)**2,0,1))
            X=(1-up)*a*np.sin(u)+up*x*.95; Z=b*np.cos(u)**.8; s=-1 if back else 1
            return np.stack([X,top+y+.008*up,z0+s*(Z+.004)],1),np.stack([np.sin(u)*.5,.3*up,s*np.cos(u)+1e-3*s],1)
        return place
    front=body(m['drop'],False); rear=body(2.0,True); free=('hemend','cuffendL','cuffendR','hoodopenL','hoodopenR'); n0=long(front[4][1]); n1=long(rear[4][1])
    g.piece('front',front,around(False),free=free); g.piece('back',rear,around(True),free=free)
    need=long(front[2][1])+long(rear[2][1]); B=m['sleeve']/2; H=m['wrist']/2; l=m['sleevelength']; rib=dict(g.fabric,warp=230,weft=95,bend=4e-5,weight=.42)
    cap=lambda h:(curve((B,-h),(.60*B,-h+.3),(.50*B,0),(0,0)),curve((0,0),(-.52*B,0),(-.66*B,-h+.9),(-B,-h)))
    a,b=2.,24.
    for _ in range(40):
        h=(a+b)/2
        if sum(map(long,cap(h)))<need*1.015: a=h
        else: b=h
    F,R=cap(h); hc=m['cuffhigh']; c=m['cuff']/2
    for s,k in (('L',1),('R',-1)):
        S,E,D=at['UpperArm_'+s],at['Forearm_'+s],at['Hand_'+s]; e1,e2=unit(E-S),unit(D-E); one,two=np.linalg.norm(E-S),np.linalg.norm(D-E); fwd=np.array([0,0,1.])
        # The sleeve follows the bent arm. It is longer than the arm, so it starts pushed together.
        def along(far):
            bend=smooth(one-.06,one+.06,far)[:,None]; way=unit(e1*(1-bend)+e2*bend); at_=np.where(far[:,None]<one,S+e1*far[:,None],E+e2*(far[:,None]-one)); out=unit(np.array([k,0,0])-way*(way[:,:1]*k)); return at_,way,out
        def place(p,start=-.018):
            far=-p[:,1]/100; far=start+far*(one+two-.055-start)/(l/100); q,way,out=along(far); wide=np.interp(-p[:,1],[0,h,l],[B,B,H]); r=.82*wide/100/math.pi; u=p[:,0]/wide*math.pi; w=np.cos(u)[:,None]*out+np.sin(u)[:,None]*unit(np.cross(out,way)*k*-1)
            return q+np.array([0,.012,0])*(1-smooth(0,.1,far))[:,None]+w*r[:,None],w
        g.piece('sleeve'+s,[('cuff'+s,line((-H,-l),(H,-l))),('under'+s,line((H,-l),(B,-h))),('holeF'+s,F),('-holeB'+s,R),('-under'+s,line((-B,-h),(-H,-l)))],place,free=free)
        def ring(p):
            far=one+two-.055-p[:,1]/100; q,way,out=along(far); u=p[:,0]/c*math.pi; w=np.cos(u)[:,None]*out+np.sin(u)[:,None]*unit(np.cross(out,way)*k*-1); return q+w*(.96*c/100/math.pi),w
        g.piece('band',[('cuffend'+s,line((-c,-hc),(c,-hc))),('cuffside'+s,line((c,-hc),(c,0))),('-cuff'+s,line((c,0),(-c,0))),('-cuffside'+s,line((-c,0),(-c,-hc)))],ring,hold=.25,fabric=rib,free=free)
    lf=m['hem']/2; hb=m['band']
    def belt(p):
        u=p[:,0]/lf*math.pi; w=np.stack([np.cos(u),0*u,np.sin(u)],1); r=1.02; return np.stack([.150*r*np.cos(u),top-L/100+p[:,1]/100,z0+.118*r*np.sin(u)],1),w
    g.piece('band',[('hemend',line((0,-hb),(2*lf,-hb))),('hemside',line((2*lf,-hb),(2*lf,0))),('-hemB',line((2*lf,0),(lf,0))),('hemF',line((lf,0),(0,0))),('-hemside',line((0,0),(0,-hb)))],belt,fabric=rib,free=free)
    # The hood in two halves. It hangs down the back like an open bag: from the neck a
    # first layer down, and back up again to the edge that frames the face when it is worn.
    ln=n0+n1; high=m['hood']; deep=m['hooddeep']; seam=through([(ln,0),(ln+1.6,.30*high),(ln+1.2,.62*high),(.62*ln+2,.93*high),(ln-deep,high)],30); face=curve((ln-deep,high),(ln-deep-1.5,.66*high),(-1.2,.25*high),(0,0))
    turn=np.arctan2(seam[:,1],seam[:,0]); far=np.hypot(*seam.T); last=turn[-1]
    def hood(k):
        def place(p):
            x=p[:,0]*k; y=p[:,1]; f=np.clip(np.arctan2(y,np.maximum(1e-6,x))/last,0,1); f=np.where(np.hypot(x,y)<1e-6,0,f); r=np.clip(np.hypot(x,y)/np.interp(f*last,turn,far),0,1)
            t=(1-f)*np.interp(r,[0,n0/ln,1],[0,math.pi/2,math.pi])+f*math.pi*r**.9; on=smooth(0,.30,r); rear=smooth(.45,1,r); wave=np.sin(math.pi*np.clip(f*1.12,0,1))
            R=neck/100*.92+on*(.050*f+.034*wave*rear)+.030*rear*np.clip(f*3,0,1); base=np.where(np.cos(t)>0,-np.cos(t)*m['drop'],np.cos(t)*2.0)/100
            Y=top+.004+base*(1-.75*f*on)+on*(.030*f*(1-rear)+.035*f*rear)-.135*wave*rear; w=np.stack([k*np.sin(t),0*t+.2,np.cos(t)],1)
            return np.stack([k*R*np.sin(t),Y,z0+.012+R*1.02*np.cos(t)],1),w
        return place
    soft=dict(g.fabric,bend=1.6e-5); E=line((0,0),(n0,0)); K=line((n0,0),(ln,0)); flip=lambda q:q[::-1]*[-1,1]
    g.piece('hoodL',[('-neckFL',E),('neckBL',K),('hoodseam',seam),('hoodopenL',face)],hood(1),fabric=soft,free=free)
    g.piece('hoodR',[('hoodopenR',flip(face)),('-hoodseam',flip(seam)),('neckBR',flip(K)),('-neckFR',flip(E))],hood(-1),fabric=soft,free=free)
    drop=m['drop']; g.extra=[]
    if look.get('cords',True): g.extra+=[cord(0,[(k*2.6,-drop-.9),(k*3.0,-drop-5),(k*2.7,-drop-11),(k*3.1,-drop-17.5-.8*k)],.21,.9) for k in (1,-1)]
    if look.get('pocket',True): g.extra+=[pocket(0,-L+1.0,-L+19.5,31,17)]
    return g.sew().skin()
def patch(k,at_,wide,high,turn=0.,thick=1.):
    """A flat piece sewn onto piece k: a strap, a welt, a button band. Centimetres, turn in degrees."""
    def make(g):
        n,m=max(6,int(high/.35)),max(6,int(wide/.35)); v,u=np.meshgrid(np.linspace(-.5,.5,n),np.linspace(-.5,.5,m),indexing='ij'); a=math.radians(turn); q=np.stack([at_[0]+u*wide*math.cos(a)-v*high*math.sin(a),at_[1]+u*wide*math.sin(a)+v*high*math.cos(a)],-1)/100
        d=np.minimum((.5-np.abs(u))*wide,(.5-np.abs(v))*high)/100; up=g.thick/2+(g.thick*thick+.0005)*smooth(0,.0022,d); i=np.arange(n-1)[:,None]*m; j=np.arange(m-1); f=np.stack([i+j,i+j+1,i+m+j+1,i+m+j],-1).reshape(-1,4); f=np.concatenate([f[:,[0,1,2]],f[:,[0,2,3]]])
        return [(k,q.reshape(-1,2),up.ravel(),f,np.stack([np.minimum(d+.008,.06).ravel(),np.full(n*m,.06)],1))]
    return make
def mirrored(edges,ends='LR'):
    """The same piece for the other side of the body."""
    a,b=ends; out=[]
    for label,q in edges[::-1]:
        other=label.lstrip('-'); other=other[:-1]+b if other.endswith(a) else other; out.append((other if label[0]=='-' else '-'+other,q[::-1]*[-1,1]))
    return out
def sleeves(g,at,m,need,free,start=-.018,stop=.055,wide=.82):
    """Long set-in sleeves that follow the bent arm. Returns where each one lies among the pieces."""
    B=m['sleeve']/2; H=m['wrist']/2; l=m['sleevelength']; where={}
    cap=lambda h:(curve((B,-h),(.60*B,-h+.3),(.50*B,0),(0,0)),curve((0,0),(-.52*B,0),(-.66*B,-h+.9),(-B,-h)))
    a,b=2.,26.
    for _ in range(40):
        h=(a+b)/2
        if sum(map(long,cap(h)))<need*1.015: a=h
        else: b=h
    F,R=cap(h)
    for s,k in (('L',1),('R',-1)):
        S,E,D=at['UpperArm_'+s],at['Forearm_'+s],at['Hand_'+s]; e1,e2=unit(E-S),unit(D-E); one,two=np.linalg.norm(E-S),np.linalg.norm(D-E)
        def place(p,S=S,E=E,e1=e1,e2=e2,one=one,two=two,k=k):
            far=-p[:,1]/100; far=start+far*(one+two-stop-start)/(l/100); bend=smooth(one-.06,one+.06,far)[:,None]; way=unit(e1*(1-bend)+e2*bend); q=np.where(far[:,None]<one,S+e1*far[:,None],E+e2*(far[:,None]-one)); out=unit(np.array([k,0,0])-way*(way[:,:1]*k))
            half=np.interp(-p[:,1],[0,h,l],[B,B,H]); u=p[:,0]/half*math.pi; w=np.cos(u)[:,None]*out+np.sin(u)[:,None]*unit(np.cross(out,way)*k*-1); return q+np.array([0,.012,0])*(1-smooth(0,.1,far))[:,None]+w*(wide*half/100/math.pi)[:,None],w
        where[s]=len(g.flat); g.piece('sleeve'+s,[('cuff'+s,line((-H,-l),(H,-l))),('under'+s,line((H,-l),(B,-h))),('holeF'+s,F),('-holeB'+s,R),('-under'+s,line((-B,-h),(-H,-l)))],place,free=free)
    return where
def torso(top,z0,rows,deep=.125,wide=.165):
    """Where the cloth of the trunk starts: around the chest, over the shoulders, out at the
    hem. rows: how wide the pattern is at each depth, from the shoulder down."""
    d,w=np.array([r[0] for r in rows],float),np.array([r[1] for r in rows],float); slope,depth=d[0],d[1]
    def around(back,off=0.):
        def place(p):
            x,y=p[:,0]/100,p[:,1]/100; half=np.interp(-p[:,1],d,w)/100; u=np.clip(x/half,-1,1)*math.pi/2; up=smooth(-depth-2,-slope,p[:,1]); grow=half/(w[1]/100); b=deep*np.maximum(1,grow)**.8*np.sqrt(np.clip(1-(.97*up)**2,0,1))
            X=(1-up)*wide*grow*np.sin(u)+up*x*.95; Z=b*np.cos(u)**.8; s=-1 if back else 1; n=np.stack([np.sin(u)*.5,.3*up,s*np.cos(u)+1e-3*s],1); q=np.stack([X,top+y+.008*up,z0+s*(Z+.004)],1)
            return q+unit(n)*off,n
        return place
    return around
# How strongly the canvas in the points of a collar holds them while the coat hangs.
CANVAS=.30
def collar(g,neck,ring,out_,stand,leaf,tips,flare,free,soft,up_=0.,points=0.):
    """A collar: a stand around the neck, and a leaf that folds over it on a soft line.
    neck: labels and lengths of the neckline from the left front over the back to the right
    front. ring, out_: that line in space, and the way out of the neck there. up_ above 0 turns
    the collar up: the leaf goes on from the stand, close to the neck at the back, and its points turn
    out to the sides. Canvas inside a collar holds that shape, so here the cloth keeps to it.
    points above 0 folds the collar at the back and opens the fold toward the front, so that
    only its two points stand out. 1 is wide open. Two numbers are her left and her right point."""
    S=sum(l for _,l in neck); cut=np.r_[0,np.cumsum([l for _,l in neck])]; way=lambda s:(np.stack([np.interp(s,np.linspace(0,S,len(ring)),ring[:,c]) for c in range(3)],1),unit(np.stack([np.interp(s,np.linspace(0,S,len(ring)),out_[:,c]) for c in range(3)],1)))
    up=np.array([0,1.,0]); ends=('standL','standR')
    def one(p): q,o=way(np.clip(p[:,0],0,S)); return q+up*(p[:,1:]/100*.97)-o*(p[:,1:]/100*.10),o
    points=np.broadcast_to(points,2).astype(float); opened=lambda s:np.where(s<S/2,*points)[:,None]*smooth(.42,.15,np.minimum(s,S-s)/S)[:,None]; firm=lambda p:CANVAS*smooth(0,.35,opened(p[:,0])[:,0]/max(points.max(),1e-9))
    keep=dict(hold=.30*up_) if up_ else dict(hold=firm) if points.any() else {}
    g.piece('stand',[(n,line((a,0),(b,0))) for (n,_),a,b in zip(neck,cut[:-1],cut[1:])]+[(ends[1],line((S,0),(S,stand))),('-fold',line((S,stand),(0,stand))),(ends[0],line((0,stand),(0,0)))],one,free=free+ends,**dict(keep,hold=.12*up_) if up_ else dict(hold=lambda p:firm(p)*p[:,1]/stand) if points.any() else {})
    gap=.8
    def two(p): q,o=way(np.clip(p[:,0],0,S)); a=p[:,1:]/gap*math.pi; return q+up*(stand/100*.97+.004*np.sin(a))+o*(-stand/100*.10+.005*(1-np.cos(a))),unit(up+o*.2)
    if up_:
        # A collar that is worn up keeps its stand: the cloth there is as stiff as its lining.
        hard=dict(g.fabric,bend=up_*8e-4); g.fabric_stand=hard
        def two(p): q,o=way(np.clip(p[:,0],0,S)); h=(stand+p[:,1:])/100; return q+up*(h*.97)+o*(-stand/100*.10+p[:,1:]/100*.15),o
    e=flare/2; rim=through([(S+e+tips[0],tips[1]),(S*.80+e*.6,leaf+.3),(S/2,leaf),(S*.20-e*.6,leaf+.3),(-e-tips[0],tips[1])],30)
    def three(p):
        s=np.clip((p[:,0]-S/2)/(1+flare/S*p[:,1]/leaf)+S/2,-tips[0],S+tips[0]); q,o=way(np.clip(s,0,S)); ahead=np.maximum(0,np.maximum(-s,s-S)); h=p[:,1:]/100
        return q+up*(stand/100*.97-h*.90)+o*(-stand/100*.10+.012+h*.42)+np.array([0,0,1.])*ahead[:,None]/100,o+up*.3
    if up_:
        def three(p):
            s=np.clip((p[:,0]-S/2)/(1+flare/S*p[:,1]/leaf)+S/2,-tips[0],S+tips[0]); q,o=way(np.clip(s,0,S)); ahead=np.maximum(0,np.maximum(-s,s-S)); h=p[:,1:]/100; end=smooth(.36,.05,np.minimum(s,S-s)/S)[:,None]; side=np.sign(q[:,:1]); to=unit(o*(1-end)+end*np.c_[side*.84,0*side,.0*side+.42])
            return q+up*((stand+gap)/100*.97+h*(.92-.54*end))+o*(1-end)*(-stand/100*.10)+to*(h*(.22+.72*end)+.004*end)+to*ahead[:,None]/100*.5,to
        soft=hard
    elif points.any():
        # Where the fold is open, the strip bends less and the leaf goes on out of the strip's end.
        side=lambda q,o,t:unit(o*(1-t)+t*np.c_[np.sign(q[:,:1])*.86,0*q[:,:1],0*q[:,:1]+.34]); bent=lambda p,t:p/gap*math.pi*(1-.62*t)
        def two(p): s=np.clip(p[:,0],0,S); q,o=way(s); t=opened(s); o=side(q,o,t); a=bent(p[:,1:],t); return q+up*(stand/100*.97+.004*np.sin(a))+o*(-stand/100*.10*(1-t)+.005*(1-np.cos(a))),unit(up+o*.2)
        def three(p):
            s=np.clip((p[:,0]-S/2)/(1+flare/S*p[:,1]/leaf)+S/2,-tips[0],S+tips[0]); q,o=way(np.clip(s,0,S)); ahead=np.maximum(0,np.maximum(-s,s-S)); t=opened(np.clip(s,0,S)); o=side(q,o,t); h=p[:,1:]/100; a=bent(gap,t)
            to=unit((1-t)*(o*.42-up*.90)+t*(o*.93+up*.36)); root=q+up*(stand/100*.97+t*.004*np.sin(a))+o*(-stand/100*.10*(1-t)+(1-t)*.012+t*.005*(1-np.cos(a)))
            return root+to*h+(np.array([0,0,1.])*(1-t)+o*t*.6)*ahead[:,None]/100,up*(to*o).sum(1,keepdims=True)-o*to[:,1:2]
    g.piece('strip',[('fold',line((0,0),(S,0))),('foldR',line((S,0),(S,gap))),('-crease',line((S,gap),(0,gap))),('foldL',line((0,gap),(0,0)))],two,fabric=hard if up_ else dict(g.fabric,bend=1e-9),free=free+('foldL','foldR'),**keep)
    g.piece('leaf',[('crease',line((0,0),(S,0))),('leafR',line((S,0),(S+e+tips[0],tips[1]))),('leafrim',rim),('leafL',line((-e-tips[0],tips[1]),(0,0)))],three,fabric=soft,free=free+('leafL','leafR','leafrim'),**keep)
def rounded(place,q,mid):
    """A line of the pattern in space, and the way out of the neck along it."""
    p=place(q)[0]; o=(p-mid)*[1,0,1]; return p,unit(o)
def shirt(at,m,size=.9,**look):
    """A shirt with a collar, open at the neck and tucked into the trousers."""
    g=Garment('Shirt',size,dict(dict(weight=.13,warp=420,weft=360,shear=34,bend=7e-6,rub=.36,lift=.0015),**look.get('fabric',{})),.0005,(.006,.0014),look.get('colour',(.014,.014,.016,.85))); g.split=look.get('split',3); g.tucked=True
    W=m['chest']/4; waist=m['waist']/4; low=m['low']/4; sh=m['shoulder']/2; neck=m['neck']/2; depth=m['depth']; L=m['length']; slope=m['slope']; mid=.5*(depth+L); top=m['top']; z0=at['Chest'][2]+.002; V=m['open']; gy=m['gorge']
    side=through([(low,-L),(waist,-mid),(W,-depth)])
    def half(back): dip=.8 if back else 2.1; return [('side',side),('arm',curve((W,-depth),(sh-dip+.6,-depth+.2),(sh-dip,-.62*depth),(sh,-slope)))]
    gx=neck*.66; front=[('sideL',half(0)[0][1]),('holeFL',half(0)[1][1]),('shoulderL',line((sh,-slope),(neck,0))),('neckFL',curve((neck,0),(neck-.1,-.5*gy),(gx+.9,-gy+.6),(gx,-gy))),('openL',curve((gx,-gy),(gx*.72,-gy-.3*(V-gy)),(.5,-V+2.5),(0,-V)))]
    rear=[('sideL',half(1)[0][1]),('holeBL',half(1)[1][1]),('shoulderL',line((sh,-slope),(neck,0))),('neckBL',curve((neck,0),(neck-.2,-1.2),(.62*neck,-2.),(0,-2.)))]
    around=torso(top,z0,[(slope,sh),(depth,W),(mid,waist),(L,low)],.112,.155); free=('hemF','hemB','cuffL','cuffR','openL','openR')
    g.piece('front',[('hemF',line((-low,-L),(low,-L)))]+front+mirrored(front),around(False),free=free); g.piece('back',[('hemB',line((-low,-L),(low,-L)))]+rear+mirrored(rear),around(True),free=free)
    need=long(front[1][1])+long(rear[1][1]); B=m['sleeve']/2; short=dict(m,wrist=m['cuff'],sleevelength=m['sleevelength'])
    arm=np.linalg.norm(at['Forearm_L']-at['UpperArm_L'])+np.linalg.norm(at['Hand_L']-at['Forearm_L']); sleeves(g,at,short,need,free,stop=arm-m['sleevelength']/100+.018)
    a,b=front[3][1],rear[3][1]; c=np.array([0,0,z0-.004]); P=[rounded(around(False),a[::-1],c),rounded(around(True),b,c),rounded(around(True),b[::-1]*[-1,1],c),rounded(around(False),a*[-1,1],c)]; n_=(long(a),long(b)); S=sum(n_)*2; r,o=(np.concatenate([x[i] for x in P]) for i in (0,1)); t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(r,axis=0),axis=1))]; t,i=np.unique(t,return_index=True); s=np.linspace(0,t[-1],80); r,o=(np.stack([np.interp(s,t,v[i,k]) for k in range(3)],1) for v in (r,o))
    collar(g,[('-neckFL',n_[0]),('neckBL',n_[1]),('-neckBR',n_[1]),('neckFR',n_[0])],r,o,m['stand'],m['leaf'],m['tips'],3.5,free,dict(g.fabric,bend=3e-5))
    g.extra=[patch(0,(0,-.5*(V+L)-.2),3.0,L-V-.6)]; g.buttons=[(0,(0,-y)) for y in np.arange(V+2.2,L-8,8.6)]; return g.sew().skin()
def coat(at,m,size=1.,**look):
    """A long coat of thick wool, worn open: fitted at the waist, wide at the hem, with
    lapels and a large collar."""
    g=Garment('Coat',size,dict(dict(weight=.50,warp=460,weft=400,shear=90,bend=m.get('stiff',4.5e-5),rub=.5,lift=.0078),**look.get('fabric',{})),look.get('thick',.0024),(.024,.0030),look.get('colour',(.016,.018,.034,.95))); g.split=look.get('split',3); g.weave=7
    W=m['chest']/4; sh=m['shoulder']/2; neck=m['neck']/2; depth=m['depth']; L=m['length']; slope=m['slope']; top=m['top']; z0=at['Chest'][2]+.002; rows=[(slope,sh),(depth,W),(m['waisty'],m['waist']/4),(m['hipy'],m['hip']/4),(L,m['hem']/4)]
    xe,yb,gy=m['edge'],m['break'],m['gorge']; gx=neck-m['gorgein']; side=through([(w,-d) for d,w in rows[:0:-1]]); arm=lambda dip:curve((W,-depth),(sh-dip+.6,-depth+.2),(sh-dip,-.62*depth),(sh,-slope)); H=m['hem']/4
    front=[('hemFL',line((xe,-L),(H,-L))),('sideL',side),('holeFL',arm(2.1)),('shoulderL',line((sh,-slope),(neck,0))),('neckFL',curve((neck,0),(neck-.1,-.5*gy),(gx+.8,-gy+.8),(gx,-gy))),('rollL',line((gx,-gy),(xe,-yb))),('edgeL',line((xe,-yb),(xe,-L)))]
    rear=[('sideL',side),('holeBL',arm(.8)),('shoulderL',line((sh,-slope),(neck,0))),('neckBL',curve((neck,0),(neck-.2,-1.2),(.62*neck,-2.),(0,-2.)))]
    around=torso(top,z0,rows,.132,.172); free=('hemFL','hemFR','hemB','cuffL','cuffR','edgeL','edgeR'); other=mirrored(front); other=other[-1:]+other[:-1]
    # The back has a seam down the middle that follows the small of the back, and a slit below.
    cutin=m['spine']; y1=m['slit']; spine=through([(0,-2.),(.2,-16),(cutin*.8,-m['waisty']+8),(cutin,-m['waisty']),(cutin*.35,-m['hipy']),(-1.2,-y1)],40); half=[('hemBL',line((-4.,-L),(H,-L)))]+rear+[('spine',spine),('slitL',line((-1.2,-y1),(-4.,-L)))]
    free+=('hemBL','hemBR','slitL','slitR'); back=mirrored(half); back=back[-1:]+back[:-1]
    g.piece('frontL',front,around(False),free=free); g.piece('frontR',other,around(False),free=free); g.piece('backL',half,around(True,.004),free=free); g.piece('backR',back,around(True),free=free)
    need=long(front[2][1])+long(rear[1][1]); where=sleeves(g,at,m,need,free,stop=.012)
    # Lapels: the front turns over along its roll line and lies on itself.
    R=long(front[5][1]); wide=m['lapel']; soft=dict(g.fabric,bend=m.get('soft',6e-5)); gap=.9; face=around(False)
    def roll(t): f=np.clip(t/R,0,1)[:,None]; return np.array([xe,-yb])*(1-f)+np.array([gx,-gy])*f
    for s,k in (('L',1),('R',-1)):
        mir=np.array([k,1.])
        def strip(p,k=k,mir=mir): q=roll(p[:,1]); a=np.abs(p[:,:1])/gap*math.pi; v,n=face(q*mir); return v+unit(n)*(.004*(1-np.cos(a)))-np.array([k,0,0])*(.004*np.sin(a)),np.array([-k,0,.25])+0*v
        def lapel(p,k=k,mir=mir): q=roll(p[:,1])+np.c_[np.abs(p[:,0]),0*p[:,0]]; v,n=face(q*mir); return v+unit(n)*(.009+.004*smooth(0,4,np.abs(p[:,0])))[:,None],n
        edge=[('roll'+s,line((0,R),(0,0))),('stripend'+s,line((0,0),(gap,0))),('-turn'+s,line((gap,0),(gap,R))),('striptop'+s,line((gap,R),(0,R)))]
        leaf=[('turn'+s,line((0,R),(0,0))),('rim'+s,through([(0,0),(.52*wide,.36*R),(.86*wide,.68*R),(wide,R-m['notch'])],24)),('peak'+s,line((wide,R-m['notch']),(.42*wide,R+.3),(0,R)))]
        flip=lambda e:[(a if b[0]!='-' else '-'+a,q[::-1]*[-1,1]) if False else (('-'+b.lstrip('-')) if b[0]!='-' else b[1:],q[::-1]*[-1,1]) for (b,q) in e[::-1] for a in [b]]
        # Both sides are cut from one pattern. On the right it is turned over.
        g.piece('strip',edge if k>0 else flip(edge),strip,fabric=dict(g.fabric,bend=1e-9),free=free+('stripend'+s,'striptop'+s)); g.piece('lapel'+s,leaf if k>0 else flip(leaf),lapel,fabric=soft,free=free+('rim'+s,'peak'+s))
    a,b=front[4][1],rear[3][1]; c=np.array([0,0,z0-.004]); P=[rounded(face,a[::-1],c),rounded(around(True),b,c),rounded(around(True),b[::-1]*[-1,1],c),rounded(face,a*[-1,1],c)]; n_=(long(a),long(b)); r,o=(np.concatenate([x[i] for x in P]) for i in (0,1)); t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(r,axis=0),axis=1))]; t,i=np.unique(t,return_index=True); s=np.linspace(0,t[-1],80); r,o=(np.stack([np.interp(s,t,v[i,k]) for k in range(3)],1) for v in (r,o))
    collar(g,[('-neckFL',n_[0]),('neckBL',n_[1]),('-neckBR',n_[1]),('neckFR',n_[0])],r,o,m['stand'],m['leaf'],m['tips'],m['flare'],free,soft,m.get('up',0),m.get('points',0))
    l=m['sleevelength']; w=m['wrist']; g.extra=[patch(where[s],(0,-l+6.2),w*.97,4.6) for s in 'LR']+[patch(k,(x*(xe+11.5),-m['hipy']+1.),3.4,15,x*-14) for k,x in ((0,1),(1,-1))]; g.buttons=[(where[s],(x*w*.17,-l+6.2)) for s,x in (('L',1),('R',1))]; g.canvas=m.get('up',0) or np.any(m.get('points',0)); g.firm=not m.get('up',0); return g.sew().skin()
def strap(at,m,size=1.,**look):
    """A leather strap across the chest, from one shoulder to the other hip: a closed loop
    that presses on what is under it. trunk: places of the bare body, over: how thick the
    clothes below are."""
    from film_fittings import around
    wide=m.get('wide',3.6); S,H=at['UpperArm_L'],at['Hips']; P=np.array([S[0]*m.get('in',.56),S[1]+.075,0]); Q=np.array([-.166,H[1]+m.get('low',.055),0]); k=1 if m.get('shoulder','L')=='L' else -1; P[0]*=k; Q[0]*=k
    a=unit(Q-P); n=np.array([a[1],-a[0],0.]); x=m['trunk']; x=x[np.abs((x-P)@n)<.03]; c=P+a*((x-P)@a).mean(); c[2]=x[:,2].mean(); h=wide/2
    def loop(points):
        """The strap is tight: it runs straight from one high place under it to the next."""
        path,out=around(points[np.abs((points-c)@n)<h/100+.004],c,a,np.array([0,0,1.]),360); top=int(np.argmax(path@-a)); path,out=np.roll(path,-top,0),np.roll(out,-top,0); side=unit(np.cross(np.gradient(path,axis=0),out)); return path,out,side,np.linalg.norm(np.roll(path,-1,0)-path,axis=1).sum()
    path,out,side,full=loop(x); L=100*(full+2*math.pi*(m.get('over',.008)+.004))*m.get('slack',1.0)
    g=Garment('Strap',size,dict(weight=2.6,warp=5200,weft=5200,shear=900,bend=2.2e-4,rub=.6,lift=.014),look.get('thick',.0030),(.0006,.0026),look.get('colour',(.050,.027,.018,.42))); g.split=4; g.weave=4
    def place(p,ways=None,off=.040): path_,out_,side_,_=ways or (path,out,side,0); t=(p[:,0]/L)%1*360; i=np.floor(t).astype(int); f=(t-i)[:,None]; w=lambda v:v[i%360]*(1-f)+v[(i+1)%360]*f; o=unit(w(out_)); return w(path_)+o*off+unit(w(side_))*(p[:,1:]/100),o
    def tighten(points,off):
        """Lays the strap around what hangs under it now, and cuts it to that length."""
        ways=loop(points); flat=g.flat[0]*100; at_=place(flat,ways,off)[0]; many=np.bincount(g.point); g.x=np.stack([np.bincount(g.point,at_[:,k]) for k in range(3)],1)/many[:,None]; k=100*(ways[3]+2*math.pi*off)/L; g.corner=g.corner*[k,1.]
    g.tighten=tighten; g.piece('strap',[('edgeA',line((0,-h),(L,-h))),('close',line((L,-h),(L,h))),('-edgeB',line((L,h),(0,h))),('-close',line((0,h),(0,-h)))],place,free=('edgeA','edgeB'),hold=m.get('hold',0)); g.extra=[]; return g.sew().skin()
def layers(garments,placed,belt=None,body=None):
    """Puts settled clothes in order, from the inside out. placed: where each was sewn.
    A collar that is worn up keeps the shape of its canvas, the coat hangs over the belt,
    and a strap lies tight on everything below it."""
    from scipy.spatial import cKDTree
    by={g.name:g for g in garments}; coat=by.get('Coat'); strap=by.get('Strap')
    if coat is not None and getattr(coat,'canvas',0):
        ids=lambda k:np.unique(coat.point[coat.start[k]:coat.start[k+1]]); parts=[k for k,n in enumerate(coat.names) if n in ('stand','strip','leaf')]; rest=np.unique(np.concatenate([ids(k) for k in range(len(coat.names)) if k not in parts])); mine=np.unique(np.concatenate([ids(k) for k in parts])); seam=np.intersect1d(mine,rest); free=np.setdiff1d(mine,rest); k=np.clip(coat.held[free]/CANVAS,0,1)[:,None] if coat.firm else np.ones((len(free),1))
        # The strap runs under what stands out, and lies on what is folded. It has to know that too
        # when the cloth was settled before and already has its shape.
        coat.collar=free[k[:,0]>.05]
        if placed is not None:
            was=placed['Coat']; d,i=cKDTree(was[seam]).query(was[free],12); w=1/np.maximum(.01,d)**2; w/=w.sum(1,keepdims=True); shape=was[free]+((coat.x[seam]-was[seam])[i]*w[...,None]).sum(1); coat.x[free]=coat.x[free]*(1-k)+shape*k
    if coat is not None and belt is not None:
        # belt: its outer line around her, and how high it is.
        path,high,half=belt; mid=path.mean(0); turn=lambda v:np.arctan2(v[:,0]-mid[0],v[:,2]-mid[2]); far=lambda v:np.hypot(v[:,0]-mid[0],v[:,2]-mid[2]); o=np.argsort(turn(path)); least=np.interp(turn(coat.x),turn(path)[o],far(path)[o],period=2*math.pi)+.0052; r=far(coat.x); need=np.maximum(0,least-r)*smooth(half+.055,half+.012,np.abs(coat.x[:,1]-high)); coat.x=coat.x+unit((coat.x-mid)*[1,0,1])*need[:,None]
        # It has to stay there when it hangs in a film, so it keeps that far from the body.
        near=smooth(half+.045,half+.010,np.abs(coat.x[:,1]-high)); far_=cKDTree(body).query(coat.x)[0]; coat.room=np.minimum(.030,far_)*near*(least-r>-.006)
    if strap is not None:
        below=[g.x if g is not coat else np.delete(g.x,getattr(g,'collar',[]),0) for g in garments if g is not strap]; strap.tighten(np.concatenate(below),.0048)
def joggers(at,m,size=1.,**look):
    """Wide soft trousers on an elastic waist, gathered by a ribbed band at the ankle."""
    wide=jeans(at,m,size,None,sew=False,**look); g=wide; l=m['cuff']; hc=m['cuffhigh']; rib=dict(g.fabric,warp=260,weft=120,bend=5e-5,weight=.40,shear=45)
    for s,k in (('L',1),('R',-1)):
        knee,ankle=at['Shin_'+s],at['Foot_'+s]; f=l*.48; r=.97*l/100/2/math.pi; e=unit(knee-ankle)
        def ring(p):
            a=np.where(p[:,0]<f,math.pi*(1-p[:,0]/f),-math.pi*(p[:,0]-f)/(l-f)); w=np.stack([k*np.cos(a),0*a,np.sin(a)],1); return ankle+e*((m['ankle']+p[:,1:2]/100+.0))+np.array([0,0,-.004])+w*r,w
        g.piece('band',[('ankle'+s,line((0,-hc),(l,-hc))),('ankleside'+s,line((l,-hc),(l,0))),('hemB'+s,line((l,0),(f,0))),('-hemF'+s,line((f,0),(0,0))),('-ankleside'+s,line((0,0),(0,-hc)))],ring,hold=.5,fabric=rib,free=('ankleL','ankleR'))
    return g.sew().skin()
def jeans(at,m,size=1.,feet=None,sew=True,**look):
    """Straight jeans with a waistband."""
    # Denim: hardly stretches, and folds only where it must.
    g=Garment('Jeans',size,dict(dict(weight=.40,warp=1100,weft=820,shear=150,bend=7e-5,rub=.45,lift=.0017),**look.get('fabric',{})),look.get('thick',.0010),(.014,.0030),look.get('colour',(.031,.049,.095,.86))); g.split=look.get('split',3)
    yc=m['inseam']; yk=m['knee']; yh=yc+8; yw=yc+m['rise']; H=m['hip']/4; w=m['waist']/4; ef=.046*m['hip']; eb=.102*m['hip']
    hf,hb=(m['hem']/2-1)/2,(m['hem']/2+1)/2; kf,kb=(m['kneewide']/2-1.2)/2,(m['kneewide']/2+1.2)/2
    Hf,Hb=H-.6,H+.6; whole=Hf+ef; fi=-whole/2; fo=whole/2
    front=dict(cf=[(fi+ef+.9,yw),(fi+ef,yh)],point=(fi,yc),hip=(fo+.3,yh)); front['side']=front['cf'][0][0]+w+.4
    bo=fo+1.0; bi=bo+.4-Hb-eb; back=dict(cf=[(bi+eb+4.1,yw+3.0),(bi+eb+.3,yh+.8)],point=(bi,yc-1.0),hip=(bo+.6,yh))
    back['side']=back['cf'][0][0]+math.sqrt((w-.4)**2-9)
    def panel(c,half,knee,rear,s):
        n='B' if rear else 'F'; o=c['hip'][0]
        out=through([(half,0),(knee,yk),(o-.9,yc-4),(o,yh),(c['side'],yw)]); inn=through([c['point'],(c['point'][0]*.60-knee*.40,yc-.30*(yc-yk)),(-knee,yk),(-half,0)])
        (x1,y1),(x2,y2)=c['cf']; px,py=c['point']; rise=np.r_[line((x1,y1),(x2,y2)),curve((x2,y2),(x2-(x1-x2)*.35,y2-.52*(y2-py)),(px+.52*(x2-px),py-.1),(px,py))[1:]]
        return [('hem%s%s'%(n,s),line((-half,0),(half,0))),('out'+s,out),('waist%s%s'%(n,s),line((c['side'],yw),(x1,y1))),('c'+n.lower(),rise),('in'+s,inn)]
    free=('hemFL','hemFR','hemBL','hemBR','bandtop') if sew else ('bandtop',)
    crotch=m['crotch']/100; end=m.get('end',0)
    for s,k in (('L',1),('R',-1)):
        hipj,knee,ankle=at['Thigh_'+s],at['Shin_'+s],at['Foot_'+s]
        for rear in (False,True):
            c=back if rear else front; edges=panel(c,hb if rear else hf,kb if rear else kf,rear,s); O=edges[1][1]; I=np.r_[edges[3][1],edges[4][1][1:]]
            def place(p,rear=rear,O=O,I=I):
                y=p[:,1]; xo=np.interp(y,O[:,1],O[:,0]); o=np.argsort(I[:,1]); xi=np.interp(y,I[o,1],I[o,0]); u=np.clip((p[:,0]-xi)/np.maximum(1,xo-xi),0,1)
                high=crotch+(y-yc)/100; f=-1 if rear else 1
                # Around the leg below, around the hips above.
                top=np.array([hipj[0]+k*.012,crotch,hipj[2]]); low=.050; foot=knee+(ankle-knee)*(knee[1]-low)/(knee[1]-ankle[1]); t=np.clip((yc-y)/yc,0,1); line_=np.array([top,knee+[0,.045,0],[foot[0],low,foot[2]]]); cut=np.array([0,(yc-yk)/yc,1])
                if end: high=np.where(y<yk,end+(y/yk)*(crotch+(yk-yc)/100-end),high); foot=knee+(ankle-knee)*(knee[1]-end)/(knee[1]-ankle[1]); line_[2]=[foot[0],end,foot[2]]
                mid=np.stack([np.interp(t,cut,line_[:,j]) for j in range(3)],1); wide=(np.interp(y,[0,yk,yc],[m['hem'],m['kneewide'],m['hip']*.62]))/100; r=np.interp(y,[0,12,yk,yc],[.84,.84,.78,.74])*wide/2/math.pi
                a=math.pi*(1-u); leg=mid+np.stack([k*r*np.cos(a),0*y,f*r*np.sin(a)],1)
                if feet:
                    # The hem starts where it ends up: on the laces in front, low behind the heel.
                    o=feet[s]; ahead=f*np.sin(a); c=o['origin']+o['z']*.056+o['x']*(.005*sum(o['ankle'])); ring=np.c_[np.full(len(y),c[0]),mid[:,1],np.full(len(y),c[2])]+o['x']*(.043*np.cos(a))[:,None]+o['z']*(.066*ahead)[:,None]
                    b_=smooth(.25,.10,mid[:,1]); leg=leg*(1-b_)[:,None]+ring*b_[:,None]; leg[:,1]+=.037*ahead*smooth(.34,.07,mid[:,1])
                    # Nowhere may it begin inside the shoe.
                    c,far=o['outline']; g=leg-c; u_,v_=g@o['x'],g@o['z']; r_=np.hypot(u_,v_); i_=(np.arctan2(v_,u_)+math.pi)/(2*math.pi)*72; h_=np.clip(((leg[:,1]+.03)/.0025).astype(int),0,79); lo=np.floor(i_).astype(int); need=np.maximum(far[lo%72,h_],far[(lo+1)%72,h_])+.0045; grow=np.where(leg[:,1]<.16,np.maximum(1,need/np.maximum(.01,r_)),1)
                    leg=leg+(o['x']*(u_*(grow-1))[:,None]+o['z']*(v_*(grow-1))[:,None])
                w1=np.stack([k*np.cos(a),0*y,f*np.sin(a)],1)
                b=math.pi/2*(1-u); hip=np.stack([k*.128*np.cos(b),high,hipj[2]+.004+f*.092*np.sin(b)],1); w2=np.stack([k*np.cos(b),0*y,f*np.sin(b)],1)
                q=smooth(yc-3,yc+8,y)[:,None]; return leg*(1-q)+hip*q,w1*(1-q)+w2*q
            g.piece(('back' if rear else 'front')+s,edges,place,free=free)
    wf,wb=long(line((front['side'],yw),front['cf'][0])),long(line((back['side'],yw),back['cf'][0])); cuts=np.cumsum([0,wf,wb,wb,wf]); hb_=m['band']; full=cuts[-1]; fit=m['bandlong']/full
    def ring(p):
        u=p[:,0]/fit/full; a=math.pi/2-2*math.pi*u; w=np.stack([np.cos(a),0*a,np.sin(a)],1)
        return np.stack([.126*np.cos(a),crotch+(yw-yc+p[:,1])/100+.01*(1-np.sin(a)),at['Thigh_L'][2]+.004+.092*np.sin(a)],1),w
    q=cuts*fit; band=dict(g.fabric,warp=1500,weft=1500,shear=400,bend=4e-4,weight=.8)
    g.piece('band',[('-waistFL',line((q[0],0),(q[1],0))),('waistBL',line((q[1],0),(q[2],0))),('-waistBR',line((q[2],0),(q[3],0))),('waistFR',line((q[3],0),(q[4],0))),
        ('bandend',line((q[4],0),(q[4],hb_))),('bandtop',line((q[4],hb_),(0,hb_))),('-bandend',line((0,hb_),(0,0)))],ring,hold=.6,fabric=band,free=free)
    return g.sew().skin() if sew else g
JEANS=(.021,.041,.103,.86); SHIRT=dict(male=(.40,.395,.38,.92),female=(.62,.60,.56,.92))
# Measures of the two bodies and the clothes that suit them.
MAN=dict(shirt=dict(chest=113,waist=106,low=107,shoulder=43.5,neck=17.6,depth=22.8,slope=5.0,length=67,drop=9.0,top=1.437,sleeve=40.5,cuff=37.5,sleevelength=21.5,band=1.9),
    jeans=dict(waist=85,bandlong=83.5,band=4.0,hip=100,rise=20.0,inseam=75.0,knee=41.5,kneewide=42,hem=39,crotch=75.2))
# Loose clothes for the female body.
COLLARED=dict(shirt=dict(chest=98,waist=84,low=96,shoulder=37.5,neck=17.2,depth=20.5,slope=4.2,length=56,top=1.402,open=15,gorge=5.2,sleeve=33,cuff=31,sleevelength=17,stand=2.8,leaf=5.6,tips=(1.6,6.6)),
    coat=dict(chest=106,waist=85,hip=111,hem=150,waisty=38,hipy=58,length=92,spine=3.0,slit=64,shoulder=39.5,neck=19.4,depth=24.5,slope=4.4,top=1.412,edge=6.0,gorge=6.5,gorgein=2.4,sleeve=38,wrist=28,sleevelength=60,lapel=10.5,notch=3.4,stand=3.8,leaf=8.0,tips=(3.2,9.6),flare=8))
COLLARED['coat']['break']=33
COLLARED['tucked']=dict(waist=79,bandlong=76.5,band=4.0,hip=95,rise=22.5,inseam=61,knee=28.5,kneewide=41,hem=25,crotch=75.8,end=.205)
LOOSE=dict(hoodie=dict(chest=110,waist=108,low=106,shoulder=42,neck=19.5,depth=24.5,slope=4.6,length=57,drop=8.5,top=1.404,sleeve=42,wrist=27,sleevelength=55,cuff=17.2,cuffhigh=6.5,hem=92,band=6.0,hood=34,hooddeep=20),
    joggers=dict(waist=86,bandlong=79,band=4.5,hip=112,rise=24.5,inseam=77.0,knee=42,kneewide=55,hem=47,crotch=75.0,end=.128,cuff=23.5,cuffhigh=5.5,ankle=.035))
WOMAN=dict(shirt=dict(chest=94,waist=84,low=96,shoulder=36.5,neck=17.4,depth=19.8,slope=4.2,length=60,drop=8.6,top=1.401,sleeve=30.5,cuff=28,sleevelength=17,band=1.7),
    jeans=dict(waist=79,bandlong=78,band=4.0,hip=96,rise=22.5,inseam=75.0,knee=42,kneewide=41,hem=37,crotch=75.8))

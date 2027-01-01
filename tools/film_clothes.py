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
        s.flat.append(p/100); s.at.append(at); s.tri.append(t+base); s.start.append(base+len(p)); s.hold.append(np.full(len(p),float(hold))); s.fabrics.append((len(t),fabric or s.fabric)); s.names.append(name)
        # How far every point is from a free edge and from a seam.
        d=np.full((len(p),2),9.); 
        for label,q in edges: k=0 if label.lstrip('-') in free else 1; d[:,k]=np.minimum(d[:,k],away(p,q)/100)
        s.seam.append(d); s.labels.append({label.lstrip('-'):ids[label]%count for label,_ in edges if label.lstrip('-') in free})
    def off(s):
        """How far each point keeps from the skin: the shirt leaves room for the trousers."""
        base=np.full(len(s.x),s.fabric['lift']); return base+(.0026*(1-smooth(.98,1.06,s.x[:,1])) if s.name=='Shirt' else 0)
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
        # The folded edge must face outward: take the turn of the piece it belongs to.
        s.bind=np.concatenate(bind); s.share=np.concatenate(share); s.up=np.concatenate(lift); s.uv=np.concatenate(rest); s.edge=np.concatenate(seam); s.inner=np.concatenate(inner); s.faces=np.concatenate(tri); s.spot=np.concatenate(spot); return s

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
def jeans(at,m,size=1.,feet=None,**look):
    """Straight jeans with a waistband."""
    # Denim: hardly stretches, and folds only where it must.
    g=Garment('Jeans',size,dict(weight=.40,warp=1100,weft=820,shear=150,bend=7e-5,rub=.45,lift=.0017),.0010,(.014,.0030),look.get('colour',(.031,.049,.095,.86))); g.split=look.get('split',3)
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
    free=('hemFL','hemFR','hemBL','hemBR','bandtop')
    crotch=m['crotch']/100
    for s,k in (('L',1),('R',-1)):
        hipj,knee,ankle=at['Thigh_'+s],at['Shin_'+s],at['Foot_'+s]
        for rear in (False,True):
            c=back if rear else front; edges=panel(c,hb if rear else hf,kb if rear else kf,rear,s); O=edges[1][1]; I=np.r_[edges[3][1],edges[4][1][1:]]
            def place(p,rear=rear,O=O,I=I):
                y=p[:,1]; xo=np.interp(y,O[:,1],O[:,0]); o=np.argsort(I[:,1]); xi=np.interp(y,I[o,1],I[o,0]); u=np.clip((p[:,0]-xi)/np.maximum(1,xo-xi),0,1)
                high=crotch+(y-yc)/100; f=-1 if rear else 1
                # Around the leg below, around the hips above.
                top=np.array([hipj[0]+k*.012,crotch,hipj[2]]); low=.050; foot=knee+(ankle-knee)*(knee[1]-low)/(knee[1]-ankle[1]); t=np.clip((yc-y)/yc,0,1); line_=np.array([top,knee+[0,.045,0],[foot[0],low,foot[2]]]); cut=np.array([0,(yc-yk)/yc,1])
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
    return g.sew().skin()
JEANS=(.021,.041,.103,.86); SHIRT=dict(male=(.40,.395,.38,.92),female=(.62,.60,.56,.92))
# Measures of the two bodies and the clothes that suit them.
MAN=dict(shirt=dict(chest=113,waist=106,low=107,shoulder=43.5,neck=17.6,depth=22.8,slope=5.0,length=67,drop=9.0,top=1.437,sleeve=40.5,cuff=37.5,sleevelength=21.5,band=1.9),
    jeans=dict(waist=85,bandlong=83.5,band=4.0,hip=100,rise=20.0,inseam=75.0,knee=41.5,kneewide=42,hem=39,crotch=75.2))
WOMAN=dict(shirt=dict(chest=94,waist=84,low=96,shoulder=36.5,neck=17.4,depth=19.8,slope=4.2,length=60,drop=8.6,top=1.401,sleeve=30.5,cuff=28,sleevelength=17,band=1.7),
    jeans=dict(waist=79,bandlong=78,band=4.0,hip=96,rise=22.5,inseam=75.0,knee=42,kneewide=41,hem=37,crotch=75.8))

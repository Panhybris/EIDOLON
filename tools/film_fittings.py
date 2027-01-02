"""What people wear besides cloth: belts, straps, buckles, buttons, chains, earrings.

Belts, straps and buttons hang on the net of a garment and move with it. Every drawn
point knows three points of the net, their shares and its height above the cloth.
Chains and earrings follow the skin. Places are in metres in film axes: x to the
person's left, y up, z forward.
"""
import math
import numpy as np
from scipy.spatial import cKDTree, ConvexHull

def unit(v): return v/np.maximum(1e-12,np.linalg.norm(v,axis=-1,keepdims=True))
def smooth(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def grid(r,c,wrap=False,close=False):
    """Triangles of a net of r rows and c columns. wrap: around the columns, close: around the rows."""
    i=np.arange(r if close else r-1)[:,None]; j=np.arange(c if wrap else c-1); a=i*c+j; b=i*c+(j+1)%c; d=((i+1)%r)*c+j; e=((i+1)%r)*c+(j+1)%c
    q=np.stack([a,b,e,d],-1).reshape(-1,4); return np.concatenate([q[:,[0,1,2]],q[:,[0,2,3]]])
def ways(p,t):
    n=np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]]); return unit(np.stack([sum(np.bincount(t[:,k],n[:,c],len(p)) for k in range(3)) for c in range(3)],1))
def outward(p,t):
    """Turns a closed shape so that it looks out."""
    a,b,c=(p[t[:,k]]-p.mean(0) for k in range(3)); return t if (np.cross(a,b)*c).sum()>0 else t[:,[0,2,1]]
def together(parts):
    n=np.cumsum([0]+[len(x[0]) for x in parts]); return np.concatenate([x[0] for x in parts]),np.concatenate([x[1]+k for x,k in zip(parts,n)])
def even(path,n,close=False):
    q=np.r_[path,path[:1]] if close else path; s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(q,axis=0),axis=1))]; x=np.linspace(0,s[-1],n+1)[:-1] if close else np.linspace(0,s[-1],n); return np.stack([np.interp(x,s,q[:,k]) for k in range(3)],1)
def lids(q,t,m):
    """Closes both ends of a tube that has m points in every ring. An open end looks hollow.
    The lid has its own points, so the edge stays sharp."""
    n=len(q); out=[(q,t)]
    for ring,other in ((q[:m],q[m:2*m]),(q[n-m:],q[n-2*m:n-m])):
        c=ring.mean(0); i=np.arange(m); f=np.stack([i,(i+1)%m,0*i+m],1); p=np.r_[ring,c[None]]; way=np.cross(p[f[:,1]]-p[f[:,0]],p[f[:,2]]-p[f[:,0]]).sum(0); out.append((p,f if way@(c-other.mean(0))>0 else f[:,[0,2,1]]))
    return together(out)
def rod(path,r,around=10,close=False):
    """A round wire along a line. r: one thickness or one for each place."""
    way=unit(np.roll(path,-1,0)-np.roll(path,1,0)) if close else unit(np.gradient(path,axis=0)); up=np.array([0,0,1.]) if abs(way[:,2]).mean()<.7 else np.array([1.,0,0]); side=unit(np.cross(way,up)); up=np.cross(side,way); a=np.linspace(0,2*math.pi,around,endpoint=False); r=np.broadcast_to(r,len(path))[:,None,None]
    p=path[:,None]+r*(side[:,None]*np.cos(a)[None,:,None]+up[:,None]*np.sin(a)[None,:,None]); q=p.reshape(-1,3); t=grid(len(path),around,True,close)
    n=np.cross(q[t[:,1]]-q[t[:,0]],q[t[:,2]]-q[t[:,0]]); c=np.repeat(path,around,0); t=t if ((q[t].mean(1)-c[t].mean(1))*n).sum()>0 else t[:,[0,2,1]]; return (q,t) if close else lids(q,t,around)
def ribbon(path,up,wide,thick,close=False):
    """A flat strap. Also gives how far each point is from the row of stitches beside its edge."""
    way=unit(np.roll(path,-1,0)-np.roll(path,1,0)) if close else unit(np.gradient(path,axis=0)); side=unit(np.cross(way,up)); up=np.cross(side,way); w,h=wide/2,thick/2; b=min(.0011,h*.9)
    x=np.r_[np.linspace(-w+b,w-b,15),w-.3*b,w,w,w-b,-w+b,-w,-w,-w+.3*b]; y=np.r_[np.full(15,h),h-.3*b,h-b,-h+b,-h,-h,-h+b,h-b,h-.3*b]; m=len(x)
    p=path[:,None]+side[:,None]*x[None,:,None]+up[:,None]*y[None,:,None]; q=p.reshape(-1,3); t=grid(len(path),m,True,close); n=np.cross(q[t[:,1]]-q[t[:,0]],q[t[:,2]]-q[t[:,0]]); c=np.repeat(path,m,0)
    if ((q[t].mean(1)-c[t].mean(1))*n).sum()<0: t=t[:,[0,2,1]]
    line=np.tile(np.where(y>0,np.abs(np.abs(x)-(w-.0042)),.02),len(path))
    if not close: q,t=lids(q,t,m); line=np.r_[line,np.full(len(q)-len(line),.02)]
    return q,t,line
def lathe(profile,n=28):
    """Turned around the upright axis: radius and height in metres."""
    r=np.array(profile,float); a=np.linspace(0,2*math.pi,n,endpoint=False); p=np.stack([r[:,:1]*np.cos(a),np.repeat(r[:,1:],n,1),r[:,:1]*np.sin(a)],-1).reshape(-1,3); return p,outward(p,grid(len(r),n,True))
def ball(c,r,n=14):
    a=np.linspace(-math.pi/2,math.pi/2,n//2+1); p,t=lathe(np.c_[np.maximum(1e-6,np.cos(a))*r,np.sin(a)*r],n); return p+c,t

class Hook:
    """A garment that other things hang on."""
    def __init__(s,g,index):
        s.g=g; s.index=index; x,t=g.x,g.net; n=np.cross(x[t[:,1]]-x[t[:,0]],x[t[:,2]]-x[t[:,0]]); s.n=unit(np.stack([sum(np.bincount(t[:,k],n[:,c],len(x)) for k in range(3)) for c in range(3)],1)); s.tree=cKDTree(x[t].mean(1))
    def near(s,q):
        """The closest place on the cloth under every point, and the height above it."""
        x,t=s.g.x,s.g.net; d,i=s.tree.query(q,14); best=np.full(len(q),1e9); bind=np.zeros((len(q),3),int); share=np.zeros((len(q),3))
        for k in range(i.shape[1]):
            T=t[i[:,k]]; a,b,c=x[T[:,0]],x[T[:,1]],x[T[:,2]]; u,v,w=b-a,c-a,q-a; uu,uv,vv,wu,wv=((m*n).sum(1) for m,n in ((u,u),(u,v),(v,v),(w,u),(w,v))); D=np.maximum(1e-18,uu*vv-uv*uv); f=np.clip((vv*wu-uv*wv)/D,0,1); g=np.clip((uu*wv-uv*wu)/D,0,1); z=np.maximum(1,f+g); f,g=f/z,g/z
            far=np.linalg.norm(a+f[:,None]*u+g[:,None]*v-q,axis=1); win=far<best; best[win]=far[win]; bind[win]=T[win]; share[win]=np.stack([1-f-g,f,g],1)[win]
        return bind,share,best
    def solve(s,q,bind,share):
        """Shares and height that bring these three points of the net exactly to q."""
        x=s.g.x; A,B,C=(x[bind[:,k]] for k in range(3)); w=share
        for _ in range(8):
            n=unit((s.n[bind]*w[...,None]).sum(1)); M=np.stack([A-C,B-C,n],-1)+1e-9*np.eye(3); r=np.linalg.solve(M,(q-C)[...,None])[...,0]; w=np.stack([r[:,0],r[:,1],1-r[:,0]-r[:,1]],1)
        # Where the three points lie almost in a line, the closest place has to do.
        bad=(np.abs(w).max(1)>4)|(np.abs(r[:,2])>.06)|~np.isfinite(w).all(1); w[bad]=share[bad]; n=unit((s.n[bind]*w[...,None]).sum(1)); up=((q-(x[bind]*w[...,None]).sum(1))*n).sum(1); return w,np.where(bad,up,r[:,2])
    def part(s,name,q,t,colour,bind=None,share=None,line=None,**more):
        if bind is None: bind,share,_=s.near(q)
        share,up=s.solve(q,bind,share); k=bind[:,0]; m=len(q); z=np.zeros((m,8)); z[:,4]=.5+np.clip(line if line is not None else .02,-.01,.01)/.02; z[:,0]=z[:,1]=1
        return dict(name=name,gl=q,t=t,j=s.g.j[k],w=s.g.w[k],rest=q,colour=colour,regions=z,ride=(s.index,bind,share,up),**more)
BLACK=(.014,.013,.013,.40); SILVER=(.62,.60,.57,.27)
def buckle(c,x,y,n,wide,high,r=.0022):
    """A frame with its pin: middle, ways to the side, up and out of the cloth."""
    e=.007; w,h=wide/2,high/2; a=np.linspace(0,math.pi/2,7)[:-1]; P=[]
    for k,(sx,sy) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))): b=a+k*math.pi/2; P+=list(np.stack([sx*(w-e)+e*np.cos(b),sy*(h-e)+e*np.sin(b)],1))
    P=np.array(P); q=even(c+P[:,:1]*x+P[:,1:]*y+n*(.0030),72,True); pin=c+np.linspace(-1,1,16)[:,None]*(w+.0006)*x+n*(.0030+.0021*np.sin(np.linspace(0,math.pi,16)))[:,None]
    return together([rod(q,r,12,True),rod(pin,r*.62,10)])
def around(points,centre,a,b,n=300):
    """A taut line around a cloud of points, in the plane of a and b."""
    q=np.stack([(points-centre)@a,(points-centre)@b],1); h=q[ConvexHull(q).vertices]; h=even(np.c_[h,0*h[:,0]],n,True)[:,:2]; f=np.fft.fft(h[:,0]+1j*h[:,1]); k=np.fft.fftfreq(n)*n; h=np.fft.ifft(f*np.exp(-(k/34)**2)); h=np.stack([h.real,h.imag],1); d=np.roll(h,-1,0)-np.roll(h,1,0); o=unit(np.stack([d[:,1],-d[:,0]],1)); o*=np.sign((o*(h-h.mean(0))).sum()); return centre+h[:,:1]*a+h[:,1:]*b,o[:,:1]*a+o[:,1:]*b
def waistline(g,thick=.0030):
    """The line of a belt around the waistband, and the way out of it."""
    k=max(i for i,n in enumerate(g.names) if n=='band'); ids=np.unique(g.point[g.start[k]:g.start[k+1]]); x=g.x[ids]; mid=np.median(x[:,1]); path,out=around(x,np.array([0,mid,x[:,2].mean()]),np.array([1.,0,0]),np.array([0,0,1.])); return path+out*(thick/2+.0016),out
def belt(hook,colour=BLACK,wide=.036,metal=SILVER,thick=.0030,wear=0):
    """A leather belt around the waistband of trousers, with its buckle in front."""
    path,out=waistline(hook.g,thick)
    q,t,line=ribbon(path,out,wide,thick,True); i=np.argmax(path[:,2]-3*np.abs(path[:,0])); c=path[i]; f=unit(out[i]); x_=unit(np.cross([0,1.,0],f)); a,b=buckle(c+f*thick/2,x_,np.array([0,1.,0]),f,.046,wide+.010)
    loop=[c+x_*.034+np.array([0,1.,0])*s*(wide/2+.002) for s in np.linspace(-1,1,12)]; l,lt,ll=ribbon(np.array(loop)+f*(thick*.9),np.broadcast_to(f,(12,3)),.010,.0022); q2,t2=together([(q,t),(l,lt)])
    return [hook.part('Belt',q2,t2,colour,line=np.r_[line,ll*0+.02],weave=4,wear=wear),hook.part('Belt buckle',a,b,metal,metal=1)]
def clasp(hook,high=1.285,metal=SILVER):
    """Buckle, tail and loop on a strap that hangs as its own garment."""
    g=hook.g; flat=g.flat[0]; L=flat[:,0].max(); w=flat[:,1].max()-flat[:,1].min(); u=np.linspace(0,L,401)[:-1]; net=g.tri[0]-g.start[0]; tree=cKDTree(flat)
    def on(u_,v_):
        # A place on the strap in its own two measures, and the way out of it.
        q=np.stack([np.mod(u_,L),v_],1); i=tree.query(q,4)[1]; d=np.maximum(1e-5,np.linalg.norm(flat[i]-q[:,None],axis=2)); s=1/d**2; s/=s.sum(1,keepdims=True); k=g.point[i+g.start[0]]; return (g.x[k]*s[...,None]).sum(1),unit((hook.n[k]*s[...,None]).sum(1))
    mid,out=on(u,0*u); front=np.where(out[:,2]>.35)[0]; i=front[np.argmin(np.abs(mid[front,1]-high))]; way=1 if mid[(i+6)%400,1]<mid[i,1] else -1; f=out[i]; a=unit(mid[(i+3*way)%400]-mid[(i-3*way)%400]); y=unit(np.cross(f,a)); b,bt=buckle(mid[i]+f*g.thick/2,a,y,f,.040,w+.011)
    s=u[i]+way*np.linspace(-.012,.135,60); m,o=on(s,0*s); k=np.ones(9)/9; smooth_=lambda v:np.stack([np.convolve(np.r_[[v[0]]*4,v[:,c],[v[-1]]*4] if False else np.pad(v[:,c],4,mode='edge'),k,'valid') for c in range(3)],1); m,o=smooth_(m),unit(smooth_(o)); t,tt,tl=ribbon(m+o*(g.thick*1.25),o,w*.93,g.thick*.85)
    j=34; lp=np.array([m[j]+unit(np.cross(o[j],m[j+1]-m[j-1]))*e*(w/2+.0020) for e in np.linspace(-1,1,12)])+o[j]*g.thick*2.1; l,lt,_=ribbon(lp,np.broadcast_to(o[j],(12,3)),.011,.0022); q,qt=together([(t,tt),(l,lt)]); colour=tuple(g.colour)
    return [hook.part('Strap tail',q,qt,colour,line=np.r_[tl,np.full(len(l),.02)],weave=4,wear=getattr(g,'wear',0)),hook.part('Strap buckle',b,bt,metal,metal=1)]
def buttons(hook,colour=(.020,.019,.020,.28),r=.0056,lift=0.):
    """Buttons at the places that the pattern names."""
    g=hook.g; out=[]
    for k,at in getattr(g,'buttons',[]):
        base=g.start[k]; t=g.tri[k]-base; f=g.flat[k][t]; v=np.array(at)/100; a=f[:,0]; u1,u2,d=f[:,1]-a,f[:,2]-a,v-a; D=u1[:,0]*u2[:,1]-u1[:,1]*u2[:,0]; b=(d[:,0]*u2[:,1]-d[:,1]*u2[:,0])/D; c=(u1[:,0]*d[:,1]-u1[:,1]*d[:,0])/D; i=np.argmax(np.minimum(np.minimum(b,c),1-b-c)); s=np.array([1-b[i]-c[i],b[i],c[i]]); ids=g.point[t[i]+base]; p=s@g.x[ids]; n=unit(s@hook.n[ids]); x=unit(np.cross([0,1.,0],n)); y=np.cross(n,x)
        disc,dt=lathe([(1e-6,.0011),(r*.30,.0011),(r*.52,.0011),(r*.66,.0019),(r*.90,.0019),(r,.0013),(r,.0002),(r*.9,0)],32); hole=[ball(np.array([hx*r*.22,.0010,hz*r*.22]),.00085,8) for hx in (1,-1) for hz in (1,-1)]; q,tt=disc,dt; w=q[:,:1]*x+q[:,2:]*y+(q[:,1:2]+lift)*n+p; out.append((w,outward(w,tt)))
    return [hook.part('Buttons '+g.name.lower(),*together(out),colour)] if out else []
def chain(skin,tri,eye,low=.204,colour=SILVER,link=.0048,wire=.00052):
    """A fine chain on the skin around the neck. low: how far under the eyes it ends."""
    n=ways(skin,tri); tree=cKDTree(skin); a=np.linspace(0,2*math.pi,241)[:-1]; b=np.minimum(a,2*math.pi-a); y=eye-.124-.004*np.cos(b)-(low-.124)*np.exp(-(b/.66)**2); mid=skin[np.abs(skin[:,1]-(eye-.14))<.01]; c=np.array([0,0,np.median(mid[:,2])]); q=np.stack([.070*np.sin(a),y,c[2]+.075*np.cos(a)],1)
    for _ in range(3): d,i=tree.query(q,12); w=1/np.maximum(1e-5,d)**2; w/=w.sum(1,keepdims=True); p=(skin[i]*w[...,None]).sum(1); m=unit((n[i]*w[...,None]).sum(1)); q=p+m*(wire*2.6); q=(np.roll(q,1,0)+2*q+np.roll(q,-1,0))/4
    # The links are wider than their wire: no part of them may lie in the skin.
    for _ in range(4): d,i=tree.query(q,12); w=1/np.maximum(1e-5,d)**2; w/=w.sum(1,keepdims=True); p=(skin[i]*w[...,None]).sum(1); m=unit((n[i]*w[...,None]).sum(1)); q=q+m*np.maximum(0,wire*4.1-((q-p)*m).sum(1))[:,None]; q=(np.roll(q,1,0)+6*q+np.roll(q,-1,0))/8
    count=int(round(np.linalg.norm(q-np.roll(q,1,0),axis=1).sum()/(link*.80))); path=even(q,count,True); way=unit(np.roll(path,-1,0)-np.roll(path,1,0)); m=m[cKDTree(q).query(path)[1]]; side=unit(np.cross(way,m)); m=np.cross(side,way); out=[]; u=np.linspace(0,2*math.pi,16,endpoint=False)
    for k in range(count):
        tilt=.55 if k%2 else -.75; s=math.cos(tilt)*side[k]+math.sin(tilt)*m[k]; out.append(rod(path[k]+np.cos(u)[:,None]*way[k]*link/2+np.sin(u)[:,None]*s*link*.29,wire,6,True))
    return (*together(out),colour)
def dagger(lobe,out,colour=SILVER):
    """A small dagger that hangs from a hoop in the ear lobe."""
    x=np.array([1.,0,0]); u=np.linspace(0,2*math.pi,40,endpoint=False); hoop=lobe+np.stack([np.sin(u)*.0030*out[0]+0*u,np.cos(u)*.0050-.0034,np.sin(u)*.0030*out[2]+np.cos(u)*0],1); parts=[rod(hoop,.00042,8,True)]; y=lobe[1]-.0100; c=np.array([lobe[0]+.0006*np.sign(lobe[0]),0,lobe[2]])
    ring=np.stack([c[0]+0*u,y+np.cos(u)*.0016,c[2]+np.sin(u)*.0016],1); parts.append(rod(ring,.00038,8,True)); y-=.0031; parts.append(ball(np.array([c[0],y,c[2]]),.0016)); grip,t=lathe([(.0008,-.0012),(.0010,-.0024),(.0008,-.0036),(.0010,-.0046)],14); parts.append((grip+[c[0],y,c[2]],t)); y-=.0052
    parts.append(rod(np.array([[c[0],y,c[2]-.0052],[c[0],y,c[2]],[c[0],y,c[2]+.0052]])+0,.00062,10)); parts+= [ball(np.array([c[0],y,c[2]+s*.0056]),.0013,12) for s in (1,-1)]+[ball(np.array([c[0],y,c[2]]),.0016,12)]
    h=np.linspace(0,1,14); w=.0021*(1-.18*h)*np.sqrt(np.clip((1-h)*3.2,0,1))+1e-6; rows=np.stack([np.stack([c[0]+np.array([0,.34,0,-.34])*b,np.full(4,y-.0006-.0225*a),c[2]+np.array([1,0,-1,0])*b],1) for a,b in zip(h,w)]); p=rows.reshape(-1,3); t=outward(p,grid(14,4,True)); p=p[t].reshape(-1,3); parts.append((p,np.arange(len(p)).reshape(-1,3)))
    return (*together(parts),colour)

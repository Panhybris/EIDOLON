"""Traces a drawing: clean ink lines and flat colour areas, sharp at any size.

    python tools/trace_drawing.py PICTURE.png|FOLDER [MORE ...] OUT.ink [--colours 40] [--touch HAND.json] [--into OLD.ink] [--flat] [--check]

The pictures need a clear background (PNG with alpha). Several pictures become several
drawings of one figure, all painted from the same small set of colours. Every ink line is
found at its darkest place, finer than one point of the picture, and gets its own thickness
along the way, so it swells and thins as the hand drew it. Between the lines the colours
become flat areas. Large black places stay areas.

--flat is for a clean drawing in flat colours, such as a character sheet: there the ink is
an area like every other colour and keeps exactly the shape that it was drawn with.

The file is text (JSON). Lengths are points of the picture, with the feet at 0,0 and up
counted upward. film/tools/drawn.js paints it. Everything happens on this computer.
"""
import gzip,json,math,os,re,sys
import numpy as np
from PIL import Image
from scipy import ndimage as I
import numba as nb
S=4          # how much finer than the picture the work is done
REACH=2.7    # lines up to about twice this width count as lines, in points of the picture
lin=lambda a:np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4); srgb=lambda a:np.where(a<=.0031308,a*12.92,1.055*np.maximum(a,1e-9)**(1/2.4)-.055)
M1=np.array([[.4122214708,.5363325363,.0514459929],[.2119034982,.6806995451,.1073969566],[.0883024619,.2817188376,.6299787005]]); M2=np.array([[.2104542553,.7936177850,-.0040720468],[1.9779984951,-2.4285922050,.4505937099],[.0259040371,.7827717662,-.8086757660]])
HUE=np.array([.8,1.45,1.45])   # two colours differ more by their hue than by their light
def lab(c): return np.cbrt(np.maximum(lin(c)@M1.T,0))@M2.T*HUE   # Oklab: distances as the eye sees them
def rgb(l): return np.clip(srgb((((l/HUE)@np.linalg.inv(M2).T)**3)@np.linalg.inv(M1).T),0,1)
luma=lambda c:c@np.array([.299,.587,.114])
def disc(r): y,x=np.ogrid[-math.ceil(r):math.ceil(r)+1,-math.ceil(r):math.ceil(r)+1]; return x*x+y*y<=r*r

def read(path):
    a=(path if isinstance(path,np.ndarray) else np.asarray(Image.open(path).convert('RGBA')).astype(float)/255); a=np.pad(a,((6,6),(6,6),(0,0))); return a
def peel(a):
    """Takes the ink off. Gives how much ink lies on each point, and the colours below it."""
    al=a[...,3]; c=a[...,:3]; solid=al>.9; near=I.distance_transform_edt(~solid,return_indices=True)[1]; c=c[near[0],near[1]]; y=luma(c)
    # The paper around the figure is clear: there the brightest colour close by counts.
    inside=np.where(solid,y,-1); wide=I.grey_dilation(inside,footprint=disc(REACH)); wide=np.where(wide<0,1,wide); wide=I.grey_erosion(np.where(I.binary_dilation(solid,disc(REACH)),wide,9),footprint=disc(REACH)); wide=np.maximum(np.where(wide>8,y,wide),y); dark=np.clip((wide-y)/np.maximum(wide-.06,.05),0,1)
    # Thin light lines, such as shine on hair, come off as well. They are drawn again later.
    flat=np.where(solid,y,9); under=I.grey_dilation(I.grey_erosion(np.where(I.binary_dilation(solid,disc(REACH)),np.where(solid,y,I.grey_erosion(flat,footprint=disc(REACH))),0),footprint=disc(1.9)),footprint=disc(1.9)); gloss=np.where(solid&(I.minimum_filter(al,5)>.9),np.clip(y-under,0,1),0); gloss=np.where(dark<.25,gloss,0)
    core=I.binary_dilation(dark>.30,disc(1.5)); rim=I.minimum_filter(al,3)>.9; bare=solid&(dark<.07)&~core&rim; bare|=solid&(dark<.035)&rim&~I.binary_dilation(dark>.30,disc(1.0)); bare&=~(gloss>.045); near=I.distance_transform_edt(~bare,return_indices=True)[1]; base=c[near[0],near[1]]
    by=luma(np.stack([I.gaussian_filter(base[...,k],.8) for k in range(3)],-1)); ink=.05
    # A line on the edge of the figure is cut by the clear paper.
    k=np.clip((by-y)/np.maximum(by-ink,.03),0,1)*(by>.13); base=calm(base,solid,2,2); near=I.distance_transform_edt(~solid,return_indices=True)[1]; return al,base[near[0],near[1]],np.where(al>.02,k*al,0),near,(np.clip(gloss/.16,0,1),c,k)
@nb.njit(cache=True)
def calm(c,ok,r,rounds):
    """Soft borders between two colours become sharp: each point takes the mean of the calmest of
    eight windows that touch it (after Kuwahara 1976)."""
    H,W,_=c.shape
    for _ in range(rounds):
        o=c.copy()
        for y in range(H):
            for x in range(W):
                if not ok[y,x]: continue
                best=1e9
                for sy,sx in ((-1,-1),(-1,0),(-1,1),(0,-1),(0,1),(1,-1),(1,0),(1,1)):
                    n=0; a=b=d=aa=0.
                    for j in range(-r,r+1):
                        for i in range(-r,r+1):
                            v=y+sy*r+j if sy else y+j; u=x+sx*r+i if sx else x+i
                            if (sy and (v-y)*sy<0) or (sx and (u-x)*sx<0) or v<0 or u<0 or v>=H or u>=W or not ok[v,u]: continue
                            if sy==0 and abs(j)>r-1 or sx==0 and abs(i)>r-1 or abs(v-y)>r+1 or abs(u-x)>r+1: continue
                            p,q,s=c[v,u,0],c[v,u,1],c[v,u,2]; n+=1; a+=p; b+=q; d+=s; aa+=p*p+q*q+s*s
                    if n<3: continue
                    var=(aa-(a*a+b*b+d*d)/n)/n+2e-5
                    if var<best: best=var; o[y,x,0]=a/n; o[y,x,1]=b/n; o[y,x,2]=d/n
        c=o
    return c
def fine(f,order=3): return I.zoom(f,S,order=order,mode='nearest',grid_mode=True)

@nb.njit(cache=True)
def loops(f,level):
    """Closed lines of equal height (marching squares). Inside lies on the left."""
    H,W=f.shape; done=np.zeros((H,W,2),np.uint8); out=[]
    # An edge of the net is named by its point and by its way: 0 to the right, 1 down.
    for y0 in range(H-1):
        for x0 in range(W-1):
            if done[y0,x0,0] or (f[y0,x0]>level)==(f[y0,x0+1]>level): continue
            y,x,w=y0,x0,0; from_=0 if f[y0,x0]>level else 1; pts=[]
            # Cells are entered so that the higher side stays on the left hand.
            cy,cx=(y0,x0) if from_==0 else (y0-1,x0); start=(y0,x0,0); ok=True
            while True:
                if done[y,x,w]: break
                done[y,x,w]=1; a=f[y,x]; b=f[y,x+1] if w==0 else f[y+1,x]; t=(level-a)/(b-a); pts.append((x+t if w==0 else float(x),float(y) if w==0 else y+t))
                if cy<0 or cx<0 or cy>=H-1 or cx>=W-1: ok=False; break
                c=(f[cy,cx]>level,f[cy,cx+1]>level,f[cy+1,cx+1]>level,f[cy+1,cx]>level)
                # The sides of a cell: 0 top, 1 right, 2 bottom, 3 left.
                side=0 if (w==0 and y==cy) else 2 if w==0 else 3 if x==cx else 1; best=-1
                for d in (1,2,3):
                    s=(side+d)%4
                    if c[s]!=c[(s+1)%4]:
                        # With four crossings the middle decides which corners belong together.
                        if best<0: best=s
                        else:
                            mid=.25*(f[cy,cx]+f[cy,cx+1]+f[cy+1,cx+1]+f[cy+1,cx])>level; first=(side+1)%4; last=(side+3)%4; best=first if c[(side+1)%4]!=mid else last
                            break
                if best<0: ok=False; break
                y,x,w,cy,cx=(cy,cx,0,cy-1,cx) if best==0 else (cy,cx+1,1,cy,cx+1) if best==1 else (cy+1,cx,0,cy+1,cx) if best==2 else (cy,cx,1,cy,cx-1)
            if ok and len(pts)>3: out.append(np.array(pts))
    return out
def area(p): return .5*float(np.sum(p[:,0]*np.roll(p[:,1],-1)-np.roll(p[:,0],-1)*p[:,1]))
@nb.njit(cache=True)
def _few(p,tol):
    n=len(p); keep=np.zeros(n,np.bool_); keep[0]=keep[n-1]=True; stack=[(0,n-1)]
    while stack:
        a,b=stack.pop(); q=p[b]-p[a]; l=math.sqrt(q[0]*q[0]+q[1]*q[1]); far=0.; at=-1
        for i in range(a+1,b):
            r=p[i]-p[a]; d=abs(q[0]*r[1]-q[1]*r[0])/l if l>1e-9 else math.sqrt(r[0]*r[0]+r[1]*r[1])
            if d>far: far=d; at=i
        if far>tol: keep[at]=True; stack.append((a,at)); stack.append((at,b))
    return keep
def few(p,tol,ring=False):
    """Leaves out points that the line does not need."""
    if len(p)<4: return p
    if ring:
        far=int(np.argmax(((p-p[0])**2).sum(1))); a=p[:far+1]; b=np.r_[p[far:],p[:1]]; return np.r_[a[_few(a,tol)][:-1],b[_few(b,tol)][:-1]]
    return p[_few(p,tol)]
def relax(p,s,ring):
    """Smooths a line along its own length and leaves real corners alone."""
    if len(p)<8: return p
    d=np.r_[0,np.cumsum(np.hypot(*np.diff(np.r_[p,p[:1]] if ring else p,axis=0).T))]; L=d[-1]; n=max(8,int(L/.25)); t=np.linspace(0,L,n,endpoint=not ring); q=np.r_[p,p[:1]] if ring else p; u=np.stack([np.interp(t,d,q[:,i]) for i in (0,1)],1); step=L/n
    mode='wrap' if ring else 'nearest'; way=lambda a:(np.roll(u,-a,0)-u if ring else u[np.minimum(np.arange(n)+a,n-1)]-u); k=max(2,int(round(1.1/step))); f,b=way(k),(np.roll(u,k,0)-u if ring else u[np.maximum(np.arange(n)-k,0)]-u)
    turn=1+(f*b).sum(1)/np.maximum(1e-9,np.hypot(*f.T)*np.hypot(*b.T)); hard=I.maximum_filter1d((turn>.62)*1.,2*max(1,int(.5/step))+1,mode=mode); soft=np.stack([I.gaussian_filter1d(u[:,i],s/step,mode=mode) for i in (0,1)],1)
    if not ring: soft[0],soft[-1]=u[0],u[-1]
    w=I.gaussian_filter1d(hard,.35/step,mode=mode)[:,None]; w=np.clip(w*1.3,0,1); return u*w+soft*(1-w)

R=3
def ridge(k):
    """Where a line of ink has its darkest middle, and which way it runs (Steger 1998), at the
    width that fits best."""
    f=np.clip(I.zoom(k,R,order=3,mode='nearest',grid_mode=True),0,1); best=np.zeros_like(f)-1; keep=[np.zeros_like(f) for _ in range(4)]
    for s in (.62*R,.95*R,1.45*R):
        d=lambda *o:I.gaussian_filter(f,s,order=o); gy,gx,yy,xx,xy=d(1,0),d(0,1),d(2,0),d(0,2),d(1,1); m=.5*(xx+yy); q=np.sqrt((.5*(xx-yy))**2+xy*xy); low=m-q; a=.5*np.arctan2(2*xy,xx-yy)+np.pi/2; nx,ny=np.cos(a),np.sin(a)
        t=-(gx*nx+gy*ny)/np.minimum(xx*nx*nx+2*xy*nx*ny+yy*ny*ny,-1e-9); force=-low*s**1.5; ok=(force>best); best=np.where(ok,force,best)
        for i,v in enumerate((nx,ny,t*nx,t*ny)): keep[i]=np.where(ok,v,keep[i])
    nx,ny,tx,ty=keep; on=(np.abs(tx)<=.62)&(np.abs(ty)<=.62); return f,np.where(on,best,0),nx,ny,tx,ty
@nb.njit(cache=True)
def follow(force,nx,ny,tx,ty,hi,lo,order):
    """Walks along the ridges, the strongest first."""
    H,W=force.shape; used=np.zeros((H,W),np.int32); out=[]; num=0
    for o in order:
        y0,x0=o//W,o%W
        if used[y0,x0] or force[y0,x0]<hi: continue
        num+=1; halves=[]; hits=[]
        for way in (1.,-1.):
            y,x=y0,x0; dx,dy=-ny[y,x]*way,nx[y,x]*way; pts=[(x+tx[y,x],y+ty[y,x])]; hit=0; used[y,x]=num
            while True:
                best=9.; by=bx=-1
                for ay in (-1,0,1):
                    for ax in (-1,0,1):
                        if (ay==0 and ax==0) or (ax*dx+ay*dy)/math.sqrt(ax*ax+ay*ay)<.55: continue
                        v,u=y+ay,x+ax
                        if v<1 or u<1 or v>=H-1 or u>=W-1 or force[v,u]<lo: continue
                        px,py=u+tx[v,u]-pts[-1][0],v+ty[v,u]-pts[-1][1]; c=abs(-ny[v,u]*dx+nx[v,u]*dy); cost=math.sqrt(px*px+py*py)+1.2*math.acos(min(1.,c))
                        if cost<best: best=cost; by=v; bx=u
                if by<0: break
                if used[by,bx]:
                    if used[by,bx]!=num: hit=used[by,bx]; pts.append((bx+tx[by,bx],by+ty[by,bx]))
                    elif len(pts)>12 and abs(by-y0)<2 and abs(bx-x0)<2: hit=-1; pts.append(pts[0])
                    break
                ex,ey=-ny[by,bx],nx[by,bx]
                if ex*dx+ey*dy<0: ex,ey=-ex,-ey
                # Neighbours across the line belong to it and start no line of their own.
                for s in (-1,1):
                    v,u=int(round(by+s*ny[by,bx])),int(round(bx+s*nx[by,bx]))
                    if 0<=v<H and 0<=u<W and not used[v,u]: used[v,u]=num
                y,x=by,bx; used[y,x]=num; dx,dy=.5*dx+.5*ex,.5*dy+.5*ey; l=math.sqrt(dx*dx+dy*dy)+1e-9; dx/=l; dy/=l; pts.append((x+tx[y,x],y+ty[y,x]))
            halves.append(pts); hits.append(hit)
        line=halves[1][::-1]+halves[0][1:]; out.append((np.array(line),hits[1],hits[0]))
    return out
def length(p): return np.r_[0,np.cumsum(np.hypot(*np.diff(p[:,:2],axis=0).T))]
def even(p,step): d=length(p); n=max(2,int(round(d[-1]/step))+1); t=np.linspace(0,d[-1],n); return np.stack([np.interp(t,d,p[:,i]) for i in range(p.shape[1])],1)
def strokes(k,al,least=2.6,thinnest=.22):
    """Every ink line as a path with its own thickness. Thick places come back as a mask."""
    fat=np.clip(fine(k),0,1); inner=I.distance_transform_edt(fat>.5)/S; blob=I.binary_dilation(inner>2.6,disc(2.8*S))&(fat>.5) if (inner>2.6).any() else np.zeros(fat.shape,bool)
    f,force,nx,ny,tx,ty=ridge(k); order=np.argsort(-force,axis=None); order=order[:int((force>.10).sum())]; raw=follow(force,nx,ny,tx,ty,.10,.045,order)
    ps=[even(p/R,.5) for p,a,b in raw if length(p)[-1]/R>1.0]; val=lambda p:I.map_coordinates(f,[p[:,1]*R,p[:,0]*R],order=1,mode='constant')
    # Lines that go on after a small gap become one line.
    def ends(p): m=min(6,len(p)-1); a=p[0]-p[m]; b=p[-1]-p[-1-m]; return a/max(1e-9,np.hypot(*a)),b/max(1e-9,np.hypot(*b))
    go=True
    while go:
        go=False; E=[(i,e,ps[i][0 if e==0 else -1],ends(ps[i])[e]) for i in range(len(ps)) for e in (0,1)]; P=np.array([e[2] for e in E]); D=np.array([e[3] for e in E]); best=None; near=np.hypot(P[:,None,0]-P[None,:,0],P[:,None,1]-P[None,:,1]); turn=-(D@D.T)
        for a,b in zip(*np.nonzero(np.triu(near<4.2,1))):
            if E[a][0]==E[b][0]: continue
            g=P[b]-P[a]; l=near[a,b]; along=1 if l<.8 else min((g@D[a])/l,(-g@D[b])/l); mid=val(np.linspace(P[a],P[b],7)).mean() if l>.3 else 1
            if turn[a,b]<.55 or along<.45 or mid<.16+.05*l: continue
            c=l*.3-turn[a,b]-along-.4*mid
            if best is None or c<best[0]: best=(c,a,b)
        if best:
            _,a,b=best; i,e=E[a][:2]; j,h=E[b][:2]; p=ps[i] if e==1 else ps[i][::-1]; q=ps[j] if h==0 else ps[j][::-1]; new=even(np.r_[p,q],.5); ps=[v for n,v in enumerate(ps) if n not in (i,j)]+[new]; go=True
    out=[]; cloud=[(i,p) for i,p in enumerate(ps)]
    for i,p in cloud:
        L=length(p)[-1]; tip=[False,False]
        # A free end that points at another line over ink is drawn up to it.
        for e in (0,1):
            at=p[0] if e==0 else p[-1]; d=ends(p)[e]; best=None
            for j,q in cloud:
                v=q-at; r=np.hypot(*v.T)
                if j==i: continue
                m=(r<3.0)&((v@d>.25*r)|(r<.9)); 
                if m.any(): n=np.where(m,r,9).argmin(); best=(r[n],q[n]) if best is None or r[n]<best[0] else best
            if best and val(np.linspace(at,best[1],6)).mean()>.30: p=np.r_[best[1][None],p] if e==0 else np.r_[p,best[1][None]]; tip[e]=True
        if L<least and not all(tip): continue
        if L<1.6: continue
        p=even(p,.4); n=len(p); z=np.stack([I.gaussian_filter1d(p[:,i],2.0,mode='nearest') for i in (0,1)],1); z[0],z[-1]=p[0],p[-1]; d=np.gradient(z,axis=0); d/=np.maximum(1e-9,np.hypot(*d.T))[:,None]; o=np.stack([-d[:,1],d[:,0]],1); r=np.arange(-3.6,3.61,.1); Q=z[:,None]+o[:,None]*r[None,:,None]; g=I.map_coordinates(f,[Q[...,1]*R,Q[...,0]*R],order=1,mode='constant'); mid=len(r)//2; ok=np.ones_like(g,bool)
        # Only the hump around the path counts: stop where the ink has fallen off or rises again.
        for way in (1,-1):
            top=g[:,mid].copy(); low=top.copy(); live=np.ones(len(g),bool); c=mid
            while 0<=c+way<len(r): c+=way; h=g[:,c]; top=np.maximum(top,h); live&=~((h<.08*top+.02)|((h>low+.04)&(low<.7*top))); low=np.minimum(low,h); ok[:,c]=live
        g=np.where(ok,g,0); w=g.sum(1)*.1; c=(g*r).sum(1)/np.maximum(1e-9,g.sum(1)); s=np.arange(n)*.4; edge=np.zeros(n,bool)
        if tip[0]: edge|=s<1.2
        if tip[1]: edge|=s[-1]-s<1.2
        good=~edge if (~edge).sum()>2 else np.ones(n,bool); w=np.interp(s,s[good],w[good]); c=np.interp(s,s[good],np.clip(c[good],-.8,.8)); w=I.median_filter(w,5,mode='nearest'); w=I.gaussian_filter1d(w,3.,mode='nearest'); q=z+o*I.gaussian_filter1d(c,2.,mode='nearest')[:,None]
        for e in (0,1):
            if tip[e]: q[0 if e==0 else -1]=p[0 if e==0 else -1]
            else: w=w*(.2+.8*np.clip((s if e==0 else s[-1]-s)/1.6,0,1)**.6)   # a free end runs out thin
        if w.max()<thinnest: continue
        keep=_few(np.c_[q,w*.5],.03) if False else _few(q.copy(),.03); keep[np.arange(0,n,6)]=True; out.append(dict(p=q[keep]-.5/R*0,w=w[keep],tip=tip))
    return out,blob,fat

def colours(samples,n,seed=3,plain=0.):
    """A small set of colours for all drawings. Close ones are joined. plain: also those that lie
    this close on the screen, because nobody sees the difference between two near blacks."""
    rng=np.random.default_rng(seed); x=samples; c=[x[rng.integers(len(x))]]
    for _ in range(n-1): d=np.min([((x-q)**2).sum(1) for q in c],0); d=np.minimum(d,np.quantile(d,.995)); c.append(x[rng.choice(len(x),p=d/d.sum())])
    c=np.array(c)
    for _ in range(40):
        l=np.argmin(((x[:,None]-c[None])**2).sum(2),1); c=np.array([x[l==i].mean(0) if (l==i).any() else c[i] for i in range(len(c))])
    w=np.bincount(l,minlength=len(c)).astype(float); c=c.copy()
    while len(c)>3:
        d=np.sqrt(((c[:,None]-c[None])**2).sum(2))
        if plain: q=rgb(c); d=np.minimum(d,np.sqrt(((q[:,None]-q[None])**2).sum(2))*.036/plain)
        np.fill_diagonal(d,9); i,j=np.unravel_index(np.argmin(d),d.shape)
        if d[i,j]>.036: break
        c[i]=(c[i]*w[i]+c[j]*w[j])/(w[i]+w[j]); w[i]+=w[j]; c=np.delete(c,j,0); w=np.delete(w,j)
    # A rare colour that no other one can stand for gets its own place, such as the blue of an eye.
    for _ in range(6):
        d=np.sqrt(((x[:,None]-c[None])**2).sum(2).min(1)); m=d>.085
        if m.sum()<max(12,len(x)*2e-4): break
        q=x[m]; h=q[np.argmax(d[m])]
        for _ in range(8): t=((q-h)**2).sum(1)<.06**2; h=q[t].mean(0)
        c=np.r_[c,h[None]]
    return c
def flats(base,al,near,blob,pal,least=5.):
    """Flat areas: every point takes the colour that fits best with its neighbours."""
    l=lab(base); cost=np.stack([I.gaussian_filter(((l-q)**2).sum(-1),.7) for q in pal]); inside=fine(al)>.5; who=np.zeros(inside.shape,int); low=np.full(inside.shape,9.)
    for i,c in enumerate(cost): c=I.zoom(c,S,order=1,mode='nearest',grid_mode=True); m=c<low; low[m]=c[m]; who[m]=i
    at=I.distance_transform_edt(~inside,return_indices=True)[1]; who=who[at[0],at[1]]
    for step in range(3):
        # Borders straighten and thin seams close: each point takes the colour that most of its
        # neighbours have, counted softly (Merriman, Bence and Osher 1992).
        top=np.zeros(inside.shape); new=who.copy()
        for i in np.unique(who): g=I.gaussian_filter((who==i).astype(np.float32),(.75,.6,.5)[step]*S,mode='nearest'); m=g>top; top[m]=g[m]; new[m]=i
        who=new; drop=np.zeros_like(inside)
        for i in np.unique(who):
            m,n=I.label(who==i); size=np.bincount(m.ravel()); bad=size<least*S*S; bad[0]=False; drop|=bad[m]
        if drop.any(): at=I.distance_transform_edt(drop,return_indices=True)[1]; who=who[at[0],at[1]]
    return who,inside
def shapes(who,inside,pal):
    """Outlines of the areas. Each reaches a little under its neighbours, so no gap shows."""
    out=[]; reach=I.binary_dilation(inside,disc(1.2*S))
    for i in range(len(pal)):
        m,n=I.label((who==i)&reach)
        for j,box in enumerate(I.find_objects(m),1):
            if box is None: continue
            pad=S*2; y0,x0=max(0,box[0].start-pad),max(0,box[1].start-pad); cut=(slice(y0,box[0].stop+pad),slice(x0,box[1].stop+pad)); g=(m[cut]==j); size=g.sum()/S**2; f=I.gaussian_filter(np.pad(g.astype(float),2),.30*S); rings=loops(f,.34); ring=[relax((p-2+[x0,y0]+.5)/S,.5,True) for p in rings if abs(area(p))>S*S*1.5]
            if ring: out.append(dict(c=i,size=size,rings=[few(p,.03,True) for p in ring]))
    out.sort(key=lambda s:-s['size']); return out
def outline(al):
    f=I.gaussian_filter(np.pad(fine(al),2),.3*S); return [relax((p-2+.5)/S,.5,True) for p in loops(f,.5) if abs(area(p))>S*S*6]
def rims(edge,full,al):
    """The line around the figure: how far the ink reaches inward from each place of the edge."""
    out=[]; f=np.clip(I.zoom(full,R,order=1,mode='nearest',grid_mode=True),0,1)
    for p in edge:
        q=even(np.r_[p,p[:1]],.4)[:-1]; n=len(q)
        if n<12: continue
        z=np.stack([I.gaussian_filter1d(q[:,i],1.2,mode='wrap') for i in (0,1)],1); d=np.roll(z,-1,0)-np.roll(z,1,0); d/=np.maximum(1e-9,np.hypot(*d.T))[:,None]; o=np.stack([-d[:,1],d[:,0]],1); t=z+o*.9
        if I.map_coordinates(al,[t[:,1]-.5,t[:,0]-.5],order=1).mean()<I.map_coordinates(al,[(z-o*.9)[:,1]-.5,(z-o*.9)[:,0]-.5],order=1).mean(): o=-o
        r=np.arange(.25,4.3,.1); Q=z[:,None]+o[:,None]*r[None,:,None]; g=I.map_coordinates(f,[Q[...,1]*R-.5,Q[...,0]*R-.5],order=1,mode='nearest'); live=np.ones(n,bool); top=g[:,0].copy(); low=top.copy(); w=np.zeros(n)
        for i in range(len(r)): h=g[:,i]; top=np.maximum(top,h); live&=~(((h<.30*top)|(h<.12))&(r[i]>.9))&~((h>low+.06)&(low<.72*top)); low=np.minimum(low,h); w+=np.where(live,h,0)*.1
        w=np.where(top>.30,w+.15,0); w=I.median_filter(w,7,mode='wrap'); w=I.gaussian_filter1d(w,3.5,mode='wrap'); keep=_few(z.copy(),.03); keep[np.arange(0,n,6)]=True; out.append(dict(p=z[keep],n=o[keep],w=np.minimum(w[keep],3.4)))
    return out
def clear(lines,rim):
    """Lines that only repeat the outline go away. The rest stays."""
    if not rim: return lines
    P=np.concatenate([even(np.c_[r['p'],r['n'],r['w']],.5) for r in rim]); out=[]
    for l in lines:
        p=l['p']+.5-.5/R; d=np.hypot(p[:,None,0]-P[None,:,0],p[:,None,1]-P[None,:,1]); j=d.argmin(1); near=d[np.arange(len(p)),j]; g=np.gradient(p,axis=0) if len(p)>2 else np.tile(p[-1]-p[0],(len(p),1)); g/=np.maximum(1e-9,np.hypot(*g.T))[:,None]; along=np.abs((g*P[j,2:4]).sum(1))<.55; gone=(near<np.maximum(P[j,4],l['w'])*.5+1.0)&along&(P[j,4]>.3); gone=I.binary_opening(gone,np.ones(2)) if len(gone)>3 else gone
        if not gone.any(): out.append(l); continue
        for run in np.split(np.arange(len(p)),np.nonzero(np.diff(gone.astype(int)))[0]+1):
            if gone[run[0]]: continue
            run=np.arange(max(0,run[0]-1),min(len(p),run[-1]+2))
            if len(run)>1 and np.hypot(*np.diff(p[run],axis=0).T).sum()>2.0: out.append(dict(l,p=l['p'][run],w=l['w'][run]))
    return out

def trace(path,pal,at=None):
    a=read(path); al,base,k,near,(gloss,c,full)=peel(a); lines,blob,f=strokes(k,al); shine=[]
    for l in strokes(gloss,al,3.2,.5)[0]:
        # A light line takes the colour that the picture has along it.
        q=l['p']-.5; v=np.stack([I.map_coordinates(c[...,i],[q[:,1]+.5-.5/R,q[:,0]+.5-.5/R],order=1) for i in range(3)],1); m=np.median(v,0); u=rgb(lab(m[None])+[[.02,0,0]])[0]; shine.append(dict(p=l['p'],w=np.minimum(l['w'],1.5)*.85,c='#%02x%02x%02x'%tuple(int(round(255*x)) for x in u)))
    who,inside=flats(base,al,near,blob,pal); parts=shapes(who,inside,pal); black=[]
    g=I.gaussian_filter(blob.astype(float),.25*S); black=[few(relax((p+.5)/S,.4,True),.03,True) for p in loops(g,.5) if abs(area(p))>S*S*1.5]
    ys,xs=np.nonzero(al>.5); foot=np.array([(xs.min()+xs.max()+1)/2,ys.max()+1.]) if at is None else np.array(at,float)+6; put=lambda p:np.round((p-foot)*[1,-1],2).ravel().tolist()
    edge=outline(al); rim=rims(edge,full,al); lines=clear(lines,rim); return dict(height=float(ys.max()+1-ys.min()),areas=[dict(c=s['c'],d=[put(p) for p in s['rings']]) for s in parts],black=[put(p) for p in black],shine=[dict(d=put(l['p']+.5-.5/R),w=np.round(l['w'],3).tolist(),c=l['c']) for l in shine],lines=[dict(d=put(l['p']+.5-.5/R),w=np.round(l['w'],3).tolist()) for l in lines],edge=[put(few(p,.03,True)) for p in edge],rim=[dict(d=put(r['p']),n=np.round(r['n']*[1,-1],3).ravel().tolist(),w=np.round(r['w'],3).tolist()) for r in rim]),foot-6
@nb.njit(cache=True,parallel=True)
def _nearest(l,pal):
    """The colour of the small set that is closest to each point."""
    H,W,_=l.shape; who=np.zeros((H,W),np.int32)
    for y in nb.prange(H):
        for x in range(W):
            best=1e9
            for i in range(len(pal)):
                d=(l[y,x,0]-pal[i,0])**2+(l[y,x,1]-pal[i,1])**2+(l[y,x,2]-pal[i,2])**2
                if d<best: best=d; who[y,x]=i
    return who
def crisp(a):
    """The picture four times finer, with every soft border turned into a sharp one at the
    place where it was half one colour and half the other."""
    al=a[...,3]; near=I.distance_transform_edt(al<=.6,return_indices=True)[1]; c=a[...,:3][near[0],near[1]]; c=np.stack([np.clip(fine(c[...,i]),0,1) for i in range(3)],-1); f=fine(al); return calm(c,np.ones(f.shape,bool),2,4),f
def cel(path,pal,at=None):
    """A clean drawing in flat colours: the ink is an area like every other colour, with an exact
    edge. Lines keep the shape that they were drawn with, also where they meet."""
    a=read(path); al=a[...,3]; c,f=crisp(a); inside=f>.5; reach=I.binary_dilation(inside,disc(1.2*S)); who=_nearest(lab(c),pal)
    for step in range(2):
        top=np.zeros(f.shape,np.float32); new=who.copy()
        for i in np.unique(who): g=I.gaussian_filter((who==i).astype(np.float32),.34*S,mode='nearest'); m=g>top; top[m]=g[m]; new[m]=i
        who=new
    # A thin dark line has one colour along its way, the one that most of it has close by.
    light=pal[:,0]/HUE[0]; dark=light[who]<.34; thin=dark&~I.binary_opening(dark,disc(1.7*S)); top=np.zeros(f.shape,np.float32); new=who.copy()
    for i in np.unique(who[thin]): g=I.gaussian_filter(((who==i)&thin).astype(np.float32),3.2*S,mode='nearest'); m=thin&(g>top); top[m]=g[m]; new[m]=i
    who=new
    for step in range(3):
        # Every patch is looked at with what lies around it. A thin seam between two other
        # colours is only the soft border of the picture. A small patch that hardly differs
        # from its surroundings is noise. A thin stroke inside one colour was drawn.
        patch=np.zeros(f.shape,np.int64); own=[-1]; K=len(pal)
        for i in np.unique(who): n,k=I.label(who==i); patch=np.where(n>0,n+len(own)-1,patch); own+=[i]*k
        own=np.array(own); N=len(own); size=np.bincount(patch.ravel(),minlength=N)/S**2; deep=np.zeros(N)
        for i in np.unique(who): m=who==i; np.maximum.at(deep,patch[m],I.distance_transform_edt(m)[m]/S)
        by=np.zeros(N*K)
        for p_,w_,q_,v_ in ((patch[1:],who[1:],patch[:-1],who[:-1]),(patch[:,1:],who[:,1:],patch[:,:-1],who[:,:-1])): m=p_!=q_; by+=np.bincount(p_[m]*K+v_[m],minlength=N*K)+np.bincount(q_[m]*K+w_[m],minlength=N*K)
        by=by.reshape(N,K); by/=np.maximum(by.sum(1,keepdims=True),1); apart=np.sqrt(((pal[np.maximum(own,0)][:,None]-pal[None])**2).sum(2)); differ=(by*apart).sum(1)
        dim=(light[np.maximum(own,0)]<.34)&(by[:,light<.34].sum(1)>.75); bad=(size<np.where(dim,15,1.2+8*np.clip(1-differ/.06,0,1)))|((deep<.44)&(by.max(1)<.8)); bad[0]=False; drop=bad[patch]
        if not drop.any(): break
        near=I.distance_transform_edt(drop,return_indices=True)[1]; who=who[near[0],near[1]]
    parts=[]
    for i in range(len(pal)):
        m,n=I.label((who==i)&reach)
        for j,box in enumerate(I.find_objects(m),1):
            if box is None: continue
            pad=S*2; y0,x0=max(0,box[0].start-pad),max(0,box[1].start-pad); q=(slice(y0,box[0].stop+pad),slice(x0,box[1].stop+pad)); g=m[q]==j; size=g.sum()/S**2; h=I.gaussian_filter(np.pad(g.astype(float),2),.22*S); rings=[relax((p-2+[x0,y0]+.5)/S,.42,True) for p in loops(h,.5) if abs(area(p))>S*S*.8]
            if rings: parts.append(dict(c=i,size=size,rings=[few(p,.02,True) for p in rings]))
    parts.sort(key=lambda s:(light[s['c']]<.27,-s['size'])); ys,xs=np.nonzero(al>.5); foot=np.array([(xs.min()+xs.max()+1)/2,ys.max()+1.]) if at is None else np.array(at,float)+6; put=lambda p:np.round((p-foot)*[1,-1],2).ravel().tolist(); edge=outline(al); ink=np.clip((.30-lab(a[...,:3])[...,0]/HUE[0])/.10,0,1)*al; rim=rims(edge,ink,al)
    return dict(cel=1,height=float(ys.max()+1-ys.min()),areas=[dict(c=s['c'],d=[put(p) for p in s['rings']]) for s in parts],black=[],shine=[],lines=[],edge=[put(few(p,.02,True)) for p in edge],rim=[dict(d=put(r['p']),n=np.round(r['n']*[1,-1],3).ravel().tolist(),w=np.round(r['w'],3).tolist()) for r in rim]),foot-6
def inside(p,ring):
    """Which points lie in a ring."""
    a,b=np.asarray(ring,float),np.roll(np.asarray(ring,float),-1,0); x,y=p[:,0][:,None],p[:,1][:,None]; cross=((a[:,1]>y)!=(b[:,1]>y))&(x<(b[:,0]-a[:,0])*(y-a[:,1])/np.where(b[:,1]==a[:,1],1e-9,b[:,1]-a[:,1])+a[:,0]); return cross.sum(1)%2==1
def touch(d,foot,T,pal=()):
    """Work by hand on a traced drawing, in points of the picture: what to wipe away, areas and
    lines to add, and the face as shapes that can move."""
    put=lambda q:np.round((np.asarray(q,float)-foot)*[1,-1],3).ravel().tolist(); back=lambda q:np.asarray(q,float).reshape(-1,2)*[1,-1]+foot
    for ring in T.get('wipe',[]):
        keep=[]
        for l in d['lines']:
            p=back(l['d']); w=np.asarray(l['w']); m=inside(p,ring)
            if not m.any(): keep.append(l); continue
            # A line that only passes through loses the part inside.
            for run in np.split(np.arange(len(p)),np.nonzero(np.diff(m.astype(int)))[0]+1):
                if not m[run[0]] and len(run)>2 and np.hypot(*np.diff(p[run],axis=0).T).sum()>2.2: keep.append(dict(d=put(p[run]),w=w[run].tolist()))
        d['lines']=keep; d['black']=[b for b in d['black'] if inside(back(b),ring).mean()<.5]
    def own(c):
        if not len(pal): return c
        q=lab(np.array([[int(c[i:i+2],16)/255 for i in (1,3,5)]]))[0]; r=np.sqrt(((pal-q)**2).sum(1)); return '#%02x%02x%02x'%tuple(int(round(255*v)) for v in rgb(pal[r.argmin()][None])[0]) if r.min()<.03 else c
    for r in d['rim']: r['w']=[max(v,T.get('rim',0)) for v in r['w']]
    d['fixes']=[dict(l=[dict(d=put(l['d']),w=l['w']) for l in q]) if c=='BREAK' else dict(c=own(c),d=put(q)) for c,q in T.get('areas',[])]; d['shine']=[l for l in d['shine'] if not any(inside(back(l['d']),r).any() for r in T.get('wipe',[]))]
    for l in T.get('lines',[]): d['lines'].append(dict(d=put(l['d']),w=l['w'],**({'c':l['c']} if 'c' in l else {})))
    if T.get('mirror'):
        # Seen from behind, left and right change places.
        turn=lambda q:[round(-v,3) if i%2==0 else v for i,v in enumerate(q)]; d.pop('face',None)
        for l in d['lines']+d['shine']+d['rim']+[f for f in d['fixes'] if 'd' in f]+[l for f in d['fixes'] for l in f.get('l',[])]: l['d']=turn(l['d'])
        for r in d['rim']: r['n']=turn(r['n'])
        for a_ in d['areas']: a_['d']=[turn(q) for q in a_['d']]
        d['edge']=[turn(q) for q in d['edge']]; d['black']=[turn(q) for q in d['black']]
    if 'face' in T:
        F=T['face']; flat=lambda q:put(q); g={k:v for k,v in F.items() if k=='colours'}
        g['eyes']=[dict(top=flat(e['top']),low=flat(e['low']),lid=flat(e['lid']),iris=[round(e['iris'][0]-foot[0],3),round(foot[1]-e['iris'][1],3),*e['iris'][2:]],shine=[[round(h[0]-foot[0],3),round(foot[1]-h[1],3),*h[2:]] for h in e.get('shine',[])],flicks=[flat(f) for f in e.get('flicks',[])],**({'fold':dict(d=flat(e['fold']['d']),w=e['fold']['w'])} if 'fold' in e else {})) for e in F.get('eyes',[])]
        g['brows']=[dict(b,d=flat(b['d'])) for b in F.get('brows',[])]; g['cheeks']=[[round(c[0]-foot[0],3),round(foot[1]-c[1],3),*c[2:]] for c in F.get('cheeks',[])]
        for k in ('nose','mouth'):
            if k in F: g[k]=dict(F[k],d=flat(F[k]['d']))
        d['face']=g
    return d
def check(path,d,file,out=None):
    """Paints the copy at the size of the original and measures how far they are apart."""
    import subprocess,tempfile
    a=read(path); al=a[...,3]; foot=np.array(load(file)['drawings'][d]['at'])+6; tmp=tempfile.mkdtemp(); js=os.path.join(os.path.dirname(__file__),'..','film','tools','drawn.js'); png=os.path.join(tmp,'a.png')
    subprocess.run(['node',js,file,'--drawing',d,'--out',png,'--sheet','%d,%d'%(a.shape[1],a.shape[0]),'--feet','%.4f,%.4f'%tuple(foot),'--scale','1'],check=True,stdout=subprocess.DEVNULL); b=np.asarray(Image.open(png)).astype(float)/255; on=lambda q:q[...,:3]*q[...,3:]+.72*(1-q[...,3:]); e=np.abs(on(a)-on(b)).mean(-1); body=al>.5; os.remove(png); os.rmdir(tmp)
    edge=np.abs(a[...,3]-b[...,3]); rim=(I.gaussian_gradient_magnitude(al,1)>.05); ya,yb=luma(on(a)),luma(on(b)); return dict(colour=float(e[body].mean()*255),line=float(np.corrcoef(peel(a)[2][body],peel(b)[2][body])[0,1]),edge=float(edge.sum()/max(1,rim.sum()/3.2)),ink=float((ya-yb)[body].mean()*255))
@nb.njit(cache=True,parallel=True)
def _alike(big,small,w):
    """How well a small picture fits at every place of a big one (1 = the same)."""
    H,W=big.shape; h,v=small.shape; out=np.full((H-h+1,W-v+1),-1.); n=w.sum(); ms=(small*w).sum()/n; vs=((small-ms)**2*w).sum()
    for y in nb.prange(H-h+1):
        for x in range(W-v+1):
            m=0.
            for j in range(h):
                for i in range(v): m+=big[y+j,x+i]*w[j,i]
            m/=n; a=b=0.
            for j in range(h):
                for i in range(v): d=big[y+j,x+i]-m; a+=d*(small[j,i]-ms)*w[j,i]; b+=d*d*w[j,i]
            if b>1e-9: out[y,x]=a/math.sqrt(b*vs)
    return out
def grey(path): a=np.asarray(Image.open(path).convert('RGBA')).astype(float)/255; return luma(a[...,:3])*a[...,3]+.72*(1-a[...,3])
def heads(hand,folder):
    """The heads that were finished by hand, one for each side: picture, place and what was done."""
    out=[]
    for k,T in hand.items():
        if 'face' not in T or k not in folder: continue
        F=T['face']; p=np.array([q for e in F['eyes'] for q in e['top']+e['lid']]+[q for b in F.get('brows',[]) for q in b['d']]+F['mouth']['d']); x0,y0=np.floor(p.min(0)-5).astype(int); x1,y1=np.ceil(p.max(0)+5).astype(int); out.append(dict(name=k,T=T,g=grey(folder[k]),box=(x0,y0,x1,y1)))
    return out
def find(path,H,least=.80):
    """Finds a finished head in another drawing of the same figure, also when it nods a little."""
    g=np.pad(grey(path),24,mode='edge'); best=None; high=int(len(g)*.62)
    for h in H:
        x0,y0,x1,y1=h['box']; c=np.array([(x0+x1)/2,(y0+y1)/2])
        for turn in (0,-4,4,-8,8,-13,13):
            # The head turned around the middle of its face.
            a=math.radians(turn); hh,ww=y1-y0,x1-x0; Y,X=np.mgrid[0:hh,0:ww]; u,v=X+.5+x0-c[0],Y+.5+y0-c[1]; sx,sy=c[0]+math.cos(a)*u+math.sin(a)*v,c[1]-math.sin(a)*u+math.cos(a)*v; t=I.map_coordinates(h['g'],[sy-.5,sx-.5],order=1,mode='nearest'); w=np.exp(-((u/ww*2)**4+(v/hh*2)**4)*.7)
            if t.shape[0]>=high or t.shape[1]>=g.shape[1]: continue
            m=_alike(g[:high],t,w); y,x=np.unravel_index(m.argmax(),m.shape); s=m[y,x]
            if best is None or s>best[0]+(.01 if turn else 0):
                fx=fy=0.
                if 0<x<m.shape[1]-1 and 0<y<m.shape[0]-1: f=lambda l,o,r:.5*(l-r)/min(-1e-9,l-2*o+r)*-1*-1; fx=.5*(m[y,x-1]-m[y,x+1])/(m[y,x-1]-2*s+m[y,x+1]-1e-12); fy=.5*(m[y-1,x]-m[y+1,x])/(m[y-1,x]-2*s+m[y+1,x]-1e-12)
                best=(s,h,turn,c,np.array([x+fx+ww/2-24,y+fy+hh/2-24]))
            if turn==0 and s>.97: break
    return best if best and best[0]>=least else None
def carried(hit):
    """What was done by hand on a head, moved to the place where the same head was found."""
    s,h,turn,c,to=hit; a=math.radians(turn); C,S_=math.cos(a),math.sin(a); T=h['T']; x0,y0,x1,y1=h['box']; go=lambda q:[[to[0]+C*(x-c[0])-S_*(y-c[1]),to[1]+S_*(x-c[0])+C*(y-c[1])] for x,y in q]; near=lambda q:all(x0-9<x<x1+9 and y0-9<y<y1+5 for x,y in q)
    F=T['face']; g=dict(F); one=lambda p:go([p[:2]])[0]+list(p[2:4])+[(p[4] if len(p)>4 else 0)-turn]
    g['eyes']=[dict(e,top=go(e['top']),low=go(e['low']),lid=go(e['lid']),iris=one(e['iris']),shine=[one(q) for q in e.get('shine',[])],flicks=[go(q) for q in e.get('flicks',[])],**({'fold':dict(e['fold'],d=go(e['fold']['d']))} if 'fold' in e else {})) for e in F['eyes']]; g['brows']=[dict(b,d=go(b['d'])) for b in F.get('brows',[])]; g['cheeks']=[go([q[:2]])[0]+list(q[2:]) for q in F.get('cheeks',[])]
    for k in ('nose','mouth'):
        if k in F: g[k]=dict(F[k],d=go(F[k]['d']))
    return dict(wipe=[go(q) for q in T.get('wipe',[]) if near(q)],areas=[[c_,go(q)] for c_,q in T.get('areas',[]) if c_!='BREAK' and near(q)],lines=[dict(l,d=go(l['d'])) for l in T.get('lines',[]) if near(l['d'])],face=g,rim=T.get('rim',0))
def steps(paths):
    """How far the figure is carried from one drawing to the next, by the foot that stays on the
    ground. Without this a walking figure slides."""
    A=[np.asarray(Image.open(p).convert('RGBA')).astype(float)[...,3]/255 for p in paths]; out=[]
    low=[np.nonzero(a.max(1)>.5)[0].max() for a in A]
    for i in range(len(A)):
        a,b=A[i],A[(i+1)%len(A)]; p=a[low[i]-2:low[i]+1].mean(0); q=b[low[(i+1)%len(A)]-2:low[(i+1)%len(A)]+1].mean(0); best=(-1,0)
        for d in range(-24,25): r=np.roll(p,d); best=max(best,((r*q).sum()/math.sqrt((r*r).sum()*(q*q).sum()+1e-9)-abs(d)*.002,d))
        out.append(best[1])
    return out

def named(clips,drawings,names):
    """Gives movements and drawings the names that films use."""
    swap={}
    for old,new in names.items():
        if old in clips: swap.update({k:new+k[len(old):].replace('-','_') for k in clips[old]['drawings']}); clips[new]=clips.pop(old)
    swap.update({k:v for k,v in names.items() if k in drawings}); go=lambda k:swap.get(k,k)
    for c in clips.values(): c['drawings']=[go(k) for k in c['drawings']]
    for d in drawings.values():
        if 'side' in d: d['side']=go(d['side'])
    return clips,{go(k):d for k,d in drawings.items()}
def mask(ring,shape,fine_=6):
    from PIL import ImageDraw
    m=Image.new('L',(shape[1]*fine_,shape[0]*fine_),0); ImageDraw.Draw(m).polygon([(x*fine_,y*fine_) for x,y in ring],fill=255); return np.asarray(m.resize((shape[1],shape[0]),Image.BOX)).astype(float)/255
def cut(path,rig):
    """Cuts a drawing into parts that move on their own. What another part hides is filled in."""
    a=np.asarray(Image.open(path).convert('RGBA')).astype(float)/255; H,W=a.shape[:2]; out={}; front=np.zeros((H,W)); hexa=lambda c:np.array([int(c[i:i+2],16)/255 for i in (1,3,5)])
    from PIL import ImageDraw
    for name in reversed(rig['order']):
        p=rig['parts'][name]
        if 'like' in p: continue
        m=np.zeros((H,W))
        for ring in p['mask']: m=np.maximum(m,mask(ring,(H,W)))
        c=np.zeros((H,W,3)); al=np.zeros((H,W)); lay=lambda col,k:(c*(1-k[...,None])+col*k[...,None])
        for col,ring in p.get('under',[]): k=mask(ring,(H,W)); c=np.where(al[...,None]>0,lay(hexa(col),k),hexa(col)); al=np.maximum(al,k)
        k=m*a[...,3]*(1-front); c=np.where((al>0)[...,None],lay(a[...,:3],k),a[...,:3]); al=np.maximum(al*(1-k)+k,0); 
        for col,ring in p.get('over',[]): k=mask(ring,(H,W)); c=lay(hexa(col),k); al=np.maximum(al,k)
        for line,w in p.get('ink',[]):
            k=Image.new('L',(W*6,H*6),0); d=ImageDraw.Draw(k); q=[(x*6,y*6) for x,y in line]; d.line(q,fill=255,width=int(w*6),joint='curve'); [d.ellipse((x-w*3,y-w*3,x+w*3,y+w*3),fill=255) for x,y in q]; k=np.asarray(k.resize((W,H),Image.BOX)).astype(float)/255*(al if p.get('ink_inside',True) else 1); c=lay(hexa('#150a0d'),k)
        out[name]=np.dstack([c,al]); front=np.maximum(front,m)
    for name,p in rig['parts'].items():
        if 'like' not in p: continue
        # The far limb is the near one, moved and in shadow. Each colour goes to its own darker one.
        q=out[p['like']]; dx,dy=p.get('shift',(0,0)); q=np.stack([I.shift(q[...,k],(dy,dx),order=1,mode='nearest' if k<3 else 'constant') for k in range(4)],-1); c,l=q[...,:3],lab(q[...,:3]); A=np.array([hexa(u) for u,_ in p['shade']]); B_=np.array([hexa(v) for _,v in p['shade']]); w=1/(((l[...,None,:]-lab(A))**2).sum(-1)+1e-4)**2; w/=w.sum(-1,keepdims=True); gain=((lin(B_)+.002)/(lin(A)+.002)); out[name]=np.dstack([srgb(np.clip(lin(c)*(w@gain),0,1)),q[...,3]])
    return {n:out[n] for n in rig['order']}
CEL=False
def _kind(flat):
    global CEL; CEL=flat
def _one(job):
    p,pal,at,name,T,heads_=job; way=cel if CEL else trace
    if T and T.get('erase'):
        # Smears of the original go away before anything is traced.
        p=np.array(p if isinstance(p,np.ndarray) else np.asarray(Image.open(p).convert('RGBA')).astype(float)/255)
        for q in T['erase']: p[...,3]*=1-mask(q,p.shape[:2])
    d,foot=way(p,pal,at); d['at']=[round(float(v),3) for v in foot]; found=''
    if T is None and heads_:
        hit=find(p,heads_)
        if hit: T=carried(hit); found='%s %.2f'%(hit[1]['name'],hit[0]); d['side']=hit[1]['name']
    return name,(touch(d,foot,T,pal) if T else d),found
def load(path): b=open(path,'rb').read(); return json.loads(gzip.decompress(b) if b[:2]==b'\x1f\x8b' else b)
def main(a):
    opt=lambda k,d=None:(a[a.index(k)+1] if k in a else d); n=int(opt('--colours','40')); files=[]; i=0
    while i<len(a):
        if a[i] in('--check','--flat'): i+=1
        elif a[i].startswith('--'): i+=2
        else: files.append(a[i]); i+=1
    out=files.pop(); stem=lambda p:os.path.splitext(os.path.basename(p))[0]; files=sorted([q for p in files for q in ([os.path.join(p,f) for f in os.listdir(p) if f.lower().endswith(('.png','.webp'))] if os.path.isdir(p) else [p])],key=lambda p:[int(t) if t.isdigit() else t for t in re.split(r'(\d+)',stem(p))]); folder={stem(p):p for p in files}
    from concurrent.futures import ProcessPoolExecutor as Pool
    flat='--flat' in a; hand=json.load(open(opt('--touch'),encoding='utf8')) if opt('--touch') else {}; rng=np.random.default_rng(1); pick=[]
    old=load(opt('--into')) if opt('--into') else None
    def sample(q,n):
        # The colours of a clean drawing are read where they are calm, its ink as well.
        c,f=crisp(read(q)); v=lab(c); calm_=(I.maximum_filter(v[...,0],5)-I.minimum_filter(v[...,0],5)<.012)&(f>.9); v=v[calm_]; pick.append(v[rng.permutation(len(v))[:n]])
    for p in [] if old else files[::max(1,len(files)//16)]+[folder[k] for k in hand if k in folder]:
        if flat: sample(p,9000); continue
        al,base,k,*_=peel(read(p)); v=lab(base[(al>.97)&(k<.2)]); pick.append(v[rng.permutation(len(v))[:4000]])
    for rig in hand.get('rigs',{}).values():
        if rig['of'] in folder and not old:
            for q in cut(folder[rig['of']],rig).values(): al,base,k,*_=peel(read(q)); v=lab(base[(al>.97)&(k<.2)]); pick.append(v[rng.permutation(len(v))[:1500]])
    pal=lab(np.array([[int(c[i:i+2],16)/255 for i in (1,3,5)] for c in old['colours']])) if old else colours(np.concatenate(pick),n,plain=.1 if flat else 0.)
    # Drawings with a number behind the same name are one movement. They share one place to stand.
    clips={}
    for k in folder:
        m=re.match(r'(.+?)[_-]?(\d+)$',k); clips.setdefault(m.group(1) if m else k,[]).append(k)
    at={}; walk={}
    for c,ks in clips.items():
        box=[]
        for k in ks: q=np.asarray(Image.open(folder[k]).convert('RGBA'))[...,3]>127; y,x=np.nonzero(q); box.append((x.min(),x.max()+1,y.max()+1))
        box=np.array(box); level=np.ptp(box[:,2])<=8
        if old and len(ks)==1:
            # A single drawing out of a movement keeps the place that the movement gave it.
            was=old['drawings'].get(named({c:dict(drawings=[ks[0]])} if re.match(r'.+?[_-]?\d+$',ks[0]) else {},{ks[0]:{}},hand.get('names',{}))[1] and next(iter(named({c:dict(drawings=[ks[0]])},{ks[0]:{}},hand.get('names',{}))[1])))
            if was: at[ks[0]]=tuple(was['at']); continue
        for k,b in zip(ks,box): at[k]=((box[:,0]+box[:,1]).mean()/2 if len(ks)>1 else (b[0]+b[1])/2,b[2] if level else box[:,2].max())
        if len(ks)>2 and level: walk[c]=steps([folder[k] for k in ks])
    H=heads(hand,folder); jobs=[(p,pal,at[k],k,hand.get(k),H) for k,p in folder.items()]+[(folder[T['of']],pal,None,k,T,None) for k,T in hand.items() if T.get('of') in folder]; drawings={}; figures={}
    # A figure with bones: the parts of one drawing, each traced by itself, all with the same place to stand.
    for name,rig in hand.get('rigs',{}).items():
        if rig['of'] not in folder: continue
        foot=at[rig['of']]; go=lambda q:[round(float(q[0]-foot[0]),2),round(float(foot[1]-q[1]),2)]; figures[name]=dict(parts=[dict(name=k,drawing=name+'.'+k,bones=rig['parts'][k]['bones'],soft=rig['parts'][k].get('soft',[])) for k in rig['order']],bones={b:dict(parent=v.get('parent'),at=go(v['at']),to=go(v['to']),**({'sole':[go(q) for q in v['sole']]} if 'sole' in v else {})) for b,v in rig['bones'].items()},faces=rig.get('faces',1))
        for k,pic in cut(folder[rig['of']],rig).items():
            T=dict(hand.get(rig['of'],{})) if rig['parts'][k].get('head') else {}; T.update(rig['parts'][k].get('hand',{})); T['rim']=max(T.get('rim',0),0); jobs.append((pic,pal,foot,name+'.'+k,T or None,None))
    with Pool(min(len(jobs),max(1,(os.cpu_count() or 2)-2)),initializer=_kind,initargs=(flat,)) as pool:
        for k,d,found in pool.map(_one,jobs): drawings[k]=d; print(k,len(d['areas']),'areas',len(d['lines']),'lines',('head like '+found) if found else '',flush=True)
    moves={c:dict(drawings=ks,**({'steps':walk[c]} if c in walk else {})) for c,ks in clips.items() if len(ks)>1}; moves,drawings=named(moves,drawings,hand.get('names',{}))
    if old:
        # Only these drawings are new. Everything else stays as it was.
        old['drawings'].update(drawings); old['clips'].update(moves); old.setdefault('figures',{}).update(figures); moves,figures,drawings=old['clips'],old['figures'],old['drawings']
    data=json.dumps(dict(eidolon='drawing',version=1,ink='#150a0d',colours=['#%02x%02x%02x'%tuple(int(round(255*v)) for v in c) for c in rgb(pal)],clips=moves,**({'figures':figures} if figures else {}),drawings=drawings),separators=(',',':')).encode(); open(out,'wb').write(gzip.compress(data,6) if len(data)>1<<20 else data); print(out,len(pal),'colours',os.path.getsize(out)//1024,'KB')
    if '--check' in a:
        for k,p in folder.items(): r=check(p,k,out); print(k,'colour off by %.1f of 255, lines alike %.3f, outline off by %.2f points, lighter by %.1f'%(r['colour'],r['line'],r['edge'],-r['ink']))
if __name__=='__main__': main(sys.argv[1:])

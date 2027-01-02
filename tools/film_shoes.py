"""Shoes for film people, built around the foot that wears them.

A plain leather sneaker: a rubber cup sole, an upper that closes over the toes and
opens at the ankle, facings with laces, a padded tongue. All of it is drawn here
from a few measures, in centimetres: u to the outer side, v forward from the back
of the heel, y up from the ground that the bare foot stands on.
"""
import math
import numpy as np
from scipy.interpolate import CubicSpline, PchipInterpolator
from film_body import unit, corners, FOOT, SHIN
from film_fittings import lids

SOLE=.022  # the thickness under the heel, in metres
JOIN=.122  # how high above the ground the shape of the shoe goes over into the leg
def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def grid(p,wrap=False):
    """Triangles of a net of rows and columns."""
    r,c=p.shape[:2]; i=np.arange(r-1)[:,None]*c; j=np.arange(c if wrap else c-1); k=(j+1)%c
    q=np.stack([i+j,i+k,i+c+k,i+c+j],-1).reshape(-1,4); return np.concatenate([q[:,[0,1,2]],q[:,[0,2,3]]])
def ways(p,t):
    n=np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]]); v=np.stack([sum(np.bincount(t[:,k],n[:,c],len(p)) for k in range(3)) for c in range(3)],1); return unit(v)
def facing(p,t,centre):
    """Turns a net so that it looks away from a place."""
    n=np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]]); return t if ((p[t].mean(1)-centre)*n).sum()>0 else t[:,[0,2,1]]
def sweep(path,up,wide,thick,round_=12,ends=True):
    """A flat ribbon along a line. up: which way its flat side looks."""
    way=unit(np.gradient(path,axis=0)); up=np.broadcast_to(up,path.shape); side=unit(np.cross(way,up)); up=np.cross(side,way); a=np.linspace(0,2*math.pi,round_,endpoint=False)
    c,s=np.cos(a),np.sin(a); e=.45; x=np.sign(c)*np.abs(c)**e; y=np.sign(s)*np.abs(s)**.8; w=np.ones(len(path))
    if ends: w=np.minimum(1,np.sqrt(np.clip(np.minimum(np.arange(len(path)),np.arange(len(path))[::-1])/2.5+.06,0,1)))
    p=path[:,None]+side[:,None]*(x*wide/2)[None,:,None]*w[:,None,None]+up[:,None]*(y*thick/2)[None,:,None]*w[:,None,None]
    t=grid(p,True); q=p.reshape(-1,3); return lids(q,facing_ring(q,t,path,round_),round_)
def facing_ring(q,t,path,round_):
    c=np.repeat(path,round_,0); n=np.cross(q[t[:,1]]-q[t[:,0]],q[t[:,2]]-q[t[:,0]]); return t if ((q[t].mean(1)-c[t].mean(1))*n).sum()>0 else t[:,[0,2,1]]

def sneaker(length,ball,rise,ankle=(-3.4,2.9),leg=None,around=340,boot=False):
    """length of the foot, width over the ball, how high the instep is beside the
    pattern foot's. Gives drawn pieces and a coarse shell for the trousers to lie on."""
    kv=(length+1.6)/26; ku=(ball+.8)/10.4; ky=rise; N=around//2*2; pieces=[]
    def piece(kind,p,t,seam=None):
        pieces.append((kind,p,t,np.full(len(p),9.) if seam is None else seam))
    O=np.array([(.1,0),(2.3,.75),(3.45,3.3),(3.75,7),(4.55,11),(5.95,15),(6.6,18),(6.25,21.2),(4.6,24.2),(2.4,25.7),(.4,26),(-1.7,25.4),(-3.3,23),(-3.95,19),(-3.55,14.6),(-3.05,10.5),(-3.3,6.2),(-3.1,2.9),(-1.95,.6)])*[ku,kv]
    k=np.r_[O,O[:1]]; s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(k,axis=0),axis=1))]; f=CubicSpline(s,k,bc_type='periodic'); fine=f(np.linspace(0,s[-1],4001)); a=np.r_[0,np.cumsum(np.linalg.norm(np.diff(fine,axis=0),axis=1))]
    tip=a[np.argmax(fine[:,1])]; u=np.r_[np.linspace(0,tip,N//2+1),np.linspace(tip,a[-1],N//2+1)[1:-1]]; rim=np.stack([np.interp(u,a,fine[:,c]) for c in (0,1)],1)
    way=np.roll(rim,-1,0)-np.roll(rim,1,0); out=unit(np.stack([way[:,1],-way[:,0]],1)); out*=np.sign(((rim-rim.mean(0))*out).sum())
    v=rim[:,1]/kv; low=-SOLE*100+1.05*np.clip((v-18.5)/7.5,0,1)**2+.3*np.clip((1.8-v)/1.8,0,1)**2; top=np.interp(v,[0,4,11,19,26],[.62,.5,.28,.34,.95])
    # A boot stands on a heel. Before it the sole rises over the arch and comes down again under the ball.
    if boot: low=low+1.35*smooth(7.0,7.35,v)*(1-smooth(11.,16.5,v))
    at=lambda off,y,up=None:np.stack([rim[:,0]+out[:,0]*off,rim[:,1]+out[:,1]*off,y],1)
    # The sole, from below to where it grips the leather.
    mid=np.stack([0*v,rim[:,1].clip(4*kv,21*kv),low],1); rows=[mid*.999+.001*at(0,low)]
    for m in (.55,.88): rows.append(mid*(1-m)+at(0,low)*m)
    h=top-low
    # A cup of rubber, or a boot's sole of leather with a welt that stands out and carries the seam.
    side_=[(-.16,0),(-.02,.03),(.10,.07),(.15,.24),(.16,.50),(.15,.60),(.20,.62),(.33,.645),(.35,.70),(.34,.79),(.27,.83),(.04,.845),(-.10,.90),(-.34,1.0)] if boot else [(-.16,0),(-.05,.03),(.0,.09),(.045,.3),(.05,.55),(.03,.74),(.02,.805),(-.055,.825),(-.055,.85),(.015,.87),(.0,.93),(-.05,.975),(-.13,1.0),(-.34,1.0)]
    for off,part in side_: rows.append(at(off,low+h*part))
    sole=np.stack(rows); p=sole.reshape(-1,3); piece('Sole',p,facing(p,grid(sole,True),[.5,11,-.6]),np.repeat(np.abs(np.r_[[0]*3,[part for _,part in side_]]-(.81 if boot else .84))*3,N)/100)
    # Where the leather ends: around the ankle, down the facings, and closed over the toes.
    def edge(sign):
        k=1 if sign>0 else .95; lean=(ankle[1]+.45 if sign>0 else -ankle[0]+.45)/(3.55*k*ku)
        q=np.array([(0,.3,7.5),(1.8,1.15,7.2),(3.1,3.5,6.2),(3.55,6.2,5.8 if sign>0 else 6.3),(3.5,8.6,6.7),(3.05,10.2,7.9),(2.3,11.3,8.1),(2.0,13,7.45),(1.75,15,6.55),(1.5,17,5.7),(1.0,18.4,5.2),(0,19.0,5.0),(0,20.2,4.62),(0,21.4,4.2)]); q[:,0]*=sign*k*(1+(lean-1)*(1-smooth(8.5,12.5,q[:,1]))); q[:,0]+=.25*smooth(12,21,q[:,1]); return q*[ku,kv,ky]
    match=np.array([0,1.0,3.4,6.2,8.6,10.2,11.5,13.2,15.2,17.2,19.0,20.3,22.4,24.3])*kv
    T=np.zeros((N,3)); soft=np.zeros(N); gap=np.zeros(N)
    for sign,ids in ((1,np.arange(0,N//2+1)),(-1,np.r_[np.arange(N//2,N),0])):
        q=edge(sign); w=np.interp(np.minimum(rim[ids,1],match[-1]),match,np.arange(len(match)))
        if sign<0: w[-1]=0
        w[(rim[ids,1]>=match[-1])]=len(match)-1; i=np.arange(len(match)); T[ids]=np.stack([PchipInterpolator(i,q[:,c])(w) for c in range(3)],1)
        soft[ids]=1-smooth(4.6,6.6,w); gap[ids]=smooth(5.2,5.8,w)*(1-smooth(11,11.6,w))
    P=at(-.27,top-.06); d=T-P; flat=d*[1,1,0]; far=np.linalg.norm(flat,axis=1,keepdims=True); h_=flat/np.maximum(1e-6,far); up=np.array([0,0,1.])
    slope=np.where(soft>0,.5,0)+.42*gap+.08; t0=unit(up+np.c_[out,0*v]*.20); t1=unit(h_*(1-soft)[:,None]*1.0+up*(soft*1.1+slope*(1-soft))[:,None]-np.c_[out,0*v]*(.10*soft)[:,None])
    A=P+t0*(.48*d[:,2:]); B=T-t1*(.52*far[:,0]*(1-soft)+.42*d[:,2]*soft)[:,None]
    # No creases in the leather: what shapes it changes slowly around the foot.
    ring_=np.exp(-.5*(np.minimum(np.arange(N),N-np.arange(N))/(N*.022))**2); ring_=np.fft.rfft(ring_/ring_.sum())
    even=lambda a:np.fft.irfft(np.fft.rfft(a,axis=0)*ring_[:,None],N,axis=0); A=P+even(A-P); B=T+even(B-T)
    def upper(r,i=slice(None)):
        """r: one column of shares for each place around, 0 at the sole."""
        r=np.asarray(r)[...,None]; return (1-r)**3*P[i]+3*(1-r)**2*r*A[i]+3*(1-r)*r*r*B[i]+r**3*T[i]
    R=np.linspace(0,1,241); S=np.stack([upper(np.full(N,r)) for r in R]); arc=np.r_[np.zeros((1,N)),np.cumsum(np.linalg.norm(np.diff(S,axis=0),axis=2),0)]; whole=arc[-1]
    def down(dist,i):
        """The place on the leather this far below its edge, and the way out of it there."""
        r=np.array([np.interp(max(0.,whole[j]-e),arc[:,j],R) for j,e in zip(i,np.broadcast_to(dist,len(i)))]); q=upper(r,i); e=1e-3
        du=upper(np.clip(r+e,0,1),i)-upper(np.clip(r-e,0,1),i); ia=(i+1)%N; ib=(i-1)%N; rs=r; dv=upper(rs,ia)-upper(rs,ib); n=unit(np.cross(du,dv)); n*=np.sign((n*(q-[.3*ku,11*kv,1.5])).sum(1,keepdims=True)); return q,n
    rows=np.stack([np.array([upper(np.array([np.interp(x*whole[j],arc[:,j],R)]),np.array([j]))[0] for j in range(N)]) for x in np.linspace(0,1,54)]); p=rows.reshape(-1,3); t=facing(p,grid(rows,True),[.3*ku,11*kv,1.5])
    ahead=rows[...,1]/kv; seam=np.clip(ahead-(17.6+.10*(rows[...,2]-3)**2),-9,9).reshape(-1); piece('Shoe',p,t,seam/100)
    # Overlays have their own edge, so that it stays crisp.
    def over(i,deep,thick,name='Shoe',sides=True):
        rows=[]; n_=len(i); roll=np.minimum(1,np.minimum(np.arange(n_),np.arange(n_)[::-1])/1.6) if sides else np.ones(n_)
        for e,o in [(deep,-.02),(deep-.015,thick*.7),(deep-.06,thick)]+[(deep-x,thick) for x in np.linspace(.18,deep,12)[:-1]]+[(0,thick),(-.0,-.06)]:
            q,n=down(max(0,e),i); rows.append(q+n*(o*np.where(roll<1,roll**.5,1)-.02*(roll<.1))[:,None])
        g=np.stack(rows); p=g.reshape(-1,3); d_=np.array([deep,deep,deep-.06]+list(deep-np.linspace(.18,deep,12)[:-1])+[0,0]); lineup=np.repeat(np.minimum(deep-d_,d_)[:,None],n_,1)-.28; piece(name,p,facing(p,grid(g),[.3*ku,11*kv,1.5]),lineup.reshape(-1)/100)
    w_=lambda a,b,s:[i for i in (range(0,N//2+1) if s>0 else range(N//2,N)) if a*kv<=rim[i,1]<=b*kv]
    for s_ in (1,-1): over(np.array(w_(9.9,20.4,s_)),1.75,.10)
    back=np.array([i%N for i in range(-round(N*.052),round(N*.052)+1)]); over(back,3.1,.09,'Tab')
    # The collar: padded, rolled inward, with its lining.
    ring=np.array(w_(-1,11.2,-1)+w_(-1,11.2,1)); g=[]
    c=T[ring]; inn=-unit(np.c_[out[ring],0*ring]); th=.42*(1-smooth(9.5,11.2,rim[ring,1]/kv))+.10
    for a_ in np.linspace(-.45,math.pi,9): g.append(c+inn*(th*(1-np.cos(a_))/1)[:,None]+up*(th*1.0*np.sin(a_))[:,None]-up*.06)
    for dn in (.8,1.8,3.2): g.append(c+inn*(2*th+.05*dn)[:,None]-up*dn)
    g=np.stack(g); p=g.reshape(-1,3); t=grid(g); n=ways(p,t); t=t if n[4*len(ring):5*len(ring),2].mean()>0 else t[:,[0,2,1]]; piece('Lining',p,t)
    # Inner side of the facings.
    for s_ in (1,-1):
        i=np.array(w_(10.8,20.4,s_)); q,n=down(0,i); q2,n2=down(.5,i); g=np.stack([q+n*.10,q-n*.02,q-n*.12,q2-n2*.14]); p=g.reshape(-1,3); t=grid(g); m=ways(p,t); inward=unit(-h_[i]); t=t if (m[:len(i)]*(unit(T[i]*[1,0,0]-[.25*ku,0,0])*-1)).sum()>0 else t[:,[0,2,1]]; piece('Shoe',p,t)
    # The tongue, under the facings and up in front of the shin.
    line=np.array([(18.9,4.35),(17,4.85),(15,5.6),(13,6.4),(11.9,7.05),(11.1,8.0),(10.6,9.0),(10.25,9.75)])*[kv,ky]; s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(line,axis=0),axis=1))]; b=np.linspace(0,s[-1],60); c2=np.stack([PchipInterpolator(s,line[:,c])(b) for c in (0,1)],1)
    al=unit(np.gradient(c2,axis=0)); nn=np.stack([-al[:,1],al[:,0]],1); nn*=np.sign(nn[:,1:]+1e-9); wide=np.interp(b/s[-1],[0,.5,.85,1],[1.7,2.55,2.9,2.5])*ku; fat=.16+.20*smooth(.35,.75,b/s[-1]); close=np.sqrt(np.clip((s[-1]-b)/.45+.02,0,1)); aa=np.linspace(0,2*math.pi,40,endpoint=False)
    ca,sa=np.cos(aa),np.sin(aa); X=np.sign(ca)*np.abs(ca)**.7; Y=np.sign(sa)*np.abs(sa)**.9; g=[]
    for m in range(60):
        uu=X*wide[m]*(.9+.1*close[m]); drop=-.07*uu**2/ku; o=(Y*fat[m]*close[m]+drop); g.append(np.stack([uu+.2*ku*(1-b[m]/s[-1]),c2[m,0]+nn[m,0]*o,c2[m,1]+nn[m,1]*o],1))
    g=np.stack(g); p=g.reshape(-1,3); t=facing_ring(p,grid(g,True),g.mean(1),40); piece('Tongue',p,t)
    # Laces through six pairs of holes, then a bow.
    hole={}
    for s_ in (1,-1):
        i=np.array(w_(11.2,18.3,s_)); i=i if s_>0 else i[::-1]; run=np.r_[0,np.cumsum(np.linalg.norm(np.diff(T[i],axis=0),axis=1))]; pick=i[[np.argmin(np.abs(run-x)) for x in np.linspace(run[-1]-.5,.55,6)]]; q,n=down(.82,pick); hole[s_]=(q+n*.10,n)
    def lace(points,up_,wide=.62,thick=.13,n=26):
        q=np.array(points,float); s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(q,axis=0),axis=1))]; x=np.linspace(0,s[-1],n); w=np.stack([PchipInterpolator(s,q[:,c])(x) for c in range(3)],1); up_=np.array(up_,float)
        if up_.ndim>1: up_=unit(np.stack([np.interp(x/s[-1],np.linspace(0,1,len(up_)),up_[:,c]) for c in range(3)],1))
        p,t=sweep(w,up_,wide,thick); piece('Lace',p,t)
    for k in range(6):
        for s_ in (1,-1):
            a_,na=hole[s_][0][k],hole[s_][1][k]; z_,nz=hole[-s_][0][min(5,k+1)],hole[-s_][1][min(5,k+1)]
            if k==0 and s_<0: continue
            if k==0: lace([a_-na*.18,a_+na*.07,(a_+hole[-1][0][0])/2+(na+hole[-1][1][0])*.03,hole[-1][0][0]+hole[-1][1][0]*.07,hole[-1][0][0]-hole[-1][1][0]*.18],[na,unit(na+hole[-1][1][0]),hole[-1][1][0]])
            if k<5:
                m=(a_+z_)/2; n_=unit(na+nz); lace([a_-na*.16,a_+na*.06,m+n_*(.10+(.13 if s_>0 else 0)),z_+nz*.10,z_-nz*.16],[na,n_,nz])
    a_,b_=hole[1],hole[-1]; knot=(a_[0][5]+b_[0][5])/2+unit(a_[1][5]+b_[1][5])*.42; n_=unit(a_[1][5]+b_[1][5]); f_=unit(np.array([0,1.,-.55]))
    for q,m in ((a_,1),(b_,-1)): lace([q[0][5]-q[1][5]*.16,q[0][5]+q[1][5]*.08,knot+np.array([m*.2,0,0])],[q[1][5],n_,n_])
    lace([knot+[-.55,.05,-.05],knot+n_*.22,knot+[.55,-.05,-.05]],[n_,n_],.8,.5,14)
    for m in (1,-1):
        side=np.array([m,0,0.]); lace([knot+side*.25,knot+side*1.2+n_*.12+f_*.2,knot+side*2.3-n_*.42+f_*.8,knot+side*2.85-n_*.95+f_*1.35,knot+side*2.55-n_*.92+f_*1.75,knot+side*1.5-n_*.36+f_*1.2,knot+side*.35-n_*.05+f_*.15],[n_,n_,unit(n_+side*.5),unit(side+n_*.2),unit(n_*-.1+side+f_),n_,n_],.55,.12,44)
        lace([knot+side*.15+f_*.1,knot+side*.9+f_*1.2-n_*.06,knot+side*1.6+f_*2.6-n_*.55,knot+side*2.0+f_*3.8-n_*1.05],[n_,n_,unit(n_+side*.3),unit(n_+side*.5)],.55,.12,30)
    # What the trousers feel: sole and leather, a lid over the tongue, and a smooth
    # slope from the collar to the leg, so that no hem is caught between them.
    step=N//48; col=np.arange(0,N,step); rows=[at(0,low)[col],at(.05,low+h*.5)[col],at(0,top)[col]]+[upper(np.full(len(col),r),col) for r in (.15,.35,.6,.82,1)]
    c=T[col]; mid_,far_=leg or (np.array([.5*(ankle[0]+ankle[1]),4.9*kv]),np.full(72,3.4)); way=c[:,:2]-mid_; turn_=np.arctan2(way[:,1],way[:,0]); reach=np.interp(turn_,np.linspace(-math.pi,math.pi,73),np.r_[far_,far_[:1]])-.18+.75*smooth(.70,.97,np.sin(turn_)); shin=np.c_[mid_+np.c_[np.cos(turn_),np.sin(turn_)]*reach[:,None],np.full(len(col),100*JOIN)]
    tongue=np.stack([0*col+.2*ku,c[:,1],np.maximum(c[:,2],np.interp(c[:,1],c2[::-1,0],c2[::-1,1])+.5+.25*smooth(13.2,11.4,c[:,1]/kv))],1); lid=np.where((rim[col,1]/kv>11.3)[:,None],tongue,shin)
    # In front it bulges a little, so that the top of the tongue stays under it.
    bulge=(smooth(8.6,10.8,c[:,1]/kv)*(rim[col,1]/kv<=11.3))[:,None]*np.array([0,.8,.75]); g=np.stack(rows+[c*.75+lid*.25+[0,0,.12]+bulge*.55,c*.5+lid*.5+[0,0,.14]+bulge*.9,c*.25+lid*.75+[0,0,.08]+bulge*.7,lid]); p=g.reshape(-1,3); shell=(p,facing(p,grid(g,True),[.3*ku,11*kv,1.]))
    return pieces,shell

def measure(p,d,side):
    """A foot's own axes and its size: heel, ways outward and forward, in film axes."""
    k=1 if side=='L' else -1; foot=(p[:,0]*k>0)&(p[:,1]<.10); f=p[foot]; low=f[f[:,1]<.05]; low=low[(np.abs(low[:,0])<.5)]
    heel=low[low[:,2]<low[:,2].min()+.03].mean(0); ahead=low[low[:,2]>low[:,2].max()-.02].mean(0); z=ahead-heel; z[1]=0; z=unit(z); x=np.array([z[2],0,-z[0]])*k
    v=(f-heel)@z; u=(f-heel)@x; flat=f[:,1]<.05; back=v[flat].min(); L=v.max()-back; b=np.abs(v-back-.66*L)<.03; i=np.abs(v-back-.5*L)<.006
    a=np.abs(p[:,1]-.072)<.007; a&=(p[:,0]*k>0); g=(p[a]-heel); au=g@x; av=100*(g@z-back); a=(av>1.5)&(av<8.5); ankle=(100*au[a].min(),100*au[a].max())
    # The leg where the shoe's shape meets it: its middle and how far its skin is, all around.
    a=(np.abs(p[:,1]-JOIN)<.006)&(p[:,0]*k>0); g=p[a]-heel; q=100*np.stack([g@x,g@z-back],1); q=q[(q[:,1]<16)]; c=.5*(q.max(0)+q.min(0)); turn_=np.arctan2(q[:,1]-c[1],q[:,0]-c[0]); far=np.linalg.norm(q-c,axis=1); o=np.argsort(turn_)
    far=np.interp(np.linspace(-math.pi,math.pi,73)[:-1],turn_[o],far[o],period=2*math.pi)
    return dict(ankle=ankle,leg=(c,far),origin=np.array([heel[0],0,heel[2]])+z*(back-.005),x=x,z=z,length=100*L,ball=100*(u[b].max()-u[b].min()),rise=float(np.clip(100*f[i,1].max()/7.1,.95,1.15)),k=k)

def outline(q,t,m):
    """How far the shoe reaches, for every way around it and every height: nothing at
    this height or above it lies farther out. Metres, from the middle of the ankle."""
    a=q[t]; u=np.linspace(0,1,7); pts=np.concatenate([a[:,0]*(1-i-j)+a[:,1]*i+a[:,2]*j for i in u for j in u if i+j<=1.0001]); c=m['origin']+m['z']*.056+m['x']*(.005*sum(m['ankle'])); g=pts-c
    k=np.round((np.arctan2(g@m['z'],g@m['x'])+math.pi)/(2*math.pi)*72).astype(int)%72; h=np.clip(((pts[:,1]+.03)/.0025).astype(int),0,79); r=np.hypot(g@m['z'],g@m['x']); far=np.zeros((72,80)); np.maximum.at(far,(k,h),r)
    far=np.maximum(far,np.maximum(np.roll(far,1,0),np.roll(far,-1,0))); return c,np.maximum.accumulate(far[:,::-1],1)[:,::-1]
def place(q,m): return m['origin']+m['x']*(q[:,:1]/100)+m['z']*(q[:,1:2]/100)+np.array([0,1.,0])*(q[:,2:]/100)
def pair(p,joints,boot=False):
    """Both shoes in film axes, with the joints that bend them, and both shells."""
    from film_person import gl
    names=[j[0] for j in joints]; at={n:gl(x) for n,_,x in joints}; out={}; shells=[]
    for s in 'LR':
        m=measure(p,None,s); pieces,shell=sneaker(m['length'],m['ball'],m['rise'],m['ankle'],m['leg'],boot=boot); toe=100*(at['Toe_'+s]-m['origin'])@m['z']
        def skin(q):
            w=np.zeros((len(q),4)); j=np.zeros((len(q),4),int); b=smooth(toe-1.8,toe+2.2,q[:,1]); w[:,0]=1-b; w[:,1]=b; j[:,0]=names.index('Foot_'+s); j[:,1]=names.index('Toe_'+s); return j,w
        for kind,q,t,seam in pieces:
            # Outward, forward and up turn the other way around than the film's axes on the left foot.
            t=t if m['k']<0 else t[:,[0,2,1]]; x=place(q,m); j,w=skin(q); out.setdefault(kind,[]).append((x,t,seam,j,w,q))
        # The slope up to the leg moves with the shin.
        q,t=shell; j,w=skin(q); b=smooth(7.5,100*JOIN-.3,q[:,2])*(q[:,1]<11.3*m['length']/24.4); w*=(1-b)[:,None]; w[:,2]=b; j[:,2]=names.index('Shin_'+s); shells.append((place(q,m),t if m['k']<0 else t[:,[0,2,1]],j,w))
    parts={}
    for kind,l in out.items():
        n=np.cumsum([0]+[len(a[0]) for a in l]); x=np.concatenate([a[0] for a in l]); t=np.concatenate([a[1]+k for a,k in zip(l,n)]); parts[kind]=dict(p=x,t=t,n=ways(x,t),seam=np.concatenate([a[2] for a in l]),j=np.concatenate([a[3] for a in l]),w=np.concatenate([a[4] for a in l]),q=np.concatenate([a[5] for a in l]))
    return parts,shells
def mirrored_(x): return x[:,0].mean()>0  # the left foot's axes turn the other way around than the film's
def boots(shoes,p,joints,tall=23.5):
    """Lace-up boots: the same foot, with a shaft up the leg, facings, hooks and laces.
    shoes: the parts of a low shoe from pair(). Everything is measured on the leg."""
    from scipy.spatial import ConvexHull
    from film_person import gl
    names=[j[0] for j in joints]; at={n:gl(x) for n,_,x in joints}; out={k:[] for k in ('Shaft','Lace','Eyelet')}; A=np.linspace(-math.pi,math.pi,145)[:-1]
    for s in 'LR':
        m=measure(p,None,s); q=100*np.stack([(p-m['origin'])@m['x'],(p-m['origin'])@m['z'],p[:,1]],1); q=q[(p[:,0]*m['k']>0)&(q[:,2]<tall+4)&(q[:,1]<12.4)]; H=np.linspace(4.5,tall,34); C=[]; F=[]
        for h in H:
            a=q[np.abs(q[:,2]-h)<.8][:,:2]; c=.5*(a.max(0)+a.min(0)) if h>11 else None; C.append(c); F.append(a)
        first=next(c for c in C if c is not None); C=np.array([first if c is None else c for c in C]); k=np.ones(7)/7; C=np.stack([np.convolve(np.r_[[C[0,i]]*3,C[:,i],[C[-1,i]]*3],k,'valid') for i in (0,1)],1); R=[]
        for c,a in zip(C,F):
            v=a-c; hull=v[ConvexHull(v).vertices]; n=np.stack([np.cos(A),np.sin(A)],1); e=np.roll(hull,-1,0)-hull; o=np.stack([e[:,1],-e[:,0]],1); d=(o*hull).sum(1); g=n@o.T; R.append(np.where(g>1e-9,d/np.maximum(g,1e-9),1e9).min(1))
        R=np.array(R); R=np.stack([np.convolve(np.r_[[r[0]]*3,r,[r[-1]]*3],k,'valid') for r in R.T],1); f=np.fft.rfft(R,axis=1); R=np.fft.irfft(f*np.exp(-(np.arange(f.shape[1])/9)**2),144,axis=1)
        # Leather stands off the leg, a little more at the ankle, where it folds.
        pad=.45+.42*smooth(4.5,8,H)+.16*np.exp(-((H-10.5)/1.6)**2)+.22*smooth(tall-4,tall,H); R=R+pad[:,None]; R+=.07*np.exp(-((H-9.3)/1.1)**2)[:,None]*np.sin(3*A+1)[None]-.10*np.exp(-((H-11.6)/.8)**2)[:,None]*smooth(.2,1,np.sin(A))[None]
        def on(h,a,off=0.):
            h,a=np.broadcast_arrays(np.asarray(h,float),np.asarray(a,float)); i=np.clip(np.interp(h,H,np.arange(len(H))),0,len(H)-1.001); i0=i.astype(int); t=i-i0; u=(a+math.pi)/(2*math.pi)*144; u0=np.floor(u).astype(int); v=u-u0; r=lambda y:R[y,u0%144]*(1-v)+R[y,(u0+1)%144]*v; w=r(i0)*(1-t)+r(i0+1)*t+off; c=C[i0]*(1-t)[...,None]+C[i0+1]*t[...,None]; return np.stack([c[...,0]+w*np.cos(a),c[...,1]+w*np.sin(a),h],-1)
        def add(kind,q,t,seam=None,turn=True):
            q=q.reshape(-1,3); j=np.zeros((len(q),4),int); w=np.zeros((len(q),4)); b=smooth(6.5,13,q[:,2]); j[:,0]=names.index('Foot_'+s); j[:,1]=names.index('Shin_'+s); w[:,0]=1-b; w[:,1]=b; out[kind].append((place(q,m),t,np.full(len(q),9.) if seam is None else seam.ravel(),j,w,q))
        rows=[on(h,A) for h in np.linspace(4.5,tall,70)]+[on(tall,A,o)+[0,0,z] for o,z in ((-.02,.10),(-.10,.17),(-.22,.17),(-.32,.08),(-.35,-.5),(-.38,-3.))]; g=np.stack(rows); back=np.abs(np.abs(A+math.pi/2))*3.5
        add('Shaft',g,grid(g,True),np.tile((back-.35)/100,(len(rows),1)))
        front=math.pi/2; mid=C[len(H)//2]; r0=lambda h:np.linalg.norm((on(h,front)-np.r_[0,0,0])[...,:2]-np.stack([np.interp(h,H,C[:,i]) for i in (0,1)],-1),axis=-1)
        lat=lambda h,x:front+x/r0(h)
        for sg in (1,-1):
            # Facings with a row of stitches along both edges.
            h=np.linspace(7.6,tall-.15,60)[:,None]; x=np.linspace(.75,2.55,16)[None]; d=np.minimum(np.minimum(x-.75,2.55-x),np.minimum(h-7.6,tall-.15-h)*1.2); g=on(h+0*x,lat(h+0*x,sg*x),.02+.14*smooth(-.02,.10,d)); add('Shaft',g,grid(g),(np.minimum(x-.75,2.55-x)+0*h-.22)/100)
        # Eyelets and laces.
        L=np.linspace(8.3,tall-1.1,8); hole=lambda i,sg,o=.26:on(L[i],lat(L[i],sg*1.35),o)
        for i in range(len(L)):
            for sg in (1,-1):
                c=hole(i,sg,.19); n=unit(c-np.r_[C[len(H)//2],L[i]])*[1,1,.1]; n=unit(n); u=unit(np.cross(n,[0,0,1.])); v=np.cross(u,n); a=np.linspace(0,2*math.pi,20,endpoint=False); b=np.linspace(0,2*math.pi,8,endpoint=False); ring=c+(np.cos(a)[:,None,None]*u+np.sin(a)[:,None,None]*v)*(.25+.085*np.cos(b))[None,:,None]+n*(.085*np.sin(b))[None,:,None]; i_=np.arange(20)[:,None]*8; j_=np.arange(8); o=(i_+8)%160; t=np.stack([i_+j_,i_+(j_+1)%8,o+(j_+1)%8,o+j_],-1).reshape(-1,4); t=np.concatenate([t[:,[0,1,2]],t[:,[0,2,3]]]); w=ring.reshape(-1,3); e=w[t]; t=t if ((e.mean(1)-c)@n*(np.cross(e[:,1]-e[:,0],e[:,2]-e[:,0])@n)).sum()>0 else t[:,[0,2,1]]; add('Eyelet',ring,t)
        def lace(points,up,wide=.36,thick=.20,n=26):
            q_=np.array(points,float); l=np.r_[0,np.cumsum(np.linalg.norm(np.diff(q_,axis=0),axis=1))]; x=np.linspace(0,l[-1],n); w=np.stack([PchipInterpolator(l,q_[:,c])(x) for c in range(3)],1); a,t=sweep(w,up,wide,thick); add('Lace',a,t)
        ahead=np.array([0,1.,.15])
        for i in range(len(L)-1):
            for sg in (1,-1): a,b=hole(i,sg,.10),hole(i+1,-sg,.34); c=on((L[i]+L[i+1])/2,front,.34+(.16 if sg>0 else 0)); lace([a,hole(i,sg,.30),c,b,hole(i+1,-sg,.08)],ahead)
        lace([hole(0,1,.05),hole(0,1,.3),on(L[0],front,.36),hole(0,-1,.3),hole(0,-1,.05)],ahead)
        top=on(tall-.7,front,.62); side=np.array([1.,0,0]); f=np.array([0,.35,-1.])
        for sg in (1,-1):
            lace([hole(len(L)-1,sg,.1),hole(len(L)-1,sg,.32),top+side*sg*.2],ahead); lace([top+side*sg*.15,top+side*sg*1.3+[0,.25,.25],top+side*sg*2.5+[0,-.1,-.8],top+side*sg*2.3+[0,-.1,-2.0],top+side*sg*1.1+[0,.25,-1.3],top+side*sg*.2],ahead,n=34); lace([top+side*sg*.1,top+side*sg*.7+[0,.3,-1.2],top+side*sg*1.2+[0,.1,-3.1],top+side*sg*1.0+[0,0,-5.0]],ahead)
        lace([top+[-.4,.1,0],top+[0,.28,0],top+[.4,.1,0]],ahead,.5,.4,12)
    parts={k:v for k,v in shoes.items() if k!='Lace'}
    for kind,l in out.items():
        fixed=[]
        for a in l:
            # The shaft looks away from the leg. Laces and eyelets were turned when they were made.
            x,t=a[0],a[1]
            if kind=='Shaft':
                leg=at['Shin_L' if x[:,0].mean()>0 else 'Shin_R'],at['Foot_L' if x[:,0].mean()>0 else 'Foot_R']; f=np.clip((x[t].mean(1)[:,1:2]-leg[1][1])/(leg[0][1]-leg[1][1]),0,1); axis=leg[1]*(1-f)+leg[0]*f; low=x[t].mean(1)[:,1]<(tall-.1)/100; n_=np.cross(x[t[:,1]]-x[t[:,0]],x[t[:,2]]-x[t[:,0]])
                if (((x[t].mean(1)-axis)*[1,0,1]*n_).sum(1)[low]).sum()<0: t=t[:,[0,2,1]]
            elif a[5] is not None and mirrored_(x): t=t[:,[0,2,1]]
            fixed.append((x,t,*a[2:]))
        l=fixed; n=np.cumsum([0]+[len(a[0]) for a in l]); x=np.concatenate([a[0] for a in l]); t=np.concatenate([a[1]+k for a,k in zip(l,n)]); v=ways(x,t)
        parts[kind]=dict(p=x,t=t,n=v,seam=np.concatenate([a[2] for a in l]),j=np.concatenate([a[3] for a in l]),w=np.concatenate([a[4] for a in l]),q=np.concatenate([a[5] for a in l]))
    return parts

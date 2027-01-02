"""Hair in large locks, and the face, for a person who is drawn (see draw_person.py).

"hairdo" in LOOK.json is the haircut in words and numbers. A ready one is a name; everything in
it can be changed:
  "hairdo": {"cut": "long", "length": .46, "wave": .02, "part": 0, "fringe": .9, "locks": 1, "wide": .034}
Cuts: long, bob, short, pony, twin, spiky, curly, bald. Lengths in metres.

"features" is the face: {"eyes": "round", "size": 1, "tall": 1, "tilt": 0, "brows": 1, "mood": "worried"}
Eyes: round, sharp, soft, sleepy, small.

Each lock is a solid body. It grows out of the scalp, follows the head, falls, and is pushed
out of the head, the clothes and the shoulders, so no hair ever lies inside anything.
"""
import math,os,json
import numpy as np
from scipy.spatial import cKDTree
unit=lambda v:v/np.maximum(1e-12,np.linalg.norm(v,axis=-1,keepdims=True))
def smooth(a,b,x): t=np.clip((np.asarray(x,float)-a)/(b-a),0,1); return t*t*(3-2*t)
CUTS=dict(
    long=dict(length=.50,wave=.018,turns=1.9,part=0.,fringe=1.,wide=.034,volume=.011,layers=3,flick=.036,loose=2),
    bob=dict(length=.17,wave=.004,turns=.8,part=.3,fringe=1.,wide=.036,volume=.018,layers=2,flick=-.018,loose=3),
    short=dict(length=.085,wave=.003,turns=.6,part=.5,fringe=.9,wide=.030,volume=.016,layers=3,flick=.014,loose=6),
    spiky=dict(length=.12,wave=.0,turns=0.,part=.2,fringe=1.,wide=.034,volume=.020,layers=3,flick=.055,loose=8,lift=.9),
    curly=dict(length=.24,wave=.022,turns=5.,part=.2,fringe=.8,wide=.030,volume=.030,layers=4,flick=.02,loose=8),
    pony=dict(length=.12,wave=.006,turns=1.,part=.3,fringe=1.,wide=.034,volume=.010,layers=1,flick=.01,loose=4,tail=dict(length=.42,at=(0,.045,-.105),wave=.02,many=9)),
    twin=dict(length=.12,wave=.006,turns=1.,part=0.,fringe=1.,wide=.034,volume=.010,layers=1,flick=.01,loose=4,tail=dict(length=.48,at=(.085,.02,-.055),wave=.025,many=8,both=True)),
    bald=None)
# Points of an eye, one side: along (inner end negative, outer positive) and up, in widths of the eye.
EYES=dict(
    round=dict(lid=[(-.47,-.06),(-.40,.15),(-.24,.34),(0,.43),(.22,.40),(.40,.24),(.50,.02)],top=[(-.53,-.09),(-.44,.20),(-.26,.42),(0,.535),(.24,.52),(.46,.35),(.66,.10)],low=[(-.44,-.10),(-.34,-.31),(-.14,-.45),(.08,-.47),(.29,-.37),(.46,-.12)],iris=(.0,-.02,.255,.47),shine=[(-.085,.18,.066,.105),(.085,-.24,.03,.045)],flicks=[[(.47,.30),(.74,.25),(.52,.16)],[(.53,.16),(.72,.05),(.52,.02)]]),
    sharp=dict(lid=[(-.50,-.13),(-.36,.05),(-.14,.19),(.10,.25),(.32,.24),(.54,.14)],top=[(-.57,-.18),(-.38,.11),(-.14,.28),(.12,.35),(.38,.34),(.72,.25)],low=[(-.47,-.15),(-.28,-.27),(-.02,-.31),(.24,-.22),(.50,.08)],iris=(.0,-.02,.215,.30),shine=[(-.08,.10,.055,.06)],flicks=[[(.50,.30),(.80,.37),(.56,.17)]]),
    soft=dict(lid=[(-.49,-.08),(-.36,.12),(-.14,.27),(.10,.32),(.32,.24),(.50,.02)],top=[(-.54,-.10),(-.38,.16),(-.14,.33),(.11,.39),(.35,.31),(.57,.03)],low=[(-.46,-.10),(-.28,-.28),(0,-.35),(.26,-.28),(.48,-.05)],iris=(.0,-.02,.24,.33),shine=[(-.09,.11,.06,.07)],flicks=[]),
    sleepy=dict(lid=[(-.49,-.06),(-.30,.06),(-.05,.12),(.22,.11),(.50,-.01)],top=[(-.55,-.07),(-.32,.13),(-.05,.22),(.25,.21),(.62,.02)],low=[(-.45,-.10),(-.28,-.30),(0,-.38),(.26,-.31),(.47,-.08)],iris=(.0,-.06,.25,.33),shine=[(-.08,.03,.05,.05)],flicks=[]),
    small=dict(lid=[(-.34,-.03),(-.20,.12),(0,.18),(.20,.13),(.36,-.02)],top=[(-.38,-.04),(-.22,.17),(0,.24),(.22,.19),(.42,-.01)],low=[(-.32,-.05),(-.18,-.16),(0,-.20),(.18,-.16),(.34,-.04)],iris=(.0,0,.13,.17),shine=[(-.04,.06,.03,.03)],flicks=[]))

class Skull:
    """The head as it stands: its middle, its axes, and how far the skin reaches in every direction."""
    def __init__(s,person,M):
        i=person.name['Head']; k=person.joints.index(i); s.M=M[i]@person.back[k]; x=next(p for p in person.parts if p['name']=='Skin'); v=x['p']; h=v[(x['w']*(x['j']==k)).sum(1)>.55]; e=[np.array(q['edge']) for q in person.extras['lids']['L']]; s.eye=np.concatenate(e).mean(0); s.v=h; up=h[h[:,1]>s.eye[1]+.02]; s.c=np.array([0,s.eye[1]+.022,.5*(up[:,2].min()+up[:,2].max())]); s.sole=np.array([0,person.extras.get('sole',0),0])
        # The reach of the skin, for 72 ways around and 36 up. az 0 is the front, el 90 the top.
        d=h-s.c; r=np.linalg.norm(d,axis=1); az=np.degrees(np.arctan2(d[:,0],d[:,2])); el=np.degrees(np.arcsin(d[:,1]/r)); s.far=np.full((36,72),np.nan); a=((az+180)/5).astype(int)%72; b=np.clip(((el+90)/5).astype(int),0,35)
        # Nearly the farthest skin in each direction: sorted once, then one place read for each.
        o=np.lexsort((r,b*72+a)); c=(b*72+a)[o]; q,first,many=np.unique(c,return_index=True,return_counts=True); s.far[q//72,q%72]=r[o][first+(many*.9).astype(int).clip(0,many-1)]
        from scipy import ndimage as I
        bad=np.isnan(s.far); near=I.distance_transform_edt(bad,return_indices=True)[1]; s.far=s.far[near[0],near[1]]; s.far=I.gaussian_filter(s.far,(1.0,1.0),mode=('nearest','wrap'))
    def reach(s,d):
        d=np.asarray(d,float); q=d.reshape(-1,3); a=(np.degrees(np.arctan2(q[:,0],q[:,2]))+180)/5-.5; b=np.clip((np.degrees(np.arcsin(np.clip(q[:,1],-1,1)))+90)/5-.5,0,35); a=a%72; i=np.floor(a).astype(int); f=a-i; j=np.minimum(np.floor(b).astype(int),34); g=b-j; i0,i1=i%72,(i+1)%72; F=s.far
        return ((F[j,i0]*(1-f)+F[j,i1]*f)*(1-g)+(F[j+1,i0]*(1-f)+F[j+1,i1]*f)*g).reshape(d.shape[:-1])
    def way(s,az,el): a,e=np.radians(az),np.radians(el); return np.stack([np.sin(a)*np.cos(e),np.sin(e),np.cos(a)*np.cos(e)],-1)
    def world(s,p): return np.asarray(p)@s.M[:3,:3].T+s.M[:3,3]+s.sole
    def home(s,p): return (np.asarray(p)-s.sole-s.M[:3,3])@np.linalg.inv(s.M[:3,:3]).T
HAIRLINE=[(0,.066),(35,.060),(58,.040),(72,.012),(84,-.012),(96,-.004),(112,-.020),(140,-.046),(180,-.058)]
def crown(volume,d): return volume*(1+1.5*smooth(.55,.98,d))   # a little more hair on top, so the head is not flat
def line_at(az): a=np.abs((np.asarray(az,float)+180)%360-180); return np.interp(a,*zip(*HAIRLINE))

def cap(K,volume,part):
    """What lies under the locks: a calm shell over the scalp, down to the hairline."""
    A=np.linspace(-180,180,73)[:-1]; out=[]; n=16
    for a in A:
        # From the top down to where the hairline is for this way around.
        els=np.linspace(90,-40,66); d=K.way(np.full(66,a),els); p=K.c+d*(K.reach(d)+crown(volume,d[:,1])*(.62+.50*smooth(.86,.99,d[:,1])))[:,None]; y=p[:,1]-K.eye[1]; stop=int(np.argmax(y<line_at(a))) or 65; i=np.linspace(0,stop,n); out.append(np.stack([np.interp(i,np.arange(66),p[:,c]) for c in range(3)],1))
    p=np.stack(out); q=p.reshape(-1,3); i=np.arange(72)[:,None]*n; j=np.arange(n-1); k=((np.arange(72)+1)%72)[:,None]*n; t=np.concatenate([np.stack([i+j,k+j,k+j+1],-1).reshape(-1,3),np.stack([i+j,k+j+1,i+j+1],-1).reshape(-1,3)]); return q,t

class Solid:
    """Everything that hair must stay outside of: the nearest place on it, and the way out."""
    def __init__(s,parts):
        P=[];N=[]
        for p,t in parts:
            use=np.unique(t[::3]); c=np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]]); n=np.stack([sum(np.bincount(t[:,j],c[:,k],len(p)) for j in range(3)) for k in range(3)],1); P.append(p[use]); N.append(unit(n[use]))
        s.p=np.concatenate(P); s.n=np.concatenate(N); s.tree=cKDTree(s.p)
    def out(s,q,gap):
        """Moves points that lie too deep to gap metres outside."""
        d,i=s.tree.query(q,k=4,distance_upper_bound=.12); ok=np.isfinite(d); i=np.where(ok,i,0); w=np.where(ok,1/(d+1e-3),0); high=(((q[:,None]-s.p[i])*s.n[i]).sum(2)*w).sum(1)/np.maximum(w.sum(1),1e-9); n=unit((s.n[i]*w[...,None]).sum(1)+1e-9); need=np.where(ok.any(1),np.clip(gap-high,0,.08),0); return q+n*need[:,None],need

class Trunk:
    """How far neck, hood, chest and back reach around the middle of the body, for every height.
    Hair that falls keeps outside, and begins to give way a little before it gets there."""
    def __init__(s,person,P,K):
        mid=K.world(K.c); s.mid=mid[[0,2]]; s.top=mid[1]; s.R=np.zeros((90,72)); names=('Hips','Spine','Chest','Neck'); js=[person.joints.index(person.name[n]) for n in names if n in person.name]
        for x,p in zip(person.parts,P):
            if x['name'].startswith('Eye'): continue
            w=(x['w']*np.isin(x['j'],js)).sum(1)>.55; q=p[w]; d=q[:,[0,2]]-s.mid; r=np.hypot(*d.T); a=((np.degrees(np.arctan2(d[:,0],d[:,1]))+180)/5).astype(int)%72; b=((s.top-q[:,1])/.01).astype(int); ok=(b>=0)&(b<90); np.maximum.at(s.R,(b[ok],a[ok]),r[ok])
        from scipy import ndimage as I
        s.R=I.maximum_filter(s.R,(3,3),mode=('nearest','wrap')); s.chest=s.R.copy()
        for i in range(88,-1,-1): s.R[i]=np.maximum(s.R[i],s.R[i+1]-.0095)
        s.R=I.gaussian_filter(s.R,(1.5,1.2),mode=('nearest','wrap'))
    def reach(s,p):
        d=p[[0,2]]-s.mid; a=(math.degrees(math.atan2(d[0],d[1]))+180)/5-.5; b=(s.top-p[1])/.01
        if b<0 or b>=89: return 0.
        i=int(a//1); f=a-i; j=int(b); g=b-j; i0,i1=i%72,(i+1)%72; return float((s.R[j,i0]*(1-f)+s.R[j,i1]*f)*(1-g)+(s.R[j+1,i0]*(1-f)+s.R[j+1,i1]*f)*g)
def lock(path,wide,out,tip=.0,thick=.34,around=10,root=.55,full=.38):
    """A solid lock along a path: pointed at the end, fullest in the middle, like a flat leaf."""
    n=len(path); d=np.gradient(path,axis=0); d=unit(d); o=unit(out-(out*d).sum(1,keepdims=True)*d); s=np.cross(d,o); u=np.linspace(0,1,n); w=np.where(u<full,root+(1-root)*smooth(0,full,u),1-(1-tip)*smooth(full,1.02,u)**1.25)*wide*.5; w=np.maximum(w,.0004); a=np.linspace(0,2*np.pi,around,endpoint=False); ring=np.stack([np.cos(a),np.sin(a)*thick],1); p=path[:,None]+w[:,None,None]*(ring[None,:,:1]*s[:,None]+ring[None,:,1:]*o[:,None]); q=p.reshape(-1,3); i=np.arange(n-1)[:,None]*around; j=np.arange(around); k=(j+1)%around; t=np.concatenate([np.stack([i+j,i+k,i+around+k],-1).reshape(-1,3),np.stack([i+j,i+around+k,i+around+j],-1).reshape(-1,3)]); return q,t,np.repeat(u,around),np.tile(np.cos(a),n)

def fall(K,trunk,solid,az,el,length,volume,wave,turns,phase,flick,lift=0.,drift=0.,hold=1.,steps=46,stiff=.84):
    """The way one lock takes, in the world: over the head, then down, never through anything."""
    d0=K.way(np.array(az,float),np.array(el,float)); p=K.world(K.c+d0*(K.reach(d0)+float(crown(volume,d0[1])))); inv=np.linalg.inv(K.M[:3,:3]); ds=length/steps; go=None; path=[p]
    for i in range(steps):
        h=K.home(p)-K.c; r=np.linalg.norm(h); d=h/r; t=i/steps
        # Down along the head: the way of the meridian, turned a little to the side.
        m=np.array([d[0]*d[1],-(1-d[1]**2),d[2]*d[1]]); m=m/max(1e-6,np.linalg.norm(m)); side=np.cross(d,m); m=m+side*drift; m=K.M[:3,:3]@(m/np.linalg.norm(m)); o=K.M[:3,:3]@d; free=smooth(-.10,-.55,d[1])+smooth(.14,.20,r-float(K.reach(d))); free=min(1.,float(free)); want=m*(1-free)+np.array([0,-1.,0])*free+o*lift*(1-t); want=want/np.linalg.norm(want); go=want if go is None else unit(go*stiff+want*(1-stiff)); p=p+go*ds
        h=K.home(p)-K.c; r=np.linalg.norm(h); d=h/r; need=float(K.reach(d))+float(crown(volume,d[1]))-r
        # Beside the head hair lies on the hair below it: neither inside the head nor away from it.
        if need>0 and r<.22: p=p+K.M[:3,:3]@d*need
        elif h[1]>-.07 and need<0: p=p+K.M[:3,:3]@d*need*.45*(1-lift)
        # Below the head the trunk pushes outward. Hair beside the neck decides for front or back.
        if h[1]<-.05:
            v=p[[0,2]]-trunk.mid; l=np.hypot(*v); a=math.degrees(math.atan2(v[0],v[1])); goal=math.copysign(58. if abs(a)<96 else 132.,a) if 62<abs(a)<128 else a; a+=(goal-a)*.10*float(smooth(-.08,-.16,h[1])); more=max(l,trunk.reach(p)+volume*.45+.004); v=np.array([math.sin(math.radians(a)),math.cos(math.radians(a))])*more; p=np.array([trunk.mid[0]+v[0],p[1],trunk.mid[1]+v[1]])
        path.append(p)
    path=np.array(path); u=np.linspace(0,1,len(path))
    for _ in range(4): path[2:-1]=.25*path[1:-2]+.5*path[2:-1]+.25*path[3:]
    out=np.array([unit(K.world(0*q)+0*q+(q-K.world(K.c))*[1,.15,1]) for q in path]); T=unit(np.gradient(path,axis=0)); side=unit(np.cross(T,out))
    # Waves begin below the ears, where the hair is free.
    amp=wave*smooth(.01,-.15,K.home(path)[:,1]-K.eye[1])*smooth(.05,.35,u); path=path+side*(amp*np.sin(2*np.pi*turns*u+phase))[:,None]+out*(.95*amp*(1+np.cos(2*np.pi*turns*u+phase+.6)))[:,None]
    path=path+(out*.55+side*math.copysign(.9,math.sin(phase*3+az)))*(flick*smooth(.72,1,u)**2)[:,None]+np.array([0,1.,0])*(abs(flick)*.55*smooth(.80,1,u)**2)[:,None]
    for _ in range(3): q,need=solid.out(path,volume*.35+.006); k=smooth(.05,.2,u)[:,None]; path=path+(q-path)*k; path[1:-1]=.25*path[:-2]+.5*path[1:-1]+.25*path[2:]
    return path,out

def sweep(K,az0,el0,az1,y1,volume,s,steps=30):
    """One lock of a fringe: from the parting over the forehead to its end, bowed like a drawn one."""
    t=np.linspace(0,1,steps); az=az0+(az1-az0)*(t**.62); els=np.linspace(85,-50,271); d=K.way(np.full(271,az1),els); y=(K.c+d*(K.reach(d)+volume)[:,None])[:,1]; el1=float(np.interp(-y1,-y,els)); el=el0+(el1-el0)*t**1.05; d=K.way(az,el); flick=.007*smooth(.7,1,t); p=K.c+d*(K.reach(d)+crown(volume,d[:,1])+flick)[:,None]; q=K.world(p); return q,unit(q-K.world(K.c))
def hair(person,M,P,look,seed=4):
    """All hair of a drawn person as solid parts. P: the points of the parts as they stand."""
    H=look.get('hairdo','long'); H=dict(cut=H) if isinstance(H,str) else dict(H); base=CUTS[H.pop('cut','long')]
    if base is None: return [],None
    C={**base,**H}; K=Skull(person,M); rng=np.random.default_rng(int(C.get('seed',seed))); colour=look.get('hair',{}).get('colour',[.1,.05,.03]); vol=C['volume']; solid=Solid([(p,x['t']) for p,x in zip(P,person.parts) if not x['name'].startswith('Eye')]); trunk=Trunk(person,P,K); parts=[]; many=float(C.get('locks',1))
    def add(path,out,wide,name='hair',**o):
        q,t,u,c=lock(path,wide,out,**o); high=K.home(q)[:,1]-K.eye[1]; az_=np.degrees(np.arctan2(*(K.home(q)-K.c)[:,[0,2]].T)); band=C.get('shine_at',.082); tooth=np.abs((az_/21.)%1*2-1)**1.3; where=np.maximum.reduce([np.exp(-(((az_-m+180)%360-180)/w)**4) for m,w in ((34,17),(-30,14),(92,22),(-94,24),(168,15),(-150,20))]); g=np.minimum(band+.0035+.0035*np.cos(az_*.13)-high,high-band+.019*tooth*where)/.0035-(1-where)*6; parts.append(dict(name='Hair %d'%len(parts),p=q,t=t,kind='hair',lock=len(parts)+1,colour=colour,gloss=g))
    q,t=cap(K,vol,C['part']); parts.append(dict(name='Hair 0',p=K.world(q),t=t,kind='hair',lock=0,colour=colour,gloss=np.full(len(q),-9.)))
    L=C['length']; lift=C.get('lift',0.); W=C['wide']
    for layer in range(int(C['layers'])):
        # The lowest layer is the longest. Each one above ends earlier, which gives steps.
        k=layer/max(1,C['layers']-1) if C['layers']>1 else 0; n=int(round((13-layer)*many)); el=34+24*k
        for i in range(n):
            a=52+(256/n)*(i+.5)+rng.uniform(-3,3); a=a if a<=180 else a-360; back=smooth(70,110,abs(a)); l=L*(1-.34*k)*(rng.uniform(.90,1.06))*(.80+.20*back); add(*fall(K,trunk,solid,a,el+rng.uniform(-4,4),l+.05,vol*(.55+.55*k),C['wave']*rng.uniform(.8,1.25),C['turns']*rng.uniform(.9,1.1),rng.uniform(-.35,.35)+a*.02+(0 if a>0 else math.pi),C['flick']*rng.uniform(.6,1.1),lift),W*rng.uniform(1.35,1.75),thick=.26)
    # The top runs from the parting to both sides and covers where everything begins.
    for i in range(int(round(12*many))):
        a=-168+336*(i+.5)/round(12*many); add(*fall(K,trunk,solid,a+rng.uniform(-4,4),86,(min(L*.62+.10,.30) if L<.25 else L*.86)*rng.uniform(.88,1.06),vol*1.15,C['wave']*.7,C['turns']*.7,rng.uniform(-.6,.6),C['flick']*rng.uniform(.4,1.),lift*.7),W*1.55,root=.22,full=.38,thick=.24) if abs(a)>46 else None
    f=float(C['fringe'])
    if f>0:
        # The fringe: from the front of the crown over the forehead, parted where "part" says.
        n=int(round(C.get('fringe_locks',10)*many)); cut=36*C['part']; ends=np.linspace(-64,64,n)+rng.uniform(-2.5,2.5,n)
        for i,a in enumerate(ends):
            s=1 if a>cut else -1; off=abs(a-cut); low=.046-.030*f-.046*smooth(8,58,off)*f+rng.uniform(-.006,.006)
            add(*sweep(K,cut+s*2.,66,a+s*5.,K.eye[1]+low,vol*(1.02+.10*(i%2)),s),W*(1.02+.22*rng.random())*(.85 if i%3==1 else 1.),root=.50,full=.52,thick=.22)
    for i in range(int(C['loose'])):
        # A few free strands close to the outline, each one clean curve.
        a=rng.choice([-1,1])*rng.uniform(60,150); add(*fall(K,trunk,solid,a,rng.uniform(58,72),(rng.uniform(.35,.6)*L+.05 if L<.25 else L*rng.uniform(.80,1.)),vol*1.12,C['wave']*.5,.7,rng.uniform(-1,1),C['flick']*1.3,.06),W*.42,root=.5)
    if 'tail' in C:
        # A bundle that is tied somewhere on the head and hangs from there.
        Q=C['tail']; sides=(1,-1) if Q.get('both') else (1,)
        for s in sides:
            at=np.array(Q['at'],float)*[s,1,1]; d=unit(at-[0,.022,0]+[0,0,K.eye[2]*0]); az=math.degrees(math.atan2(d[0],d[2])); el=math.degrees(math.asin(d[1]))
            for i in range(int(Q['many'])): u=(i+.5)/Q['many']-.5; add(*fall(K,trunk,solid,az+u*9,el+rng.uniform(-3,3),Q['length']*rng.uniform(.85,1.05),vol*2.6+.01*abs(u),Q['wave']*rng.uniform(.7,1.2),2.,u*2.4,C['flick']*2+.02,.55,drift=u*.8),W*rng.uniform(.9,1.3),root=.35)
    return parts,K

def places(sex):
    """The points of the first head, man or woman, kept beside the bodies."""
    f=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../film/people/places.json'); all_=json.load(open(f)) if os.path.exists(f) else {}
    if sex not in all_:
        import fit_face as F; import film_person as B
        d=B.load(os.path.dirname(f),sex); all_[sex]={k:np.round(v,2).tolist() for k,v in F.places(d,B.MALE if sex=='male' else B.FEMALE)[0].items() if np.size(v)==3}; json.dump(all_,open(f,'w'),separators=(',',':'))
    return all_[sex]

def face(person,M,K,look,turn,to,seen):
    """The face as shapes that can move: eyes, brows, nose, mouth and cheeks on the real head.
    to: from the world to the drawing. seen: whether a place in the world is in front."""
    F=look.get('features',{}); E=EYES[F.get('eyes','round')]; size=float(F.get('size',1)); tall=float(F.get('tall',1)); tilt=math.radians(float(F.get('tilt',0))); a=math.radians(turn); out=dict(eyes=[],brows=[],cheeks=[],colours=F.get('colours',{})); X=next(p for p in person.parts if p['name']=='Skin'); base=look.get('places') or places(look.get('sex','female')); r=person.get(person.doc['meshes'][person.nodes[person.name['Skin']]['mesh']]['primitives'][0]['attributes']['_REST']); tree=cKDTree(r)
    def spot(name): p=np.array(base[name])/1000; _,i=tree.query([p[0],p[2],-p[1]],k=6); return X['p'][i].mean(0)
    front=K.v[K.v[:,2]>K.c[2]+.02]; net=cKDTree(front[:,:2])
    def skin(x,y): d,i=net.query([x,y],k=10); return float(np.quantile(front[i,2],.8))+.001
    way=lambda v:to(K.world(K.c+np.asarray(v,float)))-to(K.world(K.c)); right=way([1,0,0]); up=way([0,1,0]); ahead=way([0,0,1]); flat=lambda q:np.round(np.asarray(q),3).ravel().tolist(); unit_=np.linalg.norm(up)
    for s,k in (('L',1),('R',-1)):
        lids=[np.array(q['edge']) for q in person.extras['lids'][s]]; c=np.concatenate(lids).mean(0); w=abs(lids[0][0][0]-lids[0][-1][0])*1.18*size; c=c+[k*float(F.get('apart',0)),float(F.get('lower',-.002)),0]; c[2]=max(c[2],skin(c[0],c[1]))
        if not seen(K.world(c),.02): continue
        # How much of the eye is seen from here. A drawn eye never gets thinner than half.
        ax=right*k*math.cos(math.radians(14))+ahead*-math.sin(math.radians(14)); l=np.linalg.norm(ax)/unit_; least=.50; ax=ax*max(1.,least/max(l,1e-6)) if l>1e-6 else ax; o=to(K.world(c)); ct,st=math.cos(tilt),math.sin(tilt)
        def at(q): q=np.asarray(q,float).reshape(-1,2); u=q[:,0]*ct-q[:,1]*st; v=(q[:,0]*st+q[:,1]*ct)*tall; return o+u[:,None]*w*ax+v[:,None]*w*up
        thin=np.linalg.norm(ax)/unit_; i=E['iris']; ic=at([i[:2]])[0]; kk=w*unit_; eye=dict(top=flat(at(E['top'])),low=flat(at(E['lid'][::-1])),lid=flat(at(E['low'])),iris=[round(ic[0],3),round(ic[1],3),round(i[2]*kk*(.35+.65*thin),3),round(i[3]*kk*tall,3)],shine=[[round(float(v),3) for v in (*(ic+[h[0]*kk*.9,(h[1]-i[1])*kk*tall]),h[2]*kk*(.4+.6*thin),h[3]*kk*tall)] for h in E['shine']],flicks=[flat(at(f)) for f in E['flicks']]); eye['fold']=dict(d=flat(at([(-.28,.60),(-.02,.69),(.26,.66),(.47,.50)])),w=[.3,.8,.8,.3]); out['eyes'].append(eye)
        b=float(F.get('brows',1)); hi=.84+float(F.get('brow_high',0)); m=F.get('mood',''); lean={'worried':.16,'angry':-.20,'sad':.20}.get(m,0.); q=[(-.46,hi-.06+lean),(-.18,hi+.035+lean*.55),(.14,hi+.06+lean*.05),(.42,hi+.01-lean*.25),(.62,hi-.10-lean*.35)]; out['brows'].append(dict(d=flat(at(q)),w=[round(v*b*kk*.01,3) for v in (11.,16.,14.,9.,1.5)],reach=round(kk*.09,3)))
        cheek=o-up*w*.66+ax*w*.16; out['cheeks'].append([round(float(v),3) for v in (*cheek,kk*.30*thin,kk*.17)])
    t=spot('tip'); q=to(K.world(t+[0,-.004,0])); side=abs(math.sin(a))
    if seen(K.world(t),.03) and side<.95: s=1 if (ahead[0]>0) else -1; h=unit_*.0042; out['nose']=dict(d=flat([q+[s*h*.10*side,h*.9],q+[s*h*.55*(side+.15),-h*.1],q+[0,-h*.55]]),w=[.35,1.5,.5])
    cl,cr=spot('corner_L'),spot('corner_R'); mid=.5*(spot('lip_top')+spot('lip_low')); g=float(F.get('mouth',.50)); bend={'worried':-.0012,'sad':-.0024,'happy':.0030}.get(F.get('mood',''),0.); pts=[]
    for u in np.linspace(-1,1,7): x=u*g*.5*abs(cl[0]-cr[0]); y=mid[1]+bend*(u*u-.5); pts.append((x,y,skin(x,y)))
    z=[to(K.world(p)) for p in pts]
    if seen(K.world(pts[3]),.03) or side>.5:
        if side>.80: z=z[3:] if right[0]*1>0 or ahead[0]<0 else z[:4]
        out['mouth']=dict(d=flat(z),w=[.5]+[1.5]*(len(z)-2)+[.5],**({'side':1} if side>.80 else {}))
    return out

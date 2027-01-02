"""Drawn proportions for a film person: the same identity on another average.

A style says how its average head and body differ from a real one: larger eyes, a smaller
nose, a finer chin, another number of heads in the height. What makes somebody themselves is
how they differ from the average, and that stays (the idea behind every good caricature). The
skin keeps its own places, so brows, lips, lashes and moles go where the drawing takes them.

  "stylise": {"kind": "anime", "much": 1}      kinds are below; much 0 is real, 1 is the style
"""
import math
import numpy as np
# Moves in millimetres on a real head: to the side (outward), back, up. eye: how much wider
# and higher, how flat the ball behind it, how large the iris. body: as in film_shape.py.
KINDS=dict(
    anime=dict(eye=(1.20,1.92,2.1,1.50),eye_at=(1.0,0,-5.0),brow=(0,0,4.5),places=dict(tip=(0,8.0,2.0),base=(0,5.5,2.0),wing=(-5.5,4.0,1.0),ala0=(-5.5,4.,1.),ala4=(-5.5,4.,1.),nose_mid=(0,3.0,0),bridge=(0,1.0,0),corner=(-11.5,-4.0,1.2),lip_top=(0,3.0,-1.0),lip_low=(0,3.2,2.4),mouth=(0,3.0,.8),chin=(0,1.0,5.0),chin_front=(0,2.0,4.0),jaw1=(-6.,1.,5.),jaw2=(-10.,0,4.),jaw3=(-11.5,0,2.5),jaw4=(-9.5,0,1.),jaw5=(-6.,0,0),cheek=(-1.5,-1.,-1.),bone=(-3.,0,0),temple=(-.5,0,0),throat=(0,0,2.)),
        body=dict(head=1.10,round=dict(neck=.80,upper_arms=.88,forearms=.88,calves=.92,thighs=.94),long=dict(legs=1.08,arms=1.02,trunk=.97,neck=1.0),wide=dict(shoulders=.92,waist=.88,hips=.96,chest=.94),thick=dict(waist=.90,chest=.95),hands=.94)),
    cartoon=dict(eye=(1.42,1.55,2.3,1.35),eye_at=(0,-1.5,-1.5),brow=(0,-.5,5.),places=dict(tip=(0,-3.,1.),wing=(2.,0,0),corner=(4.,0,1.5),lip_low=(0,0,-1.),chin=(0,-1.5,-2.),chin_front=(0,-2.,-1.),jaw1=(-3.,0,0),jaw2=(-4.,0,0),jaw3=(-4.,0,0),jaw4=(-3.,0,0),cheek=(2.,-3.,1.)),
        body=dict(head=1.34,round=dict(neck=.70,upper_arms=.82,forearms=.90),long=dict(legs=.88,arms=.95,trunk=.88,neck=1.05),wide=dict(shoulders=.90,waist=.84,hips=.96),hands=1.20,feet=1.18)),
    chibi=dict(eye=(1.55,1.95,2.6,1.85),eye_at=(3.,0,-9.),brow=(0,0,2.),places=dict(tip=(0,11.,1.),base=(0,8.,2.),wing=(-6.,5.,0),nose_mid=(0,5.,0),bridge=(0,3.,0),corner=(-10.,-2.,3.),lip_top=(0,4.,-1.),lip_low=(0,4.5,3.),mouth=(0,4.,1.),chin=(0,4.,14.),chin_front=(0,5.,11.),jaw1=(-2.,2.,11.),jaw2=(-2.,1.,9.),jaw3=(1.,0,6.),jaw4=(3.,0,3.),jaw5=(4.,0,1.),cheek=(3.,-3.,-2.),bone=(3.,0,0),throat=(0,0,6.)),
        body=dict(head=2.05,round=dict(neck=.75,upper_arms=1.05,forearms=1.1,calves=1.15,thighs=1.05),long=dict(legs=.50,arms=.60,trunk=.66,neck=.55),wide=dict(shoulders=.80,waist=.92,hips=.92,chest=.84),hands=1.05,feet=1.05)))
def smooth(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def head(d,M,kind,much,look,edges):
    """Moves the head in d towards the style. edges: the lids, which come back moved as well."""
    import film_person as F, fit_face as T
    # Somebody from a description has no measured face: then the places of the first head count.
    if 'places' not in look: look['places']={k:np.asarray(v,float).round(2).tolist() for k,v in T.places(d,M)[0].items() if np.size(v)==3}
    K=KINDS[kind]; eye=M['eye']; base=look['places']; names=list(base); where=np.array([base[k] for k in names],float)*1.; move=np.zeros((len(names),3))
    for i,k in enumerate(names):
        b=k[:-2] if k[-2:] in ('_L','_R') else k; s=-1 if k.endswith('_R') else 1; v=K['places'].get(b)
        if v is None and b[:-1] in ('top','low','line') and b[-1:].isdigit():
            # The mouth gets smaller evenly: from its middle to its corner each step a little more.
            t=int(b[-1])/6.; mid_=K['places'].get({'top':'lip_top','low':'lip_low','line':'mouth'}[b[:-1]],(0,0,0)); end=K['places'].get('corner',(0,0,0)); v=[x*(1-t)+y*t for x,y in zip(mid_,end)]
        if v is None and b[:3] in ('ala','rim') and b[-1:].isdigit(): v=K['places'].get('wing',(0,0,0)) if b[:3]=='ala' else [.5*(x+y) for x,y in zip(K['places'].get('wing',(0,0,0)),K['places'].get('tip',(0,0,0)))]
        v=np.array(v if v is not None else K['brow'] if b.startswith('brow') else (0,0,0),float)*much; move[i]=v*[s,1,1]
    v=d['p3']*1000; near=v[(v[:,2]>eye-240)&(v[:,2]<eye+190)]; still=near[(near[:,1]>25)|(near[:,2]<eye-185)|(near[:,2]>eye+95)]; pick=[0]; far=((still-still[0])**2).sum(1)
    for _ in range(59): pick.append(int(np.argmax(far))); far=np.minimum(far,((still-still[pick[-1]])**2).sum(1))
    at=np.r_[where,still[pick]]; m=np.r_[move,np.zeros((60,3))]; G=F.near(at,at)+.3*np.eye(len(at)); W=dict(at=at,weight=np.linalg.solve(G,m)); wide,high,flat,iris=(1+(x-1)*much for x in K['eye']); shift=np.array(K['eye_at'],float)*much; ball0=12.*look.get('ball',1.)*look.get('eye_size',1.); ball1=ball0*flat/1.
    hubs={s:d['eye'+s]*1000 for s in 'LR'}
    def eyes(mm):
        """Opens the eyes: wider and higher. The skin around gives way softly."""
        out=mm.copy()
        for s,k in (('L',1),('R',-1)):
            c=hubs[s]; u=(mm[:,0]-c[0]); w=mm[:,2]-c[2]; r=np.hypot(u/1.30,w); f=smooth(47,12.5,r)**1.25*(mm[:,1]<c[1]+6); go=smooth(50,15,r)*(mm[:,1]<c[1]+12); U,Z=u*(1+(wide-1)*f),w*(1+(high-1)*f); 
            out=out+np.stack([U-u,0*u,Z-w],1)+go[:,None]*shift*[k,1,1]
        return out
    def whole(p): mm=p*1000; use=mm[:,2]>eye-190; out=mm.copy(); out[use]=F.warp(mm[use]/1000,W,eye)*1000; out[use]=eyes(out[use]); return out/1000
    for k in ('p3','p2'): d[k]=whole(d[k])
    for s,k in (('L',1),('R',-1)): d['eye'+s]=(hubs[s]+shift*[k,1,1]+[0,ball1-ball0,0])/1000
    look.update(ball=look.get('ball',1.)*flat/1.,iris=look.get('iris',1.)*iris); return {s:[(whole(e),way) for e,way in v] for s,v in edges.items()}
def plates(d,edges,look,kind,much,steps=(48,30)):
    """The eyes of a drawn figure: no balls, but curved plates that fill the opening between the
    lids and lie a little behind them. Gives places, ways out, the places that the painting of
    the eye knows, and faces, for both sides."""
    out={}; K=KINDS[kind]; iris=5.85*look.get('iris',1.)*look.get('eye_size',1.)*(1+(K['eye'][3]-1)*much)*.985
    for s,k in (('L',1),('R',-1)):
        (up,_),(low,_)=edges[s]; up,low=np.asarray(up)*1000,np.asarray(low)*1000; n,m=steps
        even=lambda q:(lambda t:np.stack([np.interp(np.linspace(0,t[-1],n),t,q[:,c]) for c in range(3)],1))(np.r_[0,np.cumsum(np.linalg.norm(np.diff(q,axis=0),axis=1))])
        up,low=even(up),even(low); v=np.linspace(-.16,1.16,m)[:,None,None]; g=low[None]*(1-v)+up[None]*v; ends=np.linspace(-1,1,n); far=np.sqrt(np.clip(1-ends**2,0,1))[None]*np.sqrt(np.clip(1-(v[...,0]*2-1)**2,0,1))
        g[...,1]+=1.5-1.5*far; wider=1.06; c=g.mean((0,1)); g[...,0]=c[0]+(g[...,0]-c[0])*wider; p=g.reshape(-1,3)
        i=np.arange(m-1)[:,None]*n; j=np.arange(n-1); q=np.stack([i+j,i+j+1,i+n+j+1,i+n+j],-1).reshape(-1,4); w=np.cross(p[q[:,1]]-p[q[:,0]],p[q[:,3]]-p[q[:,0]])
        if w[:,1].sum()>0: q=q[:,::-1]; w=-w
        o=np.zeros_like(p); [np.add.at(o,q[:,c_],w) for c_ in range(4)]; o/=np.linalg.norm(o,axis=1,keepdims=True)
        # The iris looks ahead. Its middle lies where the real one was, in the opened eye.
        hub=d['eye'+s]*1000; mid=.5*(up[n//2]+low[n//2]); x=(p[:,0]-(.45*hub[0]+.55*mid[0]))/iris*5.85; z=(p[:,2]-(mid[2]+.06*(up[n//2][2]-low[n//2][2])))/iris*5.85; out[s]=(p/1000,o,np.stack([x,z,np.full(len(p),9.)],1)/1000,q)
    return out
def body(want,kind,much):
    """The build of somebody, seen through the style: every share moves towards it."""
    out={k:(dict(v) if isinstance(v,dict) else v) for k,v in want.items()}
    for k,v in KINDS[kind].get('body',{}).items():
        if isinstance(v,dict):
            o=out.setdefault(k,{})
            for a,b in v.items(): o[a]=o.get(a,1.)*(1+(b-1)*much)
        else: out[k]=out.get(k,1.)*(1+(v-1)*much)
    return out
def paint(look,M,out,G):
    """A painted face instead of a photographed one: the person's own brows, lids and lips as
    clean strokes, on the same map that trace_skin.py makes. G: the numbers for drawing."""
    import trace_skin as K
    from PIL import Image,ImageDraw,ImageFilter
    eye=M['eye']/1000; B=2; W,H=K.WIDE*B,K.HIGH*B; P={k:np.array(v) for k,v in look['places'].items()}
    def at(p): p=np.atleast_2d(p)/1000; return np.stack([(np.arctan2(p[:,0],-p[:,1]-K.AXIS)/K.TURN*.5+.5)*W,(1-(p[:,2]-(eye-K.LOW))/K.TALL)*H],1)
    mm=H/(K.TALL*1000); line=lambda k,s,n:np.array([P['%s%d_%s'%(k,i,s)] for i in range(n)]); m_,b_=[float(x) for x in G.get('skin','.12,.10').split(',')[:2]]; skin=np.exp(-(np.array([.216,.736,1.029])+m_*.45*np.array([1.148,1.289,1.347])+(b_+.02)*np.array([.05,.28,.20]))); code=lambda c:tuple(int(round(255*v)) for v in K.srgb(np.clip(np.array(c,float),0,1)))
    im=Image.new('RGB',(W,H),code(skin)); dark=np.array(G.get('ink',(.030,.017,.014)))
    def soft(q,c,much,blur):
        m=Image.new('L',(W,H),0); ImageDraw.Draw(m).polygon([tuple(v) for v in q],fill=int(255*much)); im.paste(Image.new('RGB',(W,H),code(c)),mask=m.filter(ImageFilter.GaussianBlur(blur*mm)))
    def stroke(q,thick,c,shift=0.):
        """A brush line: thick says how wide it is at each place, in millimetres."""
        q=at(q); n=120; t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(q,axis=0),axis=1))]; x=np.linspace(0,t[-1],n); from scipy.interpolate import PchipInterpolator as I; v=np.stack([I(t,q[:,i])(x) for i in (0,1)],1); d=np.gradient(v,axis=0); o=np.stack([-d[:,1],d[:,0]],1)/np.maximum(1e-6,np.linalg.norm(d,axis=1))[:,None]; w=np.interp(np.linspace(0,1,n),np.linspace(0,1,len(thick)),thick)*mm; v=v+np.array([0,-shift*mm]); ImageDraw.Draw(im).polygon([tuple(u) for u in np.r_[v+o*w[:,None]/2,(v-o*w[:,None]/2)[::-1]]],fill=code(c))
    circle=lambda c,a,b:np.array([c+[a*math.cos(t),0,b*math.sin(t)] for t in np.linspace(0,2*math.pi,60)])
    for s,k in (('L',1),('R',-1)):
        soft(at(circle(P['cheek_'+s]+[k*-2,0,2],15,8)),skin*[1.06,.62,.60],.55,4.)
    top=np.r_[line('top','R',7)[::-1],line('top','L',7)[1:]]; mid=np.r_[line('line','R',7)[::-1],line('line','L',7)[1:]]; low=np.r_[line('low','R',7)[::-1],line('low','L',7)[1:]]
    soft(np.r_[at(top),at(mid)[::-1]],skin*[.86,.50,.50],.75,.5); soft(np.r_[at(mid),at(low)[::-1]],skin*[1.0,.60,.60],.75,.6)
    stroke(mid,(.9,.75,.55,.50,.55,.75,.9),dark*1.6); stroke(low[4:-4]-[0,0,1.2],(.05,.45,.05),skin*[.62,.50,.50])
    rim=np.array([P['rim%d_R'%i] for i in (1,2,3)]+[P['base']]+[P['rim%d_L'%i] for i in (3,2,1)]); soft(at(rim+[0,0,.5]),skin*[.72,.52,.50],.85,.35)
    for s in 'LR': stroke(line('rim',s,5)[1:4],(.1,.8,.1),dark*2.2)
    for s,k in (('L',1),('R',-1)):
        up,lo,brow=line('lidup',s,9),line('lidlow',s,9),line('brow',s,6); stroke(brow,(1.6,3.6,3.5,3.0,2.1,.35),dark*1.15)
        # The upper lash line runs out past the corner in a small wing.
        wing=up[0]+np.array([[k*4.2,2.2,1.6],[k*2.0,1.0,.3]]); stroke(np.r_[wing,up],(.1,1.7,2.3,2.1,1.9,1.8,1.7,1.5,1.2,.9,.5),dark*.55,.7)
        stroke(up[1:8]+[0,.6,4.4],(.1,.45,.5,.5,.45,.35,.1),skin*[.45,.30,.30]); stroke(lo[:6],(1.1,.75,.5,.35,.2,.05),dark*1.5,-.35)
        soft(at(np.r_[up[1:8],(up[1:8]+[0,.4,4.2])[::-1]]),skin*[.90,.72,.74],.55,.8)
    a=np.full((K.HIGH,K.WIDE),255,np.uint8); z=(1-(np.arange(K.HIGH)+.5)/K.HIGH)*K.TALL+eye-K.LOW; a=(a*smooth(eye-.150,eye-.122,z)[:,None]).astype('u1'); im=im.resize((K.WIDE,K.HIGH),Image.LANCZOS); im.putalpha(Image.fromarray(a)); im.save(out); return out

"""Fits the face of a film person to marks on pictures.

    python tools/fit_face.py film/people female MARKS.json LOOK.json

MARKS.json names places on one picture or on several views of the same face, in pixels
from the upper left: the corners of the eyes and the mouth, the wings and the tip of the
nose, brows, lips, chin. A view may also give the "profile", the line of the face seen from
the side, and the "outline" of jaw and chin seen from the front, as lists of points.
A view may also hold "curves", traced lines: lidup and lidlow from the outer corner of the
eye to the inner one, line, top and low of the mouth from the middle to its corner, brow from
the nose outward (browtop and browlow give its edges, for the colours), ala down the side of
the nose, rim along the upper edge of the nostril from the wing to the tip, each with _L or _R. "gaze": "camera" says that
the eyes look at you. "far" is about how far away the camera stood, in millimetres.
"ball": 1.15 takes a larger eyeball, for wide eyes.
"rims": [0.35, 0.95] says how many millimetres of the lids' own edge show between the white of
the eye, where the lines were traced, and the lashes: above and below.
"baseline": true says that the views are one sheet: same height, same size, same level.
The program finds how the head is turned and how large it is in every view, and then the
smoothest change of the base head that brings it onto all of them, alike on both sides.
It writes that as "warp" into LOOK.json for film_person.py --look. Only a view from the side
says how deep a place lies. Everything happens on this computer.
"""
import json,math,sys,os
import numpy as np
from scipy.optimize import least_squares
from scipy.interpolate import CubicSpline
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import film_person as F

def places(d,M):
    """The same places on the base head, in millimetres. L is her own left, x above zero."""
    p=d['p3']*1000; q=d['lv3'].reshape(-1,4); n=F.normals(d['p3'],q); area=F.sets_at(d,3); head=np.unique(q[np.isin(area,(17,22,7,8))]); v=p[head]; out={}
    def skin(x,z,r=2.2):
        # The foremost skin at a place seen from the front.
        k=(np.abs(v[:,0]-x)<r)&(np.abs(v[:,2]-z)<r); return np.array([x,v[k,1].min(),z])
    for s,k in (('L',1),('R',-1)):
        up,low=F.lids(d['p3'],n,d['eye'+s],k); up,low=up[0]*1000,low[0]*1000
        out['eye_out_'+s]=(up[0]+low[0])/2; out['eye_in_'+s]=(up[-1]+low[-1])/2; out['iris_'+s]=d['eye'+s]*1000+[0,-11,0]
        a=M['lips_top'][-1]; out['corner_'+s]=skin(k*a[0],a[1]); b=M['brow']; out['brow_in_'+s]=skin(k*b[0][0],b[0][1]); out['brow_top_'+s]=skin(k*b[3][0],b[3][1]); out['brow_out_'+s]=skin(k*b[-1][0],b[-1][1])
        w=M['wing']; out['wing_'+s]=skin(k*(w[0]+2.),w[2])
    out['lip_top']=skin(0,M['lips_top'][0][1]); out['lip_low']=skin(0,M['lips_low'][0][1]); out['mouth']=skin(0,.5*(M['lips_top'][-1][1]+M['lips_low'][-1][1]))
    mid=np.abs(v[:,0])<1.5; nose=v[mid&(np.abs(v[:,2]-M['nose'][2])<14)]; out['tip']=nose[np.argmin(nose[:,1])]; f=[v[mid&(np.abs(v[:,2]-z)<1.6)] for z in np.arange(M['lips_top'][0][1]+2,out['tip'][2]-9,1.)]; f=[q[np.argmin(q[:,1])] for q in f if len(q)]; out['base']=max(f,key=lambda q:q[1])
    # The lowest place of the chin, before the skin turns back to the throat.
    c=M['chin']; chin=v[mid&(v[:,1]<c[1]+16)&(v[:,2]<c[2]+4)&(v[:,2]>c[2]-40)]; out['chin']=chin[np.argmin(chin[:,2])]
    # The deepest place of the nose between the eyes, and the foremost one of the chin.
    b=v[mid&(np.abs(v[:,2]-M['eye'])<9)&(v[:,1]<-60)]; out['bridge']=b[np.argmax(b[:,1])]; f=v[mid&(v[:,2]>out['chin'][2]+4)&(v[:,2]<out['chin'][2]+26)]; out['chin_front']=f[np.argmin(f[:,1])]
    # Lines that can be traced: the edges of the lids, the lips, where they meet, the brows.
    def along(q,n): t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(q,axis=0),axis=1))]; x=np.linspace(0,t[-1],n); return np.stack([np.interp(x,t,q[:,i]) for i in range(q.shape[1])],1)
    for s,k in (('L',1),('R',-1)):
        for name,(edge,_) in zip(('lidup','lidlow'),F.lids(d['p3'],n,d['eye'+s],k)): 
            for i,q in enumerate(along(edge*1000,STEPS['lid'])): out['%s%d_%s'%(name,i,s)]=q
        for name,key,many in (('top','lips_top','lip'),('low','lips_low','lip'),('brow','brow','brow')):
            for i,(x,z) in enumerate(along(np.array(M[key],float),STEPS[many])): out['%s%d_%s'%(name,i,s)]=skin(k*x,z,1.8)
        # The side of each wing of the nose, from above: the place farthest out at each height.
    vn=n[head]
    for s,k in (('L',1),('R',-1)):
        w=M['wing']; z=np.linspace(w[2]+5.5,w[2]-4.5,STEPS['ala'])
        for i,h in enumerate(z): c=np.where((np.abs(v[:,2]-h)<1.1)&(v[:,0]*k>6)&(v[:,0]*k<27)&(v[:,1]<w[1]+9)&(vn[:,0]*k>.6))[0]; out['ala%d_%s'%(i,s)]=v[c[np.argmax(v[c,0]*k)]] if len(c) else skin(k*(w[0]+2.),h)
        # The rim of the nostril, from the wing to the tip: where the outside of the nose turns under.
        for i,x in enumerate(np.linspace(13.5,5.,STEPS['rim'])): c=np.where((np.abs(v[:,0]*k-x)<.9)&(np.abs(v[:,2]-w[2]+2)<11)&(v[:,1]<w[1]+7)&(v[:,1]>w[1]-15)&(vn[:,2]<-.5)&(np.abs(vn[:,1])<.4))[0]; out['rim%d_%s'%(i,s)]=v[c[np.argmin(v[c,1]+.5*np.abs(vn[c,1]))]] if len(c) else skin(k*x,w[2]-5)
    # Where the lips meet: the deepest place between both, for every step to the side.
        a=M['lips_top'][-1]; q=[]
        for x in np.linspace(0,a[0],14): w=v[(np.abs(v[:,0]-k*x)<1.)&(np.abs(v[:,2]-a[1])<7)]; z=np.arange(a[1]-5,a[1]+5,.5); f=[w[np.abs(w[:,2]-h)<.6] for h in z]; f=[u[np.argmin(u[:,1])] for u in f if len(u)]; q.append(max(f,key=lambda u:u[1]))
        q=np.array(q); q[-1]=out['corner_'+s]; q[1:-1]=.25*q[:-2]+.5*q[1:-1]+.25*q[2:]
        for i,u in enumerate(along(q,STEPS['lip'])): out['line%d_%s'%(i,s)]=u
    return out,v
STEPS=dict(lid=9,lip=7,brow=6,ala=5,rim=5)
def turned(w):
    yaw,pitch,roll=w; a,b,c=math.cos(yaw),math.sin(yaw),0; Y=np.array([[a,-b,0],[b,a,0],[0,0,1]]); c,s=math.cos(pitch),math.sin(pitch); X=np.array([[1,0,0],[0,c,-s],[0,s,c]]); c,s=math.cos(roll),math.sin(roll); Z=np.array([[c,0,s],[0,1,0],[-s,0,c]]); return Z@X@Y
def seen(p,w):
    """Where places land on the picture: turned, then from far away. Right and down."""
    R=turned(w[:3]); q=(p-C0)@R.T; near=1/(1+q[:,1]/w[6]) if len(w)>6 else 1; return np.stack([w[4]+w[3]*q[:,0]*near,w[5]-w[3]*q[:,2]*near],1)
def throat(skin,at):
    """Where the floor of the mouth meets the front of the neck."""
    mid=skin[(np.abs(skin[:,0])<2.5)&(skin[:,1]<-10)]; z=np.arange(at['chin'][2]-60,at['chin'][2]-3,1.); q=np.array([m[np.argmin(m[:,1])] for m in (mid[np.abs(mid[:,2]-a)<1.2] for a in z) if len(m)]); a,b=q[0],at['chin']; u=(b-a)[1:]/np.linalg.norm((b-a)[1:]); far=(q[:,1]-a[1])*u[1]-(q[:,2]-a[2])*u[0]; return q[np.argmax(far)]
STILL_=70
def project(p,w):
    """Where places land, and how that changes with the place and with the camera."""
    R=turned(w[:3]); q=(p-C0)@R.T; f=FAR*math.exp(w[6]); near=1/(1+q[:,1]/f); s=w[3]; g=np.stack([w[4]+s*q[:,0]*near,w[5]-s*q[:,2]*near],1); D=np.zeros((len(p),2,3)); D[:,0,0]=s*near; D[:,0,1]=-s*q[:,0]*near**2/f; D[:,1,2]=-s*near; D[:,1,1]=s*q[:,2]*near**2/f
    return g,D@R
def camera(p,w,g):
    """How the picture of these places changes with the seven numbers of the camera."""
    out=np.zeros((len(p),2,7))
    for k,e in enumerate((1e-5,1e-5,1e-5,1e-4,1e-2,1e-2,1e-4)): v=w.copy(); v[k]+=e; out[:,:,k]=(project(p,v)[0]-g)/e
    return out
class Face:
    """Everything the pictures say about one head, and the smoothest change that fits them.

    The unknowns: seven numbers for the camera of each view (three turns, size, place in the
    picture, distance), the size of the eyes, and how far each place moves. Each kind of
    evidence gives a list of misses and how they change with the unknowns, so a handful of
    steps finds the answer (Gauss, Newton, Levenberg)."""
    def __init__(s,d,M,want,C):
        global C0,FAR; C0=C; FAR=float(want.get('far',1500)); s.want=want; s.M=M; eye=M['eye']; at,skin=places(d,M); at['throat']=throat(skin,at); s.at=at; s.round=(float(want.get('ball',1.))-1)*12; s.ball={k:d['eye'+k]*1000+[0,s.round,0] for k in 'LR'}
        # The line of the face seen from the side: the foremost skin of the middle, by height.
        mid=skin[np.abs(skin[:,0])<1.8]; rows=[mid[np.abs(mid[:,2]-z)<.9] for z in np.arange(at['chin'][2],eye+34,1.)]; front=np.array([q[np.argmin(q[:,1])] for q in rows if len(q)]); low=at['chin']
        # Above the corner of the jaw the face is wider than the neck, below it only what lies
        # in front of the throat belongs to it. The ears stand out and do not count.
        ids=np.unique(d['lv3'].reshape(-1,4)[np.isin(F.sets_at(d,3),(17,22,7,8))]); face=d['p3'][ids]*1000; pn=F.normals(d['p3'],d['lv3'].reshape(-1,4))[ids]; s.skin=face
        rim=(face[:,2]<eye-5)&(np.abs(face[:,0])<73)&((face[:,1]<-18)&(face[:,2]>low[2]-9+.52*(face[:,1]-low[1]))|(face[:,1]<14)&(face[:,2]>eye-88))
        s.views=[s.read(v) for v in (want.get('views') or [want])]
        # Places that may move. The ball of an eye goes as one. Places without a mark, along jaw,
        # cheeks and forehead, go where the smoothest change takes them.
        free={'jaw1':[13,low[1]-2,low[2]+3],'jaw2':[27,low[1]+7,low[2]+9],'jaw3':[41,low[1]+27,low[2]+20],'jaw4':[53,low[1]+50,low[2]+40],'jaw5':[60,low[1]+62,low[2]+66],'cheek':[40,-122,eye-42],'bone':[58,-100,eye-22],'nose_mid':[0,-150.5,eye-14],'groove':[0,-149,eye-86],'forehead':[0,-142,eye+30],'temple':[48,-122,eye+38]}
        names,where,own=[],[],[]; traced=set(k.split('_')[0] for v in s.views for k in v['names'])
        def add(name,p):
            if name not in names: names.append(name)
            where.append(np.array(p,float)); own.append(names.index(name))
        for k in 'LR': add('eye_'+k,at['iris_'+k]); add('eye_'+k,s.ball[k])
        for k in at:
            b=k.split('_')[0]
            if k[:4]=='iris' or (b[:-1] in ('lidup','lidlow','top','low','line','ala','rim') or b[:-1]=='brow') and b[-1:].isdigit() and b not in traced or k in names: continue
            add(k,at[k])
        for k,p in free.items():
            for side in (('_L',1),('_R',-1)) if p[0] else (('',1),): add(k+side[0],np.array(p)*[side[1],1,1])
        s.names=names; s.middle=np.array([k[-2:] not in ('_L','_R') for k in names]); s.move=len(where); s.pairs=np.array([(names.index(k),names.index(k[:-2]+'_R')) for k in names if k.endswith('_L')]); own=np.array(own); s.who=own.tolist()
        # The back of the head, the ears and the foot of the neck stay where they are.
        still=skin[(skin[:,1]>8)&(skin[:,2]>eye-90)|(skin[:,2]<eye-172)|(skin[:,2]>eye+92)]; pick=[0]; far=((still-still[0])**2).sum(1)
        for _ in range(STILL_-1): pick.append(int(np.argmax(far))); far=np.minimum(far,((still-still[pick[-1]])**2).sum(1))
        s.where=np.concatenate([np.array(where),still[pick]]); K=len(names); S=np.zeros((len(s.where),K)); S[np.arange(s.move),own]=1; X=S.copy(); X[:,s.middle]=0; s.deep=float(any(abs(v['w'][0])>.7 for v in s.views))
        G=F.near(s.where,s.where)+.04*np.eye(len(s.where)); s.half=np.linalg.cholesky(G); s.E=[np.linalg.solve(s.half,X),np.linalg.solve(s.half,S)*(s.deep or 1),np.linalg.solve(s.half,S)]; s.W=[np.linalg.solve(G,X),np.linalg.solve(G,S)*s.deep,np.linalg.solve(G,S)]; s.K=K; s.n=len(s.views); s.first=7*s.n+1; s.size=s.first+3*K
        R=turned(next((v['w'] for v in s.views if 'edge' in v),s.views[0]['w'])[:3]); rim&=np.abs(pn@R[1])<.62; s.front=s.feel(front); s.rim=s.feel(face[rim]); lids=[k for k in at if k.startswith('lid') and k.split('_')[0] in traced]
        s.lids=s.feel(np.array([at[k] for k in lids]).reshape(-1,3)); s.hubs=s.feel(np.array([s.ball[k[-1]] for k in lids]).reshape(-1,3)); s.off=np.linalg.norm(s.lids[0]-s.hubs[0]+[0,s.round,0],axis=1)+s.round; s.ends=np.array([k.split('_')[0][-1] in '0178' for k in lids])
        for v in s.views: v['F']=s.feel(v['P']); v['lid']=np.array([k.startswith(('eye_','lid')) for k in v['names']]); v['ball']=np.array([s.ball[k[-1]] if k.startswith(('eye_','lid')) else [0,0,0] for k in v['names']])
        s.calm=s.quiet(own)
    def read(s,v):
        v=dict(v); at=s.at
        v['marks']=dict(v['marks']); v['sure']=dict({'iris_L':4.,'iris_R':4.} if v.get('gaze')=='camera' else {},**v.get('sure',{}))
        for name,q in v.get('curves',{}).items():
            # A traced line gives a mark for every step along it.
            kind,side=name[:-2],name[-2:]; 
            if kind in ('browtop','browlow'): continue
            n=STEPS['lid' if kind.startswith('lid') else kind if kind in ('brow','ala','rim') else 'lip']; q=np.array(q,float); t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(q,axis=0),axis=1))]; x=np.linspace(0,t[-1],n)
            for i in range(n): v['marks']['%s%d%s'%(kind,i,side)]=[float(np.interp(x[i],t,q[:,c])) for c in (0,1)]; v['sure'].setdefault('%s%d%s'%(kind,i,side),.6 if kind=='brow' else 1.)
        v['names']=[k for k in v['marks'] if k in at]; v['P']=np.array([at[k] for k in v['names']]); v['T']=np.array([v['marks'][k] for k in v['names']],float); v['sure_']=np.array([v['sure'].get(k,1.) for k in v['names']])
        # First only the turn of the head, from the places that differ least between people. A
        # head cannot be mirrored or turned inside out, so the search stays near each start.
        turns=[math.radians(v['turn'])] if 'turn' in v else (-1.5,-.9,-.6,-.3,0,.3,.6,.9,1.5); size=(v['T'].max(0)-v['T'].min(0)).max()/120
        def miss(w): return ((project(v['P'],np.r_[w,0])[0]-v['T'])*v['sure_'][:,None]/w[3]).ravel()
        v['w']=np.r_[min((least_squares(miss,[y,x,r,size,*v['T'].mean(0)],bounds=([y-.45,-.6,-.6,size/3,-1e5,-1e5],[y+.45,.6,.6,size*3,1e5,1e5]),x_scale=[1,1,1,size,100*size,100*size],loss='soft_l1',f_scale=3) for y in turns for x in (-.2,.1) for r in (-.1,.1)),key=lambda r:r.cost).x,0.]; v['w0']=v['w'].copy()
        # A line is traced where the white of the eye ends. The edge that the lid has in front lies a
        # little further out, or the lid covers a millimetre of the eye.
        for side,(kind,much) in enumerate(zip(('lidup','lidlow'),s.want.get('rims',(0,0)))):
            for i,k in enumerate(v['names']):
                if k.startswith(kind): v['T'][i,1]+=(1 if side else -1)*much*v['w'][3]*math.sin(math.pi*min(1,max(0,(int(k[len(kind)])+.4)/(STEPS['lid']-.2))))**.6
        # Eyes that look into the camera stand turned in the head, so they start from the ball.
        v['look']=np.array([k.startswith('iris') and v.get('gaze')=='camera' for k in v['names']]); v['P']=np.array([s.ball[k[-1]] if l else p for k,l,p in zip(v['names'],v['look'],v['P'])])
        if 'outline' in v:
            # The edge of jaw, cheek and chin. At every step along it the head reaches just as
            # far as the line: no skin lies outside of it there, and some of it touches.
            l=np.array(v['outline'],float); t=np.r_[0,np.cumsum(np.hypot(*np.diff(l,axis=0).T))]; f=[CubicSpline(t,l[:,i]) for i in (0,1)]; u=np.linspace(0,t[-1],s.want.get('steps',46)); c=np.stack([g(u) for g in f],1); a=np.stack([g(u,1) for g in f],1); a/=np.linalg.norm(a,axis=1,keepdims=True); o=np.stack([a[:,1],-a[:,0]],1); o*=np.sign(((c-c.mean(0))*o).sum()); v['edge']=(c,a,o)
        return v
    def feel(s,q): k=F.near(q,s.where) if len(q) else np.zeros((0,len(s.where))); return [q]+[k@w for w in s.W]
    def moved(s,f,m): return f[0]+np.stack([f[1]@m[:,0],f[2]@m[:,1],f[3]@m[:,2]],1)
    def rows(s,f,D,pick=slice(None)):
        """How misses change with the moves, when D says how they change with each place."""
        return np.concatenate([D[:,c,None]*f[1+c][pick] for c in range(3)],1)
    def quiet(s,own):
        """Size, place and nod of the whole face belong to the camera. The change holds only what
        is left, or the face could shrink inside its head while the picture comes nearer.
        And no face is very uneven."""
        K=s.K; home=np.array([np.mean(s.where[:s.move][own==j],0) for j in range(K)]); home=home-home.mean(0); far=(home**2).sum(); J=[]; side=(~s.middle).astype(float)
        for c in range(3): r=np.zeros(3*K); r[c*K:(c+1)*K]=6*(side if c==0 else 1)/K; J.append(r)
        J.append(600*np.r_[side*home[:,0],home[:,1],home[:,2]]/far); J.append(600*np.r_[0*side,home[:,2],-home[:,1]]/far)
        for a,b in s.pairs:
            for c in range(3): r=np.zeros(3*K); r[c*K+a]=1; r[c*K+b]=1 if c==0 else -1; J.append(r/s.want.get('uneven',2.5))
        return np.array(J)
    def misses(s,z,only=None):
        """All misses with their directions. Millimetres over what is usual."""
        n,K,a=s.n,s.K,s.first; m=z[a:].reshape(3,K).T; big=z[a-1]; noise=s.want.get('noise',.8); R,J=[],[]
        def put(r,Jm=None,Jw=None,i=0,Jb=None):
            j=np.zeros((len(r),s.size))
            if Jm is not None: j[:,a:]=Jm
            if Jw is not None: j[:,7*i:7*i+7]=Jw
            if Jb is not None: j[:,a-1]=Jb
            R.append(r); J.append(j)
        for i,v in enumerate(s.views):
            if only is not None and i not in only: continue
            w=z[7*i:7*i+7]; k=1/(v['w0'][3]*noise); lid=(v['P']-v['ball'])*v['lid'][:,None]; p=s.moved(v['F'],m)+lid*(big-1)+v['look'][:,None]*-(11+s.round)*big*turned(w[:3])[1]; g,D=project(p,w); C=camera(p,w,g); e=(g-v['T'])*v['sure_'][:,None]*k
            # A mark that cannot fit pulls less, so one slip does not bend the face.
            h=np.linalg.norm(e,axis=1); soft=np.sqrt(np.where(h>3,3/np.maximum(h,1e-9),1.))*v['sure_']*k
            for c in (0,1): put((g-v['T'])[:,c]*soft,s.rows(v['F'],D[:,c]*soft[:,None]),C[:,c]*soft[:,None],i,(D[:,c]*lid).sum(1)*soft)
            put(np.r_[w[1]/.25,w[2]/.35,w[6]/.35],None,np.array([[0,1/.25,0,0,0,0,0],[0,0,1/.35,0,0,0,0],[0]*6+[1/.35]]),i)
            if 'turn' in v: put(np.array([40*(w[0]-math.radians(v['turn']))]),None,np.array([[40.]+[0]*6]),i)
            if 'profile' in v:
                # Her line beside the drawn one, across, at the same heights.
                p=s.moved(s.front,m); g,D=project(p,w); C=camera(p,w,g); o=np.argsort(g[:,1]); t=np.array(v['profile'],float); b=np.clip(np.searchsorted(g[o,1],t[:,1]),1,len(o)-1); A,B=o[b-1],o[b]; f=np.clip((t[:,1]-g[A,1])/np.maximum(1e-6,g[B,1]-g[A,1]),0,1); steep=np.clip((g[B,0]-g[A,0])/np.maximum(1e-6,g[B,1]-g[A,1]),-4,4); u=.8*k
                side=lambda q:(((1-f)[:,None]*(q[A,0]-steep[:,None]*q[A,1])),(f[:,None]*(q[B,0]-steep[:,None]*q[B,1]))); da,db=side(D); ca,cb=side(C); put((g[A,0]*(1-f)+g[B,0]*f-t[:,0])*u,(s.rows(s.front,da,A)+s.rows(s.front,db,B))*u,(ca+cb)*u,i)
            if 'edge' in v:
                p=s.moved(s.rim,m); g,_=project(p,w); c,along,out=v['edge']; off=(g@out.T)-(c*out).sum(1); aside=(g@along.T)-(c*along).sum(1); b=np.argmax(off-.045*aside**2,0); l=np.arange(len(c)); g,D=project(p[b],w); C=camera(p[b],w,g); way=out-.09*aside[b,l][:,None]*along; u=.7*k
                put((off[b,l]-.045*aside[b,l]**2)*u,s.rows(s.rim,np.einsum('ij,ijk->ik',way,D)*u,b),np.einsum('ij,ijk->ik',way,C)*u,i)
        if only is not None: return np.concatenate(R),np.concatenate(J)
        if s.want.get('baseline') and n>1:
            # On one sheet all heads stand on the same line, equally large, seen from the same
            # level: how far the face looks up and where the head lies in height is one number.
            def level(z):
                up=np.array([math.asin(np.clip(-turned(z[7*i:7*i+3])[2,1],-1,1)) for i in range(n)]); high=np.array([z[7*i+5] for i in range(n)]); large=np.log([z[7*i+3] for i in range(n)]); return np.concatenate([(up-up.mean())/math.radians(.5),(high-high.mean())/(z[3]*1.5),(large-large.mean())*60])
            r=level(z); j=np.zeros((len(r),s.size))
            for c in range(7*n): y=z.copy(); e=1e-4 if c%7<4 else 1e-2; y[c]+=e; j[:,c]=(level(y)-r)/e
            R.append(r); J.append(j)
        if len(s.off):
            # The middle of a lid lies on the ball of its eye. Its corners reach past the ball, the
            # inner one by several millimetres, and only may not sink into it.
            q=s.moved(s.lids,m)-s.moved(s.hubs,m); l=np.linalg.norm(q,axis=1); q/=l[:,None]; miss=l-s.off; firm=np.where(s.ends,np.where(miss<0,1/.4,0.),1/.25); put(miss*firm,(s.rows(s.lids,q)-s.rows(s.hubs,q))*firm[:,None])
        for c in range(3): j=np.zeros((len(s.where),3*K)); j[:,c*K:(c+1)*K]=s.E[c]; put(s.E[c]@m[:,c],j)
        put(s.calm@z[a:],s.calm); put(np.array([(big-1)/.07]),Jb=np.array([1/.07])); return np.concatenate(R),np.concatenate(J)
    def solve(s,turns=40):
        z=np.concatenate([v['w'] for v in s.views]+[[1.],np.zeros(3*s.K)]); r,J=s.misses(z); hold=1e-3
        for k in range(turns):
            A=J.T@J; b=J.T@r; d=np.diag(A).copy()+1e-9; better=False
            for _ in range(8):
                y=z-np.linalg.solve(A+np.diag(hold*d),b); r2,J2=s.misses(y)
                if r2@r2<r@r: better=True; break
                hold*=6
            if not better: break
            gain=1-(r2@r2)/(r@r); z,r,J=y,r2,J2; hold=max(1e-7,hold/5)
            if gain<1e-5: break
        s.z=z; s.J=J; s.m=z[s.first:].reshape(3,s.K).T; s.big=float(z[s.first-1]); s.turns=k+1; return s
    def doubt(s,q):
        """How unsure the place of each point is, in mm to the side, back and up: what the
        pictures leave open, and what no place nearby says anything about."""
        C=np.linalg.inv(s.J.T@s.J+1e-9*np.eye(s.size))[s.first:,s.first:]; f=s.feel(q); k=F.near(q,s.where); rest=np.maximum(0,sum(h*h for h,_ in F.BROAD)-(np.linalg.solve(s.half,k.T)**2).sum(0)); K=s.K
        return np.stack([np.sqrt(np.einsum('ij,jk,ik->i',f[1+c],C[c*K:(c+1)*K,c*K:(c+1)*K],f[1+c])+rest) for c in range(3)],1)
    def report(s,i,z0=None):
        """How far off each mark and line of a view is, before and after, in mm."""
        v=s.views[i]; w=s.z[7*i:7*i+7]; lid=(v['P']-v['ball'])*v['lid'][:,None]; far=lambda p,w:np.hypot(*(project(p,w)[0]-v['T']).T)/w[3]; out=dict(w=w,names=v['names'],E0=far(v['P']-v['look'][:,None]*(11+s.round)*turned(v['w0'][:3])[1],v['w0']),E=far(s.moved(v['F'],s.m)+lid*(s.big-1)-v['look'][:,None]*(11+s.round)*s.big*turned(w[:3])[1],w))
        def line(key,w,m):
            if key=='profile': g=project(s.moved(s.front,m),w)[0]; o=np.argsort(g[:,1]); t=np.array(v['profile'],float); return (np.interp(t[:,1],g[o,1],g[o,0])-t[:,0])/w[3]
            g=project(s.moved(s.rim,m),w)[0]; c,along,o=v['edge']; return ((g@o.T)-(c*o).sum(1)-.045*((g@along.T)-(c*along).sum(1))**2).max(0)/w[3]
        for key in ('profile','edge'):
            if key in v: out[key]=(line(key,v['w0'],0*s.m),line(key,w,s.m))
        return out
def unseen(d,M,want,C,i):
    """Fits without view i, then only points its camera at the finished head. What is off
    there is off in depth too: this view had no say in the shape."""
    s=Face(d,M,dict(want,views=[v for k,v in enumerate(want['views']) if k!=i]),C).solve(); t=Face(d,M,dict(want,views=[want['views'][i]]),C); w=t.views[0]['w'].copy(); p=s.moved(s.feel(t.views[0]['P']),s.m)+(t.views[0]['P']-t.views[0]['ball'])*t.views[0]['lid'][:,None]*(s.big-1); v=t.views[0]; p=p-v['look'][:,None]*(11+s.round)*s.big*turned(w[:3])[1]
    w=least_squares(lambda w:((project(p,w)[0]-v['T'])*v['sure_'][:,None]/w[3]).ravel(),w,x_scale=[1,1,1,w[3],100*w[3],100*w[3],1],loss='soft_l1',f_scale=2,bounds=([-3,-.8,-.8,w[3]/2,-1e5,-1e5,-.4],[3,.8,.8,w[3]*2,1e5,1e5,.4])).x
    before=np.hypot(*(project(v['P'],v['w0'])[0]-v['T']).T)/v['w0'][3]; after=np.hypot(*(project(p,w)[0]-v['T']).T)/w[3]; return v['names'],before,after
if __name__=='__main__':
    a=sys.argv[1:]; source,sex,marks,look=a[:4]; d=F.load(source,sex); M=F.MALE if sex=='male' else F.FEMALE; dz=M['eye']-F.MALE['eye']; want=json.load(open(marks,encoding='utf8')); C=np.array([0,-60,M['eye']-20.])
    for k in ('p3','p2'): d[k]=F.pull(d[k],F.UNEVEN,dz)
    for s in 'LR': d['eye'+s]=F.pull(d['eye'+s][None],F.UNEVEN,dz)[0]
    if '--check' in a:
        # Each view in turn is left out of the fit and only looked at afterwards.
        for i in range(len(want['views'])): names,b,e=unseen(d,M,want,C,i); print('view %d, never seen by the fit: middle %.1f mm off with the base head, %.1f with the fitted one, worst %s %.1f'%(i,np.median(b),np.median(e),names[int(np.argmax(e))],e.max()))
        sys.exit()
    f=Face(d,M,want,C).solve(); print('found in %d steps'%f.turns)
    for i in range(f.n):
        g=f.report(i); w=g['w']; print('head turned %.0f, nods %.0f, leans %.0f degrees, %.2f pixels for a millimetre, seen from %.1f m'%(*np.degrees(w[:3]),w[3],FAR*math.exp(w[6])/1000))
        for k,b,e in zip(g['names'],g['E0'],g['E']): print('  %-12s %5.1f mm off before, %4.1f after'%(k,b,e))
        print('middle %.1f mm before, %.1f after'%(np.median(g['E0']),np.median(g['E'])))
        for key,word in (('profile','line of the profile'),('edge','outline of chin and jaw')):
            if key in g: print('%s: %.1f mm off before, %.1f after, at most %.1f'%(word,np.abs(g[key][0]).mean(),np.abs(g[key][1]).mean(),np.abs(g[key][1]).max()))
    print('eyes %.2f times as large'%f.big); print('places moved in mm, to the side, back, up:',{k:(b*[1,f.deep,1]).round(1).tolist() for k,b in zip(f.names,f.m)})
    q=f.skin[(f.skin[:,2]>M['eye']-125)&(f.skin[:,2]<M['eye']+60)&(f.skin[:,1]<-20)][::60]; u=f.doubt(q); far=np.linalg.norm(u,axis=1); print('measured to 1.5 mm: %.0f%% of the face. Guessed, more than 3 mm open: %.0f%%. In depth alone %.1f mm in the middle'%(100*(far<1.5).mean(),100*(far>3).mean(),np.median(u[:,1])))
    L=json.load(open(look,encoding='utf8')); L.pop('face',None); L.pop('view',None); weight=np.stack([f.W[c]@f.m[:,c] for c in range(3)],1); L['warp']=dict(at=f.where.round(2).tolist(),weight=weight.round(6).tolist()); L['places']={k:(np.array(p)+m).round(2).tolist() for k,p,m in zip(f.names,[f.where[[i for i,n in enumerate(f.who) if n==j][0]] for j in range(f.K)],f.m*[1,f.deep,1])}; L['eye_size']=round(f.big,3); L['ball']=float(want.get('ball',1.)); L['lids']=0
    L['views']=[dict(turn=np.degrees(f.z[7*i:7*i+3]).round(2).tolist(),scale=round(float(f.z[7*i+3]),4),middle=f.z[7*i+4:7*i+6].round(2).tolist(),far=round(FAR*math.exp(f.z[7*i+6]),1),about=C0.round(2).tolist()) for i in range(f.n)]; json.dump(L,open(look,'w',encoding='utf8'),indent=1)

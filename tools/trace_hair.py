"""Turns locks of hair that were drawn over pictures into lines in space.

    python tools/trace_hair.py PERSON.glb LOOK.json LOCKS.json

A lock is drawn from its root to its tip, as a few points on a picture. "lift" says how far it
stands off the head on the way, in millimetres, from the root to the tip. "share" below 1
makes a thin lock that takes only a few of the hairs beside it. "deep" moves it away
from the camera on its way, for hair that hangs behind an ear. The cameras are the
ones that fit_face.py found, so the same lock looks right from its own side and lies on the
head seen from every other one. The lines go into LOOK.json as "locks"; film_person.py hands
them on, and the cut "drawn" lets every hair follow the locks around its root.
Everything happens on this computer.
"""
import json,math,os,sys
import numpy as np
from scipy.spatial import cKDTree
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from trace_skin import skin
from fit_face import turned
def smooth(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
class Head:
    """How far a place is from the head, as hair lies on it: the skull above, and below the ears
    a smooth fall from the widest place, because hair does not follow the neck."""
    def __init__(s,S):
        p=S['POSITION']*1000; q=np.c_[p[:,0],-p[:,2],p[:,1]]; scalp=S['_REGION1'][:,0]/255*(S['_REGION1'][:,3]<5); s.roots=q[scalp>.35]; lo,hi=s.roots.min(0),s.roots.max(0); s.mid=np.array([0,(lo[1]+hi[1])/2,hi[2]-92.]); own=q[scalp>.15]; v=own-s.mid; r=np.linalg.norm(v,axis=1); face=q[(q[:,2]>s.mid[2]-25)&(scalp<=.15)&(np.abs(q[:,0])<62)]; w=face-s.mid; d=np.linalg.norm(w,axis=1); w,d=w[d>70],d[d>70]
        s.tree=cKDTree(np.r_[v/r[:,None],w/d[:,None]]); s.r=np.r_[r,d]; s.low=s.mid[2]-28; n=S['NORMAL']; near=(q[:,2]>s.mid[2]-190); s.skin=q[near]; s.out=np.c_[n[:,0],-n[:,2],n[:,1]][near]; s.face=cKDTree(s.skin)
    def skull(s,v):
        u=v/np.maximum(1e-9,np.linalg.norm(v,axis=-1,keepdims=True)); d,i=s.tree.query(u,k=24); w=np.exp(-(d/.11)**2)+1e-6; return (s.r[i]*w).sum(-1)/w.sum(-1)
    def __call__(s,q):
        q=np.atleast_2d(q); v=q-s.mid; up=q[:,2]>=s.low; out=np.linalg.norm(v,axis=1)-s.skull(v); h=np.hypot(v[:,0],v[:,1]); flat=np.c_[v[:,0],v[:,1],np.full(len(v),s.low-s.mid[2])]; flat[:,:2]*=(70/np.maximum(h,1e-6))[:,None]
        for _ in range(3): R=s.skull(flat); k=np.sqrt(np.maximum(R**2-(s.low-s.mid[2])**2,1)); flat[:,:2]*=(k/np.maximum(1e-6,np.hypot(flat[:,0],flat[:,1])))[:,None]
        R=np.hypot(flat[:,0],flat[:,1])*(1-.17*smooth(0,110,s.low-q[:,2])); hair=np.where(up,out,h-R)
        # In front of the ears a lock lies on the real face.
        d,i=s.face.query(q,k=5); true=(((q[:,None]-s.skin[i])*s.out[i]).sum(-1)).mean(1); true=np.where(np.abs(true)<d.min(1)*.3,np.sign(true)*d.min(1),true); way=np.degrees(np.arctan2(np.abs(v[:,0]),-v[:,1])); w=smooth(88,66,way)*smooth(s.mid[2]+45,s.mid[2]+15,q[:,2]); return hair*(1-w)+true*w
def outline(picture,views,roots,mid):
    """How far the mass of the hair reaches to her right, to her left, to the front and to the
    back at each height, measured on a front and two side pictures. Loose ends do not count: they
    are locks. Hair is dark and no bluer than it is red, so a navy coat below it is not taken for
    hair. In metres, y up, from the top down."""
    from PIL import Image
    from scipy import ndimage as I
    im=np.asarray(Image.open(picture).convert('RGB')).astype(float); light=im@[.3,.6,.1]; hair=(light<118)&(im[...,0]>=im[...,2]-3); hair=I.binary_closing(hair,iterations=5); r=9; yy,xx=np.mgrid[-r:r+1,-r:r+1]; hair=I.binary_opening(hair,xx**2+yy**2<=r*r)
    def seen(q,w):
        d=(q-np.array(w['about']))@turned(np.radians(w['turn'])).T; near=1/(1+d[:,1]/w['far']); return np.c_[w['middle'][0]+w['scale']*d[:,0]*near,w['middle'][1]-w['scale']*d[:,2]*near]
    high=np.arange(mid[2]+150,mid[2]-235,-5.); far=np.arange(0,190,1.); out=[]
    def reach(w,to,at):
        got=[]
        for z in high:
            q=np.array([mid[0],mid[1],z])+far[:,None]*np.array([*to,0.]); px=np.round(seen(q,w)).astype(int); ok=(px[:,0]>=0)&(px[:,1]>=0)&(px[:,0]<im.shape[1])&(px[:,1]<im.shape[0]); on=np.zeros(len(q),bool); on[ok]=hair[px[ok,1],px[ok,0]]; got.append(far[on].max() if on.any() else 0.)
        return np.array(got)
    def top(w):
        # The highest hair straight above the middle of the head.
        q=np.array([*mid[:2],0.])+np.arange(mid[2]+60,mid[2]+190)[:,None]*np.array([0,0,1.]); px=np.clip(np.round(seen(q,w)).astype(int),0,[im.shape[1]-1,im.shape[0]-1]); on=hair[px[:,1],px[:,0]]; return q[on,2].max()-mid[2]
    front,left,right=views[0],views[1],views[2]; R,Lf=reach(front,(-1,0),0),reach(front,(1,0),0); tall=(top(left)+top(right))/2; seen_tall=top(front)
    # From the front one looks up or down on the crown a little. The sides say how high it is.
    squeeze=mid[2]+50+(high-mid[2]-50)*np.where(high>mid[2]+50,(seen_tall-50)/(tall-50),1.); R,Lf=(np.interp(-squeeze,-high,v) for v in (R,Lf))
    F=np.maximum(reach(left,(0,-1),0),reach(right,(0,-1),0)); B=np.minimum(reach(left,(0,1),0),reach(right,(0,1),0))
    def even(v):
        # A row without hair takes the row next to it, and the line is smooth.
        v=v.copy(); i=np.arange(len(v)); ok=v>8; v=np.interp(i,i[ok],v[ok]) if ok.any() else v; top=np.argmax(ok); v[:top]=0; return I.gaussian_filter1d(I.median_filter(v,3),1.)
    return dict(top=round(float(mid[2]+tall)/1000,4),y=[round(float(z)/1000,4) for z in high],**{k:[round(float(x)/1000,4) for x in even(v)] for k,v in dict(right=R,left=Lf,front=F,back=B).items()}),hair
def seen_from(w):
    """The way from the head to the camera of a picture, y up. Hair is read only where the head faces it."""
    d=np.array([0,-1.,0])@turned(np.radians(w['turn'])); return [round(float(v),4) for v in (d[0],d[2],-d[1])]
def main(a):
    glb,look,locks=a[:3]; L=json.load(open(look,encoding='utf8')); K=json.load(open(locks,encoding='utf8')); H=Head(skin(glb)); out=[]; t=np.arange(-190,200,1.5)
    for V in K['views']:
        w=L['views'][V['view']]; R=turned(np.radians(w['turn'])); C=np.array(w['about']); o,z=np.array(V.get('origin',[0,0]),float),float(V.get('zoom',1))
        for k in V['locks']:
            p=np.array(k['p'],float)/z+o; d=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]; d/=d[-1]; n=28; x=np.linspace(0,1,n); from scipy.interpolate import PchipInterpolator as I; p=np.stack([I(d,p[:,i])(x) for i in (0,1)],1); lift=np.interp(x,np.linspace(0,1,len(k['lift'])),k['lift']); q=[]
            depth=[]
            for (px,py),l in zip(p,lift):
                g=1+t/w['far']; D=np.stack([(px-w['middle'][0])/w['scale']*g,t,-(py-w['middle'][1])/w['scale']*g],1); P=C+D@R; f=H(P)-l; i=np.nonzero((f[:-1]>0)&(f[1:]<=0))[0]
                if len(i): j=i[0]; u=f[j]/(f[j]-f[j+1]); depth.append(t[j]+u*1.5)
                else: depth.append(t[np.argmin(f)])
            # Seen from the front nobody can tell how far back a lock hangs. "deep" says it, in millimetres.
            depth=np.array(depth)+k.get('deep',0)*smooth(.03,.38,x)
            # The depth changes evenly along a lock.
            from scipy.ndimage import gaussian_filter1d as G; depth=G(np.array(depth),2.2,mode='nearest')
            for (px,py),u in zip(p,depth): g=1+u/w['far']; q.append(C+np.array([(px-w['middle'][0])/w['scale']*g,u,-(py-w['middle'][1])/w['scale']*g])@R)
            q=np.array(q); r=H.roots[np.argmin(((H.roots-q[0])**2).sum(1)-0*q[0,2])]; gap=np.linalg.norm(r-q[0])
            # A lock that comes out from under others grows from the nearest place on the scalp.
            if gap>2: e=np.exp(-x*(9 if gap<14 else 6))[:,None]; q=q+(r-q[0])*e
            out.append(np.round(np.c_[q[:,0],q[:,2],-q[:,1]]/1000,5).ravel().tolist())
    if K.get('picture'): L['hair_outline'],_=outline(os.path.join(os.path.dirname(os.path.abspath(locks)),K['picture']),L['views'],H.roots,H.mid)
    L['locks']=out; L['lock_share']=[float(k.get('share',1)) for V in K['views'] for k in V['locks']]; L['lock_from']=[seen_from(L['views'][V['view']]) for V in K['views'] for _ in V['locks']]; json.dump(L,open(look,'w',encoding='utf8'),indent=1); far=[H(np.c_[np.array(l)[0::3],-np.array(l)[2::3],np.array(l)[1::3]]*1000) for l in out]; print(len(out),'locks, they stand off the head by',round(float(np.median([f.max() for f in far])),1),'mm in the middle, most',round(float(max(f.max() for f in far)),1))
if __name__=='__main__': main(sys.argv[1:])

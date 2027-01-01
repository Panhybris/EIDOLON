"""Fits the face of a film person to marks on a picture.

    python tools/fit_face.py film/people female MARKS.json LOOK.json

MARKS.json names places on a picture of the face, in pixels from the upper left: the
corners of the eyes and the mouth, the wings and the tip of the nose, brows, lips, chin
and the edge of the jaw. The program finds how the head is turned and how large it is,
then the smallest pulls that bring the same places of the base head onto the marks, alike
on both sides. It writes them as "face" into LOOK.json for film_person.py --look. One
picture says nothing about depth, so the pulls go across the view, not along it.
Everything happens on this computer.
"""
import json,math,sys,os
import numpy as np
from scipy.optimize import least_squares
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
        a=M['lips_top'][-1]; out['mouth_'+s]=skin(k*a[0],a[1]); b=M['brow']; out['brow_in_'+s]=skin(k*b[0][0],b[0][1]); out['brow_top_'+s]=skin(k*b[3][0],b[3][1]); out['brow_out_'+s]=skin(k*b[-1][0],b[-1][1])
        w=M['wing']; out['wing_'+s]=skin(k*(w[0]+2.),w[2])
    out['lip_top']=skin(0,M['lips_top'][0][1]); out['lip_low']=skin(0,M['lips_low'][0][1]); out['mouth']=skin(0,.5*(M['lips_top'][-1][1]+M['lips_low'][-1][1]))
    mid=np.abs(v[:,0])<1.5; nose=v[mid&(np.abs(v[:,2]-M['nose'][2])<14)]; out['tip']=nose[np.argmin(nose[:,1])]; out['base']=skin(0,M['lips_top'][0][1]+14)
    # The lowest place of the chin, before the skin turns back to the throat.
    c=M['chin']; chin=v[mid&(v[:,1]<c[1]+16)&(v[:,2]<c[2]+4)&(v[:,2]>c[2]-40)]; out['chin']=chin[np.argmin(chin[:,2])]
    return out,v
def turned(w):
    yaw,pitch,roll=w; a,b,c=math.cos(yaw),math.sin(yaw),0; Y=np.array([[a,-b,0],[b,a,0],[0,0,1]]); c,s=math.cos(pitch),math.sin(pitch); X=np.array([[1,0,0],[0,c,-s],[0,s,c]]); c,s=math.cos(roll),math.sin(roll); Z=np.array([[c,0,s],[0,1,0],[-s,0,c]]); return Z@X@Y
def seen(p,w):
    """Where places land on the picture: turned, then from far away. Right and down."""
    R=turned(w[:3]); q=(p-C0)@R.T; near=1/(1+q[:,1]/w[6]) if len(w)>6 else 1; return np.stack([w[4]+w[3]*q[:,0]*near,w[5]-w[3]*q[:,2]*near],1)
if __name__=='__main__':
    source,sex,marks,look=sys.argv[1:5]; d=F.load(source,sex); M=F.MALE if sex=='male' else F.FEMALE; dz=M['eye']-F.MALE['eye']
    for k in ('p3','p2'): d[k]=F.pull(d[k],F.UNEVEN,dz)
    for s in 'LR': d['eye'+s]=F.pull(d['eye'+s][None],F.UNEVEN,dz)[0]
    at,skin=places(d,M); C0=np.array([0,-60,M['eye']-20.]); want=json.load(open(marks,encoding='utf8')); names=[k for k in want['marks'] if k in at]; P=np.array([at[k] for k in names]); T=np.array([want['marks'][k] for k in names],float)
    sure=np.array([want.get('sure',{}).get(k,1.) for k in names])
    # First only the turn of the head, from the places that differ least between people.
    def miss(w): return ((seen(P,np.r_[w,700.])-T)*sure[:,None]/w[3]).ravel()
    best=min((least_squares(miss,[y,x,r,(T.max(0)-T.min(0)).max()/110,*T.mean(0)],loss='soft_l1',f_scale=3) for y in (-.6,-.3,0,.3,.6) for x in (-.2,.1) for r in (-.1,.1)),key=lambda r:r.cost); w=best.x
    # Then pulls: one for each place, the same on both sides, as small as they can be.
    pair=sorted({k[:-2] if k[-2:] in ('_L','_R') else k for k in names}); own=[k+'_L' if k+'_L' in at else k for k in pair]; A=np.array([at[k] for k in own]); reach=np.array([want.get('reach',{}).get(k,18.) for k in pair])
    def pulls(x): m=x.reshape(-1,2); return np.c_[np.where([k in pair and k+'_L' not in at for k in pair],0,m[:,0]),np.zeros(len(m)),m[:,1]]
    def moved(q,x):
        v=pulls(x); out=q.copy()
        for a,b,r,k in zip(A,v,reach,pair):
            for side in ((1,-1) if k+'_L' in at else (1,)):
                out=out+np.exp(-(((q-a*[side,1,1])/r)**2).sum(1))[:,None]*(b*[side,1,1])
        return out
    # Lids lie on the ball of the eye. They follow it and hardly move on their own.
    stiff=np.repeat([want.get('stiff',{}).get(k,1.5 if k in ('eye_in','eye_out') else want.get('stiff_all',.5)) for k in pair],2)
    def all_(z): w,x=z[:6],z[6:]; return np.r_[((seen(moved(P,x),np.r_[w,700.])-T)*sure[:,None]/w[3]).ravel(),stiff*x]
    z=least_squares(all_,np.r_[w,np.zeros(2*len(pair))]).x; w,x=z[:6],z[6:]; v=pulls(x); E=seen(moved(P,x),np.r_[w,700.])-T; E0=seen(P,np.r_[w,700.])-T
    print('head turned %.0f, nods %.0f, leans %.0f degrees, %.2f pixels for a millimetre'%(*np.degrees(w[:3]),w[3]))
    for k,a,b in zip(names,E0,E): print('  %-12s %5.1f mm off before, %4.1f after'%(k,np.hypot(*a)/w[3],np.hypot(*b)/w[3]))
    print('middle %.1f mm before, %.1f after'%(np.median(np.hypot(*E0.T))/w[3],np.median(np.hypot(*E.T))/w[3])); print({k:b.round(1).tolist() for k,b in zip(pair,v)})
    # The edge of the face against what is behind it. Pulls along the jaw move it there.
    edge=np.array(want.get('edge',[]),float); more=want.get('more',[])
    if len(edge):
        side=want.get('edge_side',-1); grip=np.array([[56,-78,M['eye']-22],[54,-76,M['eye']-52],[47,-82,M['eye']-78],[32,-104,M['eye']-100]],float); wide=24.
        face=skin[(skin[:,2]>M['eye']-130)&(skin[:,2]<M['eye']+10)&(skin[:,1]<-20)]
        def line(y):
            q=moved(face,x)
            for a,b,c in more: a,b=np.array(a,float),np.array(b,float); q=q+sum(np.exp(-(((q-a*[k,1,1])/np.array(c,float))**2).sum(1))[:,None]*(b*[k,1,1]) for k in ((1,-1) if a[0]>0 else (1,)))
            for a,b in zip(grip,y): q=q+sum(np.exp(-(((q-a*[k,1,1])/wide)**2).sum(1))[:,None]*np.array([k*b,0,0]) for k in (1,-1))
            g=seen(q,np.r_[w,700.]); out=[]
            for ex,ey in edge: k=np.abs(g[:,1]-ey)<4; out.append((g[k,0].min() if side<0 else g[k,0].max())-ex)
            return np.array(out)/w[3]
        y=least_squares(lambda y:np.r_[line(y),want.get('stiff_edge',.35)*y],np.zeros(len(grip)),diff_step=.05,x_scale=3.).x; print('edge of the face, mm off: before',line(0*y).round(1),'after',line(y).round(1),'pulls',y.round(1)); more=more+[[a.tolist(),[round(float(b),2),0,0],[wide]*3] for a,b in zip(grip,y)]
    L=json.load(open(look,encoding='utf8')); L['face']=[[a.round(1).tolist(),b.round(2).tolist(),[float(r)]*3] for a,b,r in zip(A,v,reach)]+more; L['view']=dict(turn=np.degrees(w[:3]).round(1).tolist(),scale=round(float(w[3]),3),middle=w[4:6].round(1).tolist()); json.dump(L,open(look,'w',encoding='utf8'),indent=1)

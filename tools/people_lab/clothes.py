"""Settled clothes from four sides, and how deep they lie in the body.

    python tools/people_lab/clothes.py female|male [OUT.png] [--start] [--fine .95]

--start shows the clothes as they are sewn, before they fall. Only head, arms and
hands of the body are drawn: people are never shown undressed.
"""
import os,sys
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0,ROOT+'/tools')
BODIES=ROOT+'/film/people'; OUT=ROOT+'/film/out/people/'; os.makedirs(OUT,exist_ok=True)
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from raster import raster
import film_person as P
from film_person import load,gl,sets_at,tri,cut
a=sys.argv[1:]; sex=a[0]; out=a[1] if len(a)>1 and a[1][:2]!='--' else OUT+'clothes_'+sex+'.png'; fine=float(a[a.index('--fine')+1]) if '--fine' in a else .95
d=load(BODIES,sex); start='--start' in a
if start: P.settle=lambda *_:None
joints,base,under,parts=P.dressed(d,sex,fine,None,None if start else BODIES+'/drape_%s.npy'%sex)
p=d['p2']; q=d['lv2'].reshape(-1,4); own=sets_at(d,2); bare=np.isin(own,(17,22,7,8,2,3,4,5,9,10,11,12)+tuple(range(64,104)))
used,t=cut(p,tri(q),np.repeat(bare,2)); v=p[used]; n=np.zeros_like(v); c=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]])
for k in range(3): n[:,k]=sum(np.bincount(t[:,j],c[:,k],len(v)) for j in range(3))
n/=np.maximum(1e-12,np.linalg.norm(n,axis=1,keepdims=True)); V=[gl(v)]; N=[gl(n)]; T=[t]; C=[np.tile([.72,.56,.48],(len(v),1))]; o=len(v)
for x in parts: V.append(gl(x['p'])); N.append(gl(x['n'])); T.append(x['t']+o); o+=len(x['p']); C.append(np.tile([.26,.34,.52] if x['name']=='Jeans' else [.62,.62,.60],(len(x['p']),1)))
V,N,T,C=np.concatenate(V),np.concatenate(N),np.concatenate(T).astype('i8'),np.concatenate(C); pp=520.; box=(-.48,.48,-.02,1.78); W=int((box[1]-box[0])*pp); H=int((box[3]-box[2])*pp); ims=[]
for deg in (0,40,90,180):
    r=np.radians(deg); R=np.array([[np.cos(r),0,-np.sin(r)],[0,1,0],[np.sin(r),0,np.cos(r)]]); X=V@R.T; M=N@R.T; L=np.array([-.55,.55,.63]); L/=np.linalg.norm(L)
    M=np.where(M[:,2:]<0,-M,M); s=(np.clip(M@L,0,1)*.9+.07+.12*np.clip(M@np.array([.9,.1,.3]),0,1))[:,None]
    ims.append(Image.fromarray((np.clip(raster(T,X[:,0],X[:,1],-X[:,2],C*s,box[0],box[3],pp,W,H),0,1)**(1/2.2)*255).astype('u1')))
w=Image.new('RGB',(W*len(ims),H))
for k,i in enumerate(ims): w.paste(i,(k*W,0))
w.save(out); print(out,w.size)
# How deep: the signed distance to the nearest piece of the body under the clothes.
U=under['points']; u=under['t']; n=np.cross(U[u[:,1]]-U[u[:,0]],U[u[:,2]]-U[u[:,0]]); m=n/np.maximum(1e-12,np.linalg.norm(n,axis=1,keepdims=True)); mid=U[u].mean(1); near=cKDTree(mid)
for g in [x for x in parts if 'net' in x]:
    x=g['net'].x; _,i=near.query(x,6); s=((x[:,None]-mid[i])*m[i]).sum(2); s=s[np.arange(len(x)),np.abs(s).argmin(1)]; print(g['name'],len(x),'points,',(s<-.002).sum(),'more than 2 mm in the body, deepest %.1f mm'%max(0,-1e3*s.min()))

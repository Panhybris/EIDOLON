"""The left shoe from six sides.

    python tools/people_lab/shoes.py female|male [OUT.png]
"""
import os,sys
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0,ROOT+'/tools')
BODIES=ROOT+'/film/people'; OUT=ROOT+'/film/out/people/'; os.makedirs(OUT,exist_ok=True)
import numpy as np, time
from PIL import Image
from raster import raster
from film_person import load,gl
import film_body as B, film_shoes as S
sex=sys.argv[1]; out=sys.argv[2] if len(sys.argv)>2 else OUT+'shoes_'+sex+'.png'; d=load(BODIES,sex); p=gl(d['p2']); t0=time.time(); parts,shells=S.pair(p,B.skeleton(d)); print({k:(len(v['p']),len(v['t'])) for k,v in parts.items()},round(time.time()-t0,2),'s')
col=dict(Shoe=(.8,.79,.76),Sole=(.86,.85,.82),Tab=(.10,.2,.16),Lining=(.7,.66,.6),Tongue=(.78,.77,.74),Lace=(.9,.9,.88)); V=[];N=[];T=[];C=[];o=0
for k,v in parts.items():
    i=v['p'][:,0]>0; keep=i[v['t']].all(1); V.append(v['q']); N.append(v['n']); T.append(v['t'][keep]+o); o+=len(v['q']); m=S.measure(p,d,'L'); C.append(np.tile(col[k],(len(v['q']),1))*(1-.5*np.exp(-(v['seam']/.0006)**2))[:,None])
V=np.concatenate(V); N=np.concatenate(N); T=np.concatenate(T).astype('i8'); C=np.concatenate(C); N=np.stack([N@m['x'],N@m['z'],N[:,1]],1); pp=26.; ims=[]
def shot(R,box):
    P=(V-[1,12,2])@R.T; M=N@R.T; M=np.where(M[:,2:]<0,-M,M); L=np.array([-.45,.65,.6]); L/=np.linalg.norm(L); s=(np.clip(M@L,0,1)*.85+.10+.12*np.clip(M@np.array([.8,.0,.5]),0,1))[:,None]; W=int((box[1]-box[0])*pp); H=int((box[3]-box[2])*pp)
    return Image.fromarray((np.clip(raster(T,P[:,0],P[:,1],-P[:,2],C*s,box[0],box[3],pp,W,H),0,1)**(1/2.2)*255).astype('u1'))
def look(yaw,pitch):
    a,b=np.radians(yaw),np.radians(pitch); f=np.array([np.cos(b)*np.sin(a),np.cos(b)*np.cos(a),np.sin(b)]); r=np.cross(f,[0,0,1.]); r/=-np.linalg.norm(r); u=np.cross(f,r); u=u if u[2]>0 else -u; return np.stack([r,u,f])
b=(-15,15,-9,11); ims=[shot(look(90,8),b),shot(look(35,28),b),shot(look(-90,8),b),shot(look(8,62),(-15,15,-15,15)),shot(look(160,25),b),shot(look(0,12),b)]
w=Image.new('RGB',(sum(i.size[0] for i in ims[:3]),ims[0].size[1]+ims[3].size[1])); x=0
for i in ims[:3]: w.paste(i,(x,0)); x+=i.size[0]
x=0
for i in ims[3:]: w.paste(i,(x,ims[0].size[1])); x+=i.size[0]
w.save(out); print(out,w.size)

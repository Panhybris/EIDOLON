"""The leading hairs of a film at some frames: from the front above, from the side below.

    python tools/people_lab/hair.py FILM.eid FRAME [FRAME ...]

Needs the built renderer, but draws no light, so it takes seconds.
"""
import os,sys
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0,ROOT+'/tools')
BODIES=ROOT+'/film/people'; OUT=ROOT+'/film/out/people/'; os.makedirs(OUT,exist_ok=True)
import re,subprocess
import numpy as np
from PIL import Image,ImageDraw
film,frames=sys.argv[1],[int(x) for x in sys.argv[2:]]; cut=re.search(r'groom\("(\w+)"',open(film,encoding='utf8').read())[1]
count,per={'long':(1500,32),'short':(1100,14)}[cut]; name=OUT+os.path.splitext(os.path.basename(film))[0]
if os.path.exists(name+'.eid3'): os.remove(name+'.eid3')
subprocess.run(['node',ROOT+'/tools/eid.js','studio','bake',film,'--out',name+'.eid3'],check=True,stdout=subprocess.DEVNULL)
os.makedirs(name,exist_ok=True); done=subprocess.run([ROOT+'/film/build/bin/eidolon-film.exe','packet','--in',name+'.eid3','--out',name,'--start','0','--end',str(max(frames)+1),'--hair',name+'.sway'],capture_output=True,text=True); print(done.stdout.strip()[-400:])
a=np.fromfile(name+'.sway','f4').reshape(-1,count,per,3); W,H=300,400; im=Image.new('RGB',(W*len(frames),2*H),(245,245,245)); d=ImageDraw.Draw(im); rs=np.random.RandomState(1); pick=rs.permutation(count)[:500]; col=[tuple(int(v) for v in 30+rs.rand(3)*150) for _ in pick]
top=a[0,...,1].max()+.03; s=H/.62
for k,t in enumerate(frames):
    for r,(u,sg) in enumerate([(0,1),(2,-1)]):
        for i,c in zip(pick,col): p=a[t,i]; d.line(list(zip((W*k+W/2+sg*p[:,u]*s).tolist(),(r*H+(top-p[:,1])*s).tolist())),fill=c)
    d.text((W*k+6,4),'frame %d'%t,fill=(0,0,0))
im.save(name+'_hair.png'); long=np.linalg.norm(np.diff(a,axis=2),axis=3); print(name+'_hair.png',im.size,'; pieces of a hair change length by at most %.3f%%'%(100*np.abs(long/np.maximum(1e-9,long[0])-1).max()))

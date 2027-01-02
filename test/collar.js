'use strict';
// A collar that is folded at the back while its points stand out, each as far as it is told.
// Needs Python with numpy and scipy, as the other tools for people do.
const {spawnSync}=require('node:child_process'),path=require('node:path');
const code=String.raw`
import sys; sys.path.insert(0,'tools')
import numpy as np, film_clothes as C
t=np.linspace(0,2*np.pi,80); ring=np.stack([.07*np.sin(.25+t*.92),1.40+0*t,.07*np.cos(.25+t*.92)],1); out=C.unit(ring-[0,1.4,0]); S=40.
def made(**k):
    g=C.Garment('Coat',1.,dict(weight=.5,warp=460,weft=400,shear=90,bend=1e-4,rub=.5,lift=.008),.003,(.02,.003),(.1,.1,.1,.9))
    g.piece('body',[('neck',C.line((0,0),(S,0))),('a',C.line((S,0),(S,8))),('hem',C.line((S,8),(0,8))),('b',C.line((0,8),(0,0)))],lambda p:(np.stack([np.interp(p[:,0],np.linspace(0,S,80),ring[:,c]) for c in range(3)],1)-np.array([0,1,0])*p[:,1:]/100,np.stack([np.interp(p[:,0],np.linspace(0,S,80),out[:,c]) for c in range(3)],1)),free=('a','b','hem'))
    C.collar(g,[('-neck',S)],ring,out,3.,7.,(1.4,8.6),5,('a','b','hem'),dict(g.fabric),**k); g.sew(); g.canvas=bool(np.any(k.get('points',0))); g.firm=True; return g
def leaf(g,x):
    "How high the free edge of the leaf lies above the crease, left end, back and right end, in cm."
    i=g.names.index('leaf'); p=g.flat[i]*100; y=x[g.point[g.start[i]:g.start[i+1]]][:,1]; far=p[:,1]>5.5; near=p[:,1]<.6
    return [100*(y[far&w].mean()-y[near&w].mean()) for w in (p[:,0]<3,np.abs(p[:,0]-S/2)<3,p[:,0]>S-3)]
plain,both=made(),made(points=[0,.85]); say=lambda n,v:print(n,' '.join('%.1f'%a for a in v))
a,b=leaf(plain,plain.x),leaf(both,both.x); say('folded: left, back, right',a); say('right point out: left, back, right',b)
assert max(a)<-4,'A plain collar is not folded'
assert b[0]<-4 and b[1]<-4 and b[2]>-.5,'Only the right point should stand out'
# Cloth that has sunk: the canvas brings back the point and leaves the fold as it hangs.
was=both.x.copy(); i=both.names.index('leaf'); ids=np.unique(both.point[both.start[i]:both.start[i+1]]); both.x=was.copy(); both.x[ids,1]-=.04; sunk=both.x.copy()
C.layers([both],{'Coat':was}); c=leaf(both,both.x); say('after hanging: left, back, right',c)
assert abs(c[2]-b[2])<.5,'The point that stands out has sunk'
q=both.flat[i]*100; mid=both.point[both.start[i]:both.start[i+1]][np.abs(q[:,0]-S/2)<3]; assert np.abs(both.x[mid]-sunk[mid]).max()<1e-9,'The fold at the back is held stiff'
# A second run loads the settled cloth. The strap must still know which part is the collar.
again=made(points=[0,.85]); again.x=both.x.copy(); C.layers([again],None); assert len(again.collar)==len(both.collar) and np.array_equal(again.x,both.x),'Settled cloth is changed again, or its collar is forgotten'
left=both.point[both.start[i]:both.start[i+1]][q[:,0]<S/2]; assert not np.isin(left,both.collar).any(),'A strap would run through the side that is folded'
print('Collar passed.')
`;
const r=spawnSync(process.env.PYTHON||'python',['-c',code],{cwd:path.join(__dirname,'..'),encoding:'utf8'});
if(r.error||/No module named '(numpy|scipy)'/.test(r.stderr)){console.log('Skipped: this needs Python with numpy and scipy.');process.exit(0);}
process.stdout.write(r.stdout);if(r.status){console.error(r.stderr.slice(-900));process.exit(1);}

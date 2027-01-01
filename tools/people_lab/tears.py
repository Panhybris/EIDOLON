"""Does the skin tear between two neighbours? Every point follows the joints with
shares that change softly. A file keeps only the strongest few, and where one joint
takes the place of another, neighbours can suddenly follow different bones.
Prints the largest sudden change that the keeping makes, as a share of one joint.

    python tools/people_lab/tears.py female|male [--first 4]
    python tools/people_lab/tears.py FILE.glb

--first 4 shows what happens when a file simply keeps the first four. For a finished
file it prints the largest sudden change between neighbours less than 12 mm apart."""
import json,os,struct,sys
import numpy as np
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
import film_body as B, film_person as F
def spread(j,w,count):
    full=np.zeros((len(j),count)); np.add.at(full,(np.repeat(np.arange(len(j)),j.shape[1]),j.ravel()),w.ravel()); return full
def tears(sex,keep=B.strongest):
    d=F.load('film/people',sex); joints=B.skeleton(d); names=[j[0] for j in joints]; M=F.MALE if sex=='male' else F.FEMALE
    p=d['p2']; w=F.shoulders(p,B.lift(d,2,B.weights(d,joints)),names,M['eye']-F.MALE['eye']).astype('f8'); w/=w.sum(1,keepdims=True)
    lost=spread(*keep(w),len(names))-w; q=d['lv2'].reshape(-1,4); e=np.unique(np.sort(np.concatenate([q[:,[k,(k+1)%4]] for k in range(4)]),1),axis=0)
    step=np.abs(lost[e[:,0]]-lost[e[:,1]]).sum(1)/2; k=step.argmax(); at=F.gl(p[e[k]].mean(0)[None])[0]
    return dict(sex=sex,step=float(step.max()),over=int((step>.02).sum()),at=[round(float(x),3) for x in at],sum=float(np.abs(keep(w)[1].sum(1)-1).max()))
def finished(path):
    raw=open(path,'rb').read(); n=struct.unpack('<I',raw[12:16])[0]; G=json.loads(raw[20:20+n]); data=raw[28+n:]; count=len(G['skins'][0]['joints']); all_=[]
    def acc(i):
        a=G['accessors'][i]; v=G['bufferViews'][a['bufferView']]; ty={5126:'<f4',5123:'<u2',5121:'u1',5125:'<u4'}[a['componentType']]; c={'SCALAR':1,'VEC3':3,'VEC4':4}[a['type']]
        x=np.frombuffer(data,ty,a['count']*c,v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,c); return x/np.iinfo(ty).max if a.get('normalized') else x
    for p in [p for m in G['meshes'] for p in m['primitives'] if 'JOINTS_0' in p['attributes']]:
        a=p['attributes']; sets=range(sum(k.startswith('JOINTS_') for k in a)); at=acc(a['POSITION']).astype('f8'); t=acc(p['indices']).reshape(-1,3).astype(int)
        w=spread(np.concatenate([acc(a['JOINTS_%d'%k]) for k in sets],1).astype(int),np.concatenate([acc(a['WEIGHTS_%d'%k]) for k in sets],1).astype('f8'),count)
        e=np.unique(np.sort(np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]),1),axis=0); e=e[np.linalg.norm(at[e[:,0]]-at[e[:,1]],axis=1)<.012]; all_.append(np.abs(w[e[:,0]]-w[e[:,1]]).sum(1)/2)
    s=np.concatenate(all_); return dict(file=os.path.basename(path),edges=len(s),step=float(s.max()),over10=int((s>.1).sum()),over20=int((s>.2).sum()))
def first(n):
    def keep(w): j=np.argsort(-w,axis=1)[:,:n]; x=np.take_along_axis(w,j,1); return j,x/x.sum(1,keepdims=True)
    return keep
if __name__=='__main__':
    a=sys.argv[1:]; print(json.dumps(finished(a[0]) if a[0].endswith('.glb') else tears(a[0],first(int(a[a.index('--first')+1])) if '--first' in a else B.strongest)))

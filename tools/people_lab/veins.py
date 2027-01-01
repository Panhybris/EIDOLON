"""Measures the veins of a film person's arms, as one line of JSON.

    python tools/people_lab/veins.py female
"""
import sys,os,json,struct,numpy as np
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'../..')); sys.path.insert(0,os.path.join(ROOT,'tools'))
import film_person as F, film_body as B, film_veins as V
sex=sys.argv[1]; d=F.load(os.path.join(ROOT,'film/people').replace('\\','/'),sex); p=d['p3']; q=d['lv3'].reshape(-1,4); area=F.sets_at(d,3); n=F.normals(p,q); at={k:x for k,_,x in B.skeleton(d)}
out=dict(sex=sex,lift=V.LIFT[sex],pattern=[]); maps=[]
for i,s in enumerate('LR'):
    marks=[v[i] for v in B.FINGERS.values()]; ids=[B.ARM[s],B.FOREARM[s],B.PALM[s]]+[m+j for m in marks for j in range(4)]
    used,f=F.cut(p,q,np.isin(area,ids)); v=p[used]; m=n[used]; hand=at['Hand_'+s]
    palm=sum(np.cross(at[x+'3_'+s]-at[x+'2_'+s],at[x+'2_'+s]-at[x+'1_'+s]) for x in ('Index','Middle','Ring','Little')); ahead=F.unit_(at['Middle1_'+s]-hand); palm=F.unit_(np.cross(F.unit_(at['Little1_'+s]-at['Index1_'+s]),ahead)); palm*=np.sign(palm@(F.unit_(at['Middle3_'+s]-at['Middle1_'+s])-ahead)) or 1
    g=V.veins(v,m,at,s,palm,V.SEED[sex]+i); a=V.Arm(v,m,at,s,palm); w=v-hand; on=w@ahead>.02; back=on&(m@a.up>.5)&(w@ahead<.09); inside=on&(m@a.up<-.5); fore=(a.t>.1)&(a.t<.9)&~on
    edges=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,3]],f[:,[3,0]]]); step=np.abs(g[edges[:,0]]-g[edges[:,1]])
    out[s]=dict(points=len(v),back=round(float((g[back]>.25).mean()),3),palm=round(float(g[inside].max()),3),fore=round(float((g[fore]>.15).mean()),3),full=round(float(g.max()),3),step=round(float(np.percentile(step[step>.01],99)),3),bad=int((~np.isfinite(g)).sum()))
    # The back of both hands as one picture each, to lay over each other.
    x=np.clip((w@ahead)/.1*24,0,23).astype(int); y=np.clip((w@a.across)/.09*24+12,0,23).astype(int); z=np.zeros((24,24)); np.maximum.at(z,(x[back],y[back]),g[back]); maps.append(z); out['pattern'].append([round(float(t),2) for t in z.ravel()])
out['alike']=round(float(np.corrcoef(maps[0].ravel(),maps[1].ravel())[0,1]),3)
# In a finished person only the arms say that they are arms.
path=os.path.join(ROOT,'film/people',dict(female='woman',male='man')[sex]+'.glb')
if os.path.exists(path):
    b=open(path,'rb').read(); k=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+k]); data=b[28+k:]; out['arms']={}
    for g in j['meshes']:
        A=g['primitives'][0]['attributes']
        if not g['name'].startswith('Skin') or '_REGION0' not in A: continue
        r=[]
        for name in ('_REGION0','_REGION1'):
            x=j['accessors'][A[name]]; w=j['bufferViews'][x['bufferView']]; r.append(np.frombuffer(data,'u1',x['count']*4,w.get('byteOffset',0)+x.get('byteOffset',0)).reshape(-1,4)/255)
        out['arms'][g['name']]=[round(float(t),2) for t in (np.minimum(r[0][:,3],r[1][:,1]).min(),np.minimum(r[0][:,3],r[1][:,1]).max(),r[0][:,0].max())]
print(json.dumps(out))

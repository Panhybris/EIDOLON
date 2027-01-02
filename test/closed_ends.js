'use strict';
// Straps, belt loops, buckle pins, laces and the cords of a hood end somewhere. Each end is closed, or one looks into
// a hollow tube. Every one of these parts, and the bracelet, also has all its triangles looking
// outward: a viewer that draws only the front of a triangle shows nothing of a part turned inside out.
// Needs Python with numpy and scipy. A folder as argument tests the tools in it instead.
const path=require('node:path'),{spawnSync}=require('node:child_process'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),tools=process.argv[2]?path.resolve(process.argv[2]):path.join(root,'tools');
const python=process.env.PYTHON||(process.platform==='win32'?'python':'python3');
if(spawnSync(python,['-c','import numpy,scipy']).status!==0){console.log('Skipped: this needs Python with numpy and scipy.');process.exit(0);}
const r=spawnSync(python,['-c',`
import sys,json,math,numpy as np
sys.path.insert(0,sys.argv[1]); import film_fittings as T, film_shoes as S, film_person as P, film_clothes as C
def look(p,t):
    _,w=np.unique(np.round(p,7),axis=0,return_inverse=True); w=w.ravel()[t]; w=w[(w[:,0]!=w[:,1])&(w[:,1]!=w[:,2])&(w[:,0]!=w[:,2])]
    e=np.sort(np.concatenate([w[:,[0,1]],w[:,[1,2]],w[:,[2,0]]]),1); _,many=np.unique(e,axis=0,return_counts=True)
    c=p-p.mean(0); return dict(open=int((many==1).sum()),odd=int((many>2).sum()),volume=float((np.cross(c[t[:,0]],c[t[:,1]])*c[t[:,2]]).sum()/6*1e9))
u=np.linspace(0,1,30); line=np.stack([.15*u,.03*np.sin(3*u),.02*u*u],1); up=np.broadcast_to([0,0,1.],(30,3)); out={}
out['strap']=look(*T.ribbon(line,up,.03,.003)[:2]); out['short strap']=look(*T.ribbon(line[:2],up[:2],.03,.003)[:2]); out['turned strap']=look(*T.ribbon(line[::-1],-up,.03,.003)[:2])
q,t,l=T.ribbon(line,up,.03,.003); assert len(l)==len(q),'every point needs its distance to the stitches'
out['pin']=look(*T.rod(line,.0014)); out['lace']=look(*S.sweep(line*100,up,.62,.13)); out['blunt lace']=look(*S.sweep(line*100,up,.62,.13,ends=False))
import types
for name,l in (('cord down',[(2.6,-1),(3.,-5),(2.7,-11),(3.1,-18)]),('cord up',[(-3.1,-18),(-2.7,-11),(-3.,-5),(-2.6,-1)])): _,q,h,t,e=C.cord(0,l,.21,.9)(types.SimpleNamespace(thick=.001))[0]; out[name]=look(np.c_[q,h],t); assert len(q)==len(h)==len(e)
a=np.linspace(0,2*math.pi,60,endpoint=False); ring=np.stack([.1*np.cos(a),0*a,.1*np.sin(a)],1)
q,t,l=T.ribbon(ring,ring*10,.036,.003,True); out['belt']=look(q,t); assert len(q)==60*len(np.unique(l.reshape(60,-1),axis=0)[0]),'a closed belt has no lids'
b,h=np.meshgrid(a,np.linspace(.8,1.1,300)); arm=np.stack([.35+.028*np.cos(b),h,.022*np.sin(b)],-1).reshape(-1,3)
for s,k in (('L',1),('R',-1)):
    at={'Forearm_'+s:np.array([.35*k,1.1,0]),'Hand_'+s:np.array([.35*k,.88,0])}; part=P.jewels(dict(bracelet=dict(sides=[s])),at,[('Hand_'+s,None,None)],arm*[k,1,1])[0]; p,t,n=part['p'],part['t'],part['n']; f=np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]]); out['bracelet '+s]=dict(look(p,t),against=int(((f*n[t].mean(1)).sum(1)<0).sum()))
print(json.dumps(out))`,tools],{cwd:root,encoding:'utf8'});
assert.equal(r.status,0,r.stderr);const all=JSON.parse(r.stdout);console.log(Object.entries(all).map(([k,v])=>`${k}: ${v.open} open edges, ${v.volume.toFixed(2)} mm3`).join('\n'));
const bad=Object.entries(all).filter(([,v])=>v.open||v.odd||v.volume<=0||v.against>0).map(([k])=>k);
assert.deepEqual(bad,[],'open, or inside out: '+bad.join(', '));
console.log('Closed ends passed.');

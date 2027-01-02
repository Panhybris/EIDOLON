'use strict';
// Boots, and how used a thing is.
// 1. A person's own file decides the colour of the boots. For a long time it was read from a
//    table that had taken the place of the person, and every boot was black.
// 2. A boot stands on a heel, rises over the arch and has a welt that stands out. A low shoe stays as it was.
// 3. How worn leather and wool are reaches the file, and the renderer gets kind and wear apart again.
// 4. An eyelet is metal and no eye.
// Needs Python with NumPy and SciPy. No graphics card.
const {spawnSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),python=process.env.PYTHON||'python',run=(c,a)=>spawnSync(c,a,{cwd:root,encoding:'utf8',timeout:120000,windowsHide:true});
if(run(python,['-c','import numpy,scipy']).status!==0){console.log('Skipped: this needs Python with NumPy and SciPy.');process.exit(0);}
const r=run(python,['-c',`
import sys,json,numpy as np
sys.path.insert(0,'tools'); import film_shoes as S, film_person as P
own=dict(colour=[.3,.05,.02,.5],wear=.7,sole=[.1,.08,.06,.6]); w=P.footwear(own,'female',True); plain=P.footwear({},'female',True); low=P.footwear(own,'female',False)
out=dict(shoe=w['Shoe'],shaft=w['Shaft'],sole=w['Sole'],eyelet=w['Eyelet'],plain=plain['Shoe'],plainSole=plain['Sole'],low=low['Shoe'])
for name,boot in (('low_',False),('boot_',True)):
    pieces,_=S.sneaker(24.4,9.,1.,boot=boot); s=next(x for x in pieces if x[0]=='Sole')[1]; l=next(x for x in pieces if x[0]=='Shoe')[1]; under=lambda a,b:float(s[(s[:,1]>a)&(s[:,1]<b)][:,2].min())
    out[name]=dict(heel=under(2,6),arch=under(8.5,11),ball=under(17,20),welt=float(s[:,0].max()-l[:,0].max()))
print(json.dumps(out))
`]);assert.equal(r.status,0,r.stderr);const o=JSON.parse(r.stdout);
assert.deepEqual(o.shoe,[[.3,.05,.02,.5],4,.7]);assert.deepEqual(o.shaft,o.shoe);assert.deepEqual(o.sole,[[.1,.08,.06,.6],4,.7]);
assert.deepEqual(o.plain,[[.02,.018,.017,.44],4,0]);assert.equal(o.plainSole[1],5,'without a word the sole is rubber');assert.equal(o.low[0][0],.74,'boots say nothing about low shoes');
assert(Math.abs(o.boot_.heel-o.boot_.ball)<.05,'heel and ball stand on the same ground');assert(o.boot_.arch>o.boot_.heel+1,'the sole rises over the arch: '+(o.boot_.arch-o.boot_.heel).toFixed(2)+' cm');assert(o.boot_.welt>.45,'the welt stands out');
assert(Math.abs(o.low_.arch-o.low_.heel)<.05&&o.low_.welt<.35,'a low shoe has a flat sole');
// Kind and wear travel in one number.
const people=fs.readFileSync(path.join(root,'film/src/People.cs'),'utf8'),cloth=fs.readFileSync(path.join(root,'film/shaders/cloth.glsl'),'utf8');
assert(people.includes('p.weave+.45f*p.wear')&&cloth.includes('int kind=int(obj.finish.y+.5);float wear=clamp((obj.finish.y-float(kind))/.45,0.,1.);'));
for(let weave=1;weave<=7;weave++)for(const wear of [0,.01,.4,.75,1]){const y=Math.fround(weave+Math.fround(.45)*wear),kind=Math.trunc(y+.5);assert.equal(kind,weave,'wear '+wear+' makes another cloth of '+weave);assert(Math.abs((y-kind)/.45-wear)<1e-5);}
const eye=/name\.Contains\("eye"\)&&!name\.Contains\("eyelet"\)/;assert(eye.test(people),'eyelets are not drawn as eyes');
console.log(`Boots: the person's own colour and wear, heel under an arch of ${(o.boot_.arch-o.boot_.heel).toFixed(1)} cm, welt ${(10*o.boot_.welt).toFixed(0)} mm out, low shoes as before, 35 mixtures of cloth and wear come apart again.`);

'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const E=require('../src/node');
const root=path.resolve(__dirname,'..'),sources=new Map();
let count=0;
for(const file of ['README.md',...fs.readdirSync(path.join(root,'docs'),{recursive:true}).filter(n=>n.endsWith('.md')).map(n=>'docs/'+n)]){
  const md=fs.readFileSync(path.join(root,file),'utf8');
  for(const m of md.matchAll(/^(?:```|~~~)(?:eid|eidolon)\s*\r?\n([\s\S]*?)^(?:```|~~~)/gm)){
    const src=m[1],name=md.slice(0,m.index).match(/\*\*(\w+\.eid)\*\*\s*$/)?.[1];
    if(name)sources.set(name,src);
    const film={studio:/^film |studio_/.test(src),params:new Map(),used:new Set(),controls:new Map(),edits:[],...(/^photo /m.test(src)&&{photo:{size:()=>[1600,2000]}})};
    const game=E.run(src,{tests:true,film,read:n=>sources.get(n)});
    try{
      for(const i of game.c.tests.keys())game.test(i);
      if(src.includes('fn fall('))assert.deepEqual(game.log,['9','2.02']);
      if(src.includes('use "units"'))assert.deepEqual(game.log,['1','2','3']);
      if(src.includes('math_solve(')){
        const [fit,product,stats,inverse]=game.log.map(JSON.parse);
        assert.ok(Math.abs(fit[0]-2)<1e-10&&Math.abs(fit[1]-3)<1e-10);
        assert.deepEqual(product,[[11]]);assert.equal(stats.mean,6.5);
        assert.deepEqual(inverse,[[1,0],[0,0],[-1,0],[0,0]]);
      }
      if(src.includes('film "Buoy"'))assert.ok(film.edits.some(e=>e.kind==='buoy'));
      if(src.includes('film "Pearl"'))assert.ok(film.edits.some(e=>e.kind==='ball'));
      if(/^photo /m.test(src))assert.ok(film.edits.length>1&&film.edits.every(e=>e.photo));
      if(src.includes('edit "Opening"'))assert.ok(film.edits.some(e=>e.kind==='title'));
      if(src.includes('film_clip('))assert.ok(film.edits.some(e=>e.kind==='audio'));
      count++;
    }finally{game.game.team?.stop();}
  }
}
assert.ok(count>=12);
const schema=require('../tools/schema')(E.standard);
const {signature}=require('../tools/editor');
const reference=fs.readFileSync(path.join(root,'docs/REFERENCE.md'),'utf8');
for(const fn of schema.functions)assert.ok(reference.includes(signature(fn)),fn.name);
console.log(count+' executable documentation blocks and '+schema.functions.length+' host signatures passed.');

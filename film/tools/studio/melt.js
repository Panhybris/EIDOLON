'use strict';
// The door to melt.eid: hands the shapes over and takes the one skin back that they have become.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
let program,kept=new Map();
function kernel(){const text=fs.readFileSync(path.join(__dirname,'melt.eid'),'utf8');if(program?.text!==text){program={text,c:require('../../../src/node').compileKernel(text,['clear','join','peel'])};program.m=new WebAssembly.Module(program.c.wasm);kept=new Map();}
  const x=new WebAssembly.Instance(program.m,{env:{past:()=>{throw Error('These shapes are too large to melt together. Give melt a larger second number');},busy:()=>{}}}).exports;return {x,list:(n,T)=>new T(x.memory.buffer,program.c.arrays[n].a,program.c.arrays[n].n)};}
// A shape is closed when every edge has a triangle on both sides. Corners on the same place count as one.
// An open end, as of a tube that is stuck into a body, gets a lid. Gives null when that does not close it.
function closed({P,T}){
  const at=new Map(),id=new Int32Array(P.length/3);for(let i=0;i<id.length;i++){const k=Math.round(P[3*i]*2e5)+','+Math.round(P[3*i+1]*2e5)+','+Math.round(P[3*i+2]*2e5);let n=at.get(k);if(n===undefined)at.set(k,n=i);id[i]=n;}
  const sides=new Map(),n=id.length;for(let i=0;i<T.length;i+=3){const a=id[T[i]],b=id[T[i+1]],c=id[T[i+2]];if(a===b||b===c||a===c)continue;for(const [p,q] of [[a,b],[b,c],[c,a]]){const k=p<q?p*n+q:q*n+p;sides.set(k,(sides.get(k)||0)+(p<q?1:-1));}}
  const open=[];for(const [k,v] of sides){if(!v)continue;if(Math.abs(v)>1)return null;const p=Math.floor(k/n),q=k%n;open.push(v>0?[p,q]:[q,p]);}if(!open.length)return {P,T};
  // Each rim is a ring of edges. A fan from its middle closes it, turned so that it faces outwards.
  const next=new Map(open);if(next.size!==open.length)return null;const more=[],lids=[],seen=new Set();for(const [from] of open){if(seen.has(from))continue;const ring=[];let i=from;while(i!==undefined&&!seen.has(i)){seen.add(i);ring.push(i);i=next.get(i);}if(i!==from||ring.length<3)return null;const c=n+more.length/3;for(let k=0;k<3;k++)more.push(ring.reduce((s,j)=>s+P[3*j+k],0)/ring.length);ring.forEach((p,k)=>lids.push(ring[(k+1)%ring.length],p,c));}
  return {P:Float32Array.from([...P,...more]),T:Uint32Array.from([...T,...lids])};
}
// pieces: [{P: places, T: triangles}]. round: how wide a crease is filled, in metres. fine: the size of the net, 0 for a fitting one.
function melt(pieces,round,fine=0){
  const hash=crypto.createHash('sha1').update(JSON.stringify([round,fine]));for(const q of pieces){hash.update(new Uint8Array(q.P.buffer,q.P.byteOffset,q.P.byteLength));hash.update(new Uint8Array(q.T.buffer,q.T.byteOffset,q.T.byteLength));}const key=hash.digest('hex');if(program&&kept.has(key))return kept.get(key);
  const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(const q of pieces)for(let i=0;i<q.P.length;i++){const c=i%3;if(q.P[i]<lo[c])lo[c]=q.P[i];if(q.P[i]>hi[c])hi[c]=q.P[i];}
  const {x,list}=kernel(),limit=program.c.arrays.all.n-1,far=hi.map((v,c)=>v-lo[c]);let h=fine||Math.max(...far)/170,n;for(;;){const edge=3*h+round*.3;n=far.map(v=>Math.ceil((v+2*edge)/h)+1);if(n[0]*n[1]*n[2]<=limit)break;if(fine)throw Error('This net is too fine for shapes of that size. Give melt a larger second number');h*=1.08;}
  const edge=3*h+round*.3;list('size',Int32Array).set(n);list('low',Float64Array).set(lo.map(v=>v-edge));list('cell',Float64Array)[0]=h;x.clear();
  // Wide enough that the joining sees both surfaces, and never narrower than the net.
  const reach=Math.max(round,3*h);const point=list('point',Float32Array),side=list('side',Int32Array);
  for(const piece of pieces){const q=closed(piece);if(!q)throw Error('Only closed shapes can be melted together, and one of these has a hole that cannot be closed');if(q.P.length>point.length-3||q.T.length>side.length-3)throw Error('One shape has too many points to be melted');point.set(q.P);side.set(q.T);if(!x.join(q.T.length/3,q.P.length/3,reach,round))throw Error('Only closed shapes can be melted together');}
  if(!x.peel())throw Error('The melted skin has too many points. Give melt a larger second number');const [c,t]=list('many',Int32Array),out={P:list('skin',Float32Array).slice(0,3*c),N:list('facing',Float32Array).slice(0,3*c),T:Uint32Array.from(list('face',Int32Array).subarray(0,3*t)),cell:h};if(kept.size>12)kept.delete(kept.keys().next().value);kept.set(key,out);return out;
}
module.exports={melt};

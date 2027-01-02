'use strict';
// The colour of a head of hair. Wisps of a person's hair may differ in tone and have lighter
// tips, and the shine may be sharper. Who says nothing of it gets exactly the hair of before.
// Both wishes travel in numbers that the renderer knew already, so they have to come apart again.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{colored,pigment}=require('../film/tools/studio/strands');
const folk=fs.readFileSync(path.join(__dirname,'../film/tools/studio/folk.js'),'utf8'),glsl=fs.readFileSync(path.join(__dirname,'../film/shaders/hair.glsl'),'utf8');
// The line of the writer itself, run on invented hair.
const row=/new Float32Array\((\[h\.along[^\]]*(?:\[[^\]]*\])?[^\]]*\])\)/.exec(folk);assert(row,'the writer names its numbers');
const write=h=>new Float32Array(new Function('h','return '+row[1])({pigment:[1,2,3],...h}));
// The same steps as in the shader.
for(const line of ['uint(obj.finish.y*.0625)','floor(obj.tint*.25)','obj.tint-4.*pale','obj.finish.y-16.*float(wisp)'])assert(glsl.includes(line),'the renderer reads '+line);
const read=r=>{const wisp=Math.trunc(Math.fround(r[2]*.0625)),pale=Math.floor(r[3]*.25);return {wisp,scales:r[2]-16*wisp,vary:r[3]-4*pale,tips:pale/64};};
const old=write({});assert.deepEqual([...old].map(x=>+x.toFixed(4)),[.3,.3,2,.25,1,2,3,0],'hair without a wish stays as it was');
assert.deepEqual(read(old),{wisp:0,scales:2,vary:.25,tips:0});
let n=0;for(const wisp of [0,1,12,60])for(const vary of [0,.25,.6,2])for(const tips of [0,.12,.5,.9])for(const scales of [0,2,7.5]){const q=read(write({wisp,vary,tips,scales}));assert.equal(q.wisp,wisp);assert(Math.abs(q.scales-scales)<1e-3&&Math.abs(q.vary-vary)<1e-3&&Math.abs(q.tips-tips)<=1/128,JSON.stringify({wisp,vary,tips,scales,q}));n++;}
// Pigment alone goes from black over gold to copper. A cool red-brown has green and blue equally weak: it must be named.
const red=x=>{const s=Array.isArray(x)?x:pigment(...Object.values(x));return s[2]/s[1];};
for(const melanin of [.3,.5,.8])for(const warm of [0,.3,.6])assert(red({melanin,warm})>1.9,'pigment takes much more blue than green');
assert(red(colored([.006,.0016,.0008]))<1.3);
console.log(`Hair tone: old hair unchanged, ${n} mixtures of wisps, tips and shine come apart again, a cool brown can be named.`);

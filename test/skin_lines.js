'use strict';
// The noise filter of the picture must leave the fine lines of the skin. Draws the back
// of his hand in side light, once with very many rays and no filter, which is as good as
// the truth, and once as films are drawn. Then it counts how much of the true fine
// detail is left. From farther away the lines are smaller than a pixel. There they may
// not turn into white dots on the skin. Needs the film renderer, a graphics card and film/people/man.glb.
// A path to another renderer tests that one instead.
const {spawnSync}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),people=path.join(root,'film/people'),W=320,H=400;
const renderer=process.argv[2]?path.resolve(process.argv[2]):path.join(root,'film/build/bin/eidolon-film'+(process.platform==='win32'?'.exe':''));
if(!fs.existsSync(renderer)||!fs.existsSync(path.join(people,'man.glb'))){console.log('Skipped: this needs the film renderer and film/people/man.glb.');process.exit(0);}
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'eidolon-lines-')),film=path.join(people,`_lines_${process.pid}.eid`),packet=path.join(temp,'hand.eid3');
function light(file) {
  const b=fs.readFileSync(file),parts=[];let w=0,deep=3;
  for(let at=8;at<b.length;){const n=b.readUInt32BE(at),kind=b.toString('latin1',at+4,at+8),d=b.subarray(at+8,at+8+n);if(kind==='IHDR'){w=d.readUInt32BE(0);deep=d[9]===6?4:3;}if(kind==='IDAT')parts.push(d);at+=12+n;}
  const raw=zlib.inflateSync(Buffer.concat(parts)),line=w*deep,h=raw.length/(line+1),out=Buffer.alloc(line*h),y=new Float64Array(w*h),red=new Uint8Array(w*h);
  for(let r=0;r<h;r++)for(let x=0;x<line;x++){const f=raw[r*(line+1)],a=x>=deep?out[r*line+x-deep]:0,u=r?out[(r-1)*line+x]:0,c=x>=deep&&r?out[(r-1)*line+x-deep]:0,q=a+u-c,i=Math.abs(q-a),j=Math.abs(q-u),k=Math.abs(q-c);out[r*line+x]=raw[r*(line+1)+1+x]+[0,a,u,(a+u)>>1,i<=j&&i<=k?a:j<=k?u:c][f];}
  for(let i=0;i<w*h;i++){const [r,g,b_]=[out[deep*i],out[deep*i+1],out[deep*i+2]];y[i]=.2126*r+.7152*g+.0722*b_;red[i]=r>b_*1.25&&r>110?1:0;}
  return {y,red};
}
const blur=(a,k)=>{const t=new Float64Array(W*H),o=new Float64Array(W*H);for(const [from,to,s,n] of [[a,t,1,W],[t,o,W,H]])for(let i=0;i<W*H;i++){const at=s===1?i%W:Math.floor(i/W);let sum=0,c=0;for(let d=-k;d<=k;d++)if(at+d>=0&&at+d<n){sum+=from[i+d*s];c++;}to[i]=sum/c;}return o;};
try {
  fs.writeFileSync(film,`film "hand" 1s at 24 fps size ${W}x${H} {
  sky(#2a2f34, exposure:1.5, bloom:0.02, spp:96, bounces:8)
  lens(0, .72,.88,.34, .215,.835,.07, 105,.573,16)
  paint(#fff1e4, .8, 0, 0, 60)
  box(0,0,0, .30,.30,.01)
  key(0, .95,1.45,-.75, -36.1,-41.9,0)
  actor("man.glb",0,0,0,1.8,0)
  skin(.33,0,.30,0,1)
}
`);
  let r=spawnSync(process.execPath,['tools/eid.js','studio','bake',film,'--out',packet],{cwd:root,encoding:'utf8',windowsHide:true});assert.equal(r.status,0,r.stderr);
  const draw=(name,spp,...more)=>{const to=path.join(temp,name);r=spawnSync(renderer,['packet','--in',packet,'--out',to,'--start','0','--end','24','--picks','12','--size',`${W}x${H}`,'--spp',String(spp),'--bounces','8',...more],{encoding:'utf8',windowsHide:true});assert.equal(r.status,0,r.stderr);return light(path.join(to,'000012.png'));};
  const truth=draw('truth',1536,'--raw'),film_=draw('film',96),fine=a=>{const s=blur(a,0),t=blur(a,3);return s.map((v,i)=>v-t[i]);},a=fine(truth.y),b=fine(film_.y),skin=blur(Float64Array.from(truth.red),7),wide=blur(truth.y,6),edge=blur(truth.y.map((v,i)=>Math.abs(v-wide[i])),4);
  let n=0,aa=0,ab=0,bb=0;for(let i=0;i<W*H;i++)if(skin[i]>.999&&edge[i]<5){n++;aa+=a[i]*a[i];ab+=a[i]*b[i];bb+=b[i]*b[i];}
  assert(n>10000&&Math.sqrt(aa/n)>.5,`the measure is blind: ${n} places, detail ${Math.sqrt(aa/n).toFixed(2)}`);
  const kept=ab/aa,like=ab/Math.sqrt(aa*bb);
  console.log(`The picture keeps ${(100*kept).toFixed(0)}% of the true fine lines of his hand, likeness ${like.toFixed(2)}.`);
  assert(kept>.45&&kept<1.25,`only ${(100*kept).toFixed(0)}% of the fine lines are left`);assert(like>.5,'what is left is not like the truth: '+like.toFixed(2));
  // His head from the side, five metres away, with the lamp behind him.
  fs.writeFileSync(film,`film "far" 1s at 24 fps size ${W}x${H} {
  sky(#3a4048, exposure:1.55, bloom:0, spp:48, bounces:8)
  lens(0, 5,1.62,.10, 0,1.62,.10, 150,5,8)
  paint(#dfe8ff, .8, 0, 0, 7)
  box(0,0,0, .5,1.6,.01)
  key(0, -1.6,2.0,2.1, 0,143,0)
  actor("man.glb",0,0,0,1.8,0)
  skin(.15,0,.25,0,1)
}
`);
  r=spawnSync(process.execPath,['tools/eid.js','studio','bake',film,'--out',packet],{cwd:root,encoding:'utf8',windowsHide:true});assert.equal(r.status,0,r.stderr);
  const far=draw('far',48).y;let dots=0,lit=0;
  for(let i=W+1;i<W*(H-1)-1;i++){if(i%W<1||i%W>W-2)continue;const near=[i-W-1,i-W,i-W+1,i-1,i+1,i+W-1,i+W,i+W+1].map(k=>far[k]).sort((a,b)=>a-b);if(near[4]>60)lit++;if(far[i]-near[6]>12)dots++;}
  console.log(`From five metres: ${dots} single white dots among ${lit} lit places.`);
  assert(lit>3000,'the measure is blind, '+lit+' lit places');assert(dots<12,`${dots} white dots on the skin`);
  console.log('Skin lines passed.');
}catch(e){console.error(e.message);process.exitCode=1;}finally{fs.rmSync(film,{force:true});fs.rmSync(temp,{recursive:true,force:true});}

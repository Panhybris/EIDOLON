'use strict';
// Gaussian splats: file round trip, and pictures against exact blending.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const S=require('../film/tools/studio/splat');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-splat-')),root=path.join(__dirname,'..');
const one=[{at:[0,0,0],size:[.3,.3,.3],turn:[1,0,0,0],opacity:.8,colour:[.9,.4,.2]}];
const three=[[.9,.1,.1],[.1,.9,.1],[.1,.1,.9]].map((colour,i)=>({at:[0,0,-i*.5],size:[.4,.2,.1],turn:[.92,0,0,.39],opacity:.5,colour}));
// The exact picture: opacity times exp(-d*d/2) for each blob, front to back.
function exact(list){
  const k=2*Math.tan(Math.PI/18)/256,sum=[0,0,0];
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    let d=[(x-127.5)*k,(127.5-y)*k,-1];const l=Math.hypot(...d);d=d.map(v=>v/l);let clear=1;
    for(const s of list){
      let [w,a,b,c]=s.turn;const q=Math.hypot(w,a,b,c);w/=q;a/=q;b/=q;c/=q;
      const rows=[[1-2*(b*b+c*c),2*(a*b+w*c),2*(a*c-w*b)],[2*(a*b-w*c),1-2*(a*a+c*c),2*(b*c+w*a)],[2*(a*c+w*b),2*(b*c-w*a),1-2*(a*a+b*b)]];
      const o=[0,0,8].map((v,i)=>v-s.at[i]),dot=(p,r)=>p[0]*r[0]+p[1]*r[1]+p[2]*r[2];
      const e=rows.map((r,i)=>dot(r,o)/s.size[i]),g=rows.map((r,i)=>dot(r,d)/s.size[i]),t=-dot(e,g)/dot(g,g);
      const far=e.reduce((n,v,i)=>n+(v+g[i]*t)**2,0),cover=s.opacity*Math.exp(-.5*far);
      s.colour.forEach((v,i)=>{sum[i]+=clear*cover*S.decode(v);});clear*=1-cover;
    }
  }
  return sum.map(v=>v/65536);
}
try{
  S.save(path.join(dir,'three.ply'),three);S.save(path.join(dir,'one.ply'),one);
  const back=S.read(path.join(dir,'three.ply'));
  assert.equal(back.length,3);
  back.forEach((s,i)=>{assert.ok(Math.abs(s.opacity-.5)<1e-6);s.size.forEach((v,k)=>assert.ok(Math.abs(v-three[i].size[k])<1e-6));});
  fs.writeFileSync(path.join(dir,'bad.ply'),'ply\nformat ascii 1.0\nend_header\n');
  assert.throws(()=>S.read(path.join(dir,'bad.ply')),/binary little-endian/);
  fs.writeFileSync(path.join(dir,'mesh.ply'),'ply\nformat binary_little_endian 1.0\nelement vertex 1\nproperty float x\nend_header\n0000');
  assert.throws(()=>S.read(path.join(dir,'mesh.ply')),/not a Gaussian splat/);
  if(process.argv.includes('--gpu'))for(const [name,list] of [['one',one],['three',three]]){
    fs.writeFileSync(path.join(dir,name+'.eid'),`game "S" { size 16 x 16 }
on start {
  studio_begin(256, 256, 24, 1)
  studio_sky("000000", 1, 0, 256, 2)
  studio_splat("${name}.ply", 0, 0, 0, 0, 0, 0, 1)
  studio_camera(0, 0, 0, 8, 0, 0, 0, 20, 8, 0)
}`);
    const out=path.join(dir,name),r=spawnSync(process.execPath,[path.join(root,'tools/eid.js'),'studio','plates',path.join(dir,name+'.eid'),'--linear','--raw','--spp','1024','--out',out],{encoding:'utf8',windowsHide:true});
    assert.equal(r.status,0,r.stderr);
    const raw=fs.readdirSync(out).find(f=>!/\.(png|json)$/.test(f)),data=fs.readFileSync(path.join(out,raw)),px=new Float32Array(data.buffer.slice(data.byteOffset+data.length-256*256*16,data.byteOffset+data.length));
    const want=exact(list);
    want.forEach((v,c)=>{let got=0;for(let i=c;i<px.length;i+=4)got+=px[i];got/=65536;assert.ok(Math.abs(got/v-1)<.015,`${name} colour ${c}: ${got} against ${v}`);});
  }
  console.log('Splat files, messages'+(process.argv.includes('--gpu')?' and exact blending':'')+' passed.');
}finally{fs.rmSync(dir,{recursive:true,force:true});}

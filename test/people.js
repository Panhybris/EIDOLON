'use strict';
// The people files. Both packed bodies are whole, nothing but a smooth form lies
// under the clothes, and a damaged file is refused. Needs Python with NumPy and
// SciPy. With --gpu it also builds the small game woman and draws her.
const {spawnSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),python=process.env.PYTHON||'python';
const run=(command,args,limit=300000)=>spawnSync(command,args,{cwd:root,encoding:'utf8',timeout:limit,maxBuffer:1<<26});
if(run(python,['-c','import numpy,scipy']).status!==0){console.log('Skipped: this needs Python with NumPy and SciPy.');process.exit(0);}
// The colours of an 8-bit PNG picture.
function pixels(file) {
  const b=fs.readFileSync(file),parts=[];let w=0,h=0,deep=3;
  for(let at=8;at<b.length;) {
    const n=b.readUInt32BE(at),kind=b.toString('latin1',at+4,at+8),d=b.subarray(at+8,at+8+n);
    if(kind==='IHDR'){w=d.readUInt32BE(0);h=d.readUInt32BE(4);deep=d[9]===6?4:3;}
    if(kind==='IDAT')parts.push(d);
    at+=12+n;
  }
  const raw=zlib.inflateSync(Buffer.concat(parts)),line=w*deep,out=Buffer.alloc(line*h);
  for(let y=0;y<h;y++)for(let x=0;x<line;x++) {
    const f=raw[y*(line+1)],a=x>=deep?out[y*line+x-deep]:0,u=y?out[(y-1)*line+x]:0,c=x>=deep&&y?out[(y-1)*line+x-deep]:0;
    const q=a+u-c,i=Math.abs(q-a),j=Math.abs(q-u),k=Math.abs(q-c);
    out[y*line+x]=raw[y*(line+1)+1+x]+[0,a,u,(a+u)>>1,i<=j&&i<=k?a:j<=k?u:c][f];
  }
  return out;
}
const check=(file,sex)=>run(python,['tools/pack_body.py','--check',file,sex]);
for(const [sex,tall] of [['female',1.64],['male',1.68]]) {
  const r=check('film/people/'+sex+'.body',sex);assert.equal(r.status,0,r.stderr);
  const b=JSON.parse(r.stdout);
  assert.deepEqual(b.points,[10582,169362,677442],sex);assert.deepEqual(b.faces,[169360,677440],sex);assert(b.inside,sex+': a face points past the last place');
  assert(Math.abs(b.tall-tall)<.08,sex+' is '+b.tall+' m tall');assert(b.eyes>.055&&b.eyes<.072,sex+': eyes '+b.eyes+' m apart');
  // Under the clothes nothing turns sharper than a large ball. The same measure
  // finds the creases of a palm, so it would see details if there were any.
  assert(b.form>25,sex+': under the clothes it turns as sharply as '+b.form+' mm');assert(b.hand<12,sex+': the measure is blind, '+b.hand+' mm');
  console.log(sex,'body whole,',b.tall.toFixed(3),'m tall; form under the clothes',b.form.toFixed(0),'mm, creases of the hand',b.hand.toFixed(1),'mm');
}
const broken=path.join(os.tmpdir(),'eidolon-broken-'+process.pid+'.body');
try {
  const b=fs.readFileSync(path.join(root,'film/people/female.body'));b[b.length>>1]^=255;fs.writeFileSync(broken,b);
  assert.notEqual(check(broken,'female').status,0,'a damaged body must be refused');
}finally{fs.rmSync(broken,{force:true});}
if(process.argv.includes('--gpu')) {
  // A model has to lie beside its film.
  const folder=path.join(root,'film/out/people'),model=path.join(folder,'live_woman.glb');fs.mkdirSync(folder,{recursive:true});
  if(!fs.existsSync(model)){const r=run(python,['tools/live_person.py','film/people','female',model,'--drape','film/people/drape_female.npy']);assert.equal(r.status,0,r.stderr);}
  const film=(name,actor)=>{
    const file=path.join(folder,name+'.eid'),out=path.join(folder,name+'.png');
    const text=fs.readFileSync(path.join(root,'film/people/woman.eid'),'utf8');
    fs.writeFileSync(file,actor?text.replace('"woman.glb"','"live_woman.glb"'):text.replace(/^ {2}(actor|skin|eyes|groom)\(.*\n/gm,''));
    const r=run('node',['tools/eid.js','studio','frame',file,'--frame','0','--size','160x240','--out',out]);assert.equal(r.status,0,r.stdout+r.stderr);
    return pixels(out);
  };
  const her=film('with',true),empty=film('without',false);assert.equal(her.length,empty.length);
  let moved=0;for(let i=0;i<her.length;i++)if(Math.abs(her[i]-empty[i])>12)moved++;
  assert(moved>her.length*.08,'the small woman is not in the picture: '+moved+' of '+her.length);
  console.log('The small game woman is drawn and covers',(100*moved/her.length).toFixed(1)+'% of the picture.');
}
console.log('People files passed.');

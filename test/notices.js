'use strict';
// Every game that is built carries the notices of its foreign parts, and asks no foreign server for anything.
const assert=require('node:assert'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root=path.join(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-notices-'));
const game=path.join(dir,'small.eid');fs.writeFileSync(game,'on start {\n  live_begin(640, 360, "Small", 1)\n  live_mesh_preset(1, "box", 1.0, 1.0, 1.0)\n  live_instance(1, 1, 1, 0.0, 0.0, 6.0, 0.0, 0.0, 0.0, 1.0, 1.0, 1.0)\n}\n');
const all=['THIRD_PARTY_NOTICES.md','dependencies.json',...fs.readdirSync(path.join(root,'licenses')).map(n=>'licenses/'+n)],built=[];
const have=out=>{for(const f of all){const a=fs.readFileSync(path.join(out,f));assert(a.equals(fs.readFileSync(path.join(root,f))),f+' is missing in '+out);}assert(!fs.existsSync(path.join(out,'docs')),'Our own notes do not belong into a game');};
const files=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(d,e.name)):[path.join(d,e.name)]);
try{
  for(const [kind,args] of [['web',['--web']],['desktop',[]]]){
    if(kind==='web'&&!fs.existsSync(path.join(root,'film/tools/studio/node_modules/three')))continue;
    if(kind==='desktop'&&!fs.existsSync(path.join(root,'film/build/bin/eidolon-film'+(process.platform==='win32'?'.exe':''))))continue;
    const out=path.join(dir,kind),r=spawnSync(process.execPath,[path.join(root,'tools/eid.js'),'build-game',game,out,...args],{encoding:'utf8',windowsHide:true});
    assert.equal(r.status,0,r.stderr+r.stdout);have(out);built.push(kind);
    if(kind==='web'){
      // The page itself, and the parts of three.js that it loads, lead to files that are there.
      const page=fs.readFileSync(path.join(out,'index.html'),'utf8');assert(!/(src|href|from|import)\W{0,4}https?:/.test(page)&&!/"https?:\/\/[^"]*three/.test(page),'The page asks a foreign server');
      const map=JSON.parse(/<script type="importmap">(.*?)<\/script>/.exec(page)[1]).imports;
      for(const f of files(path.join(out,'three')).concat(path.join(out,'index.html')))for(const [,to] of fs.readFileSync(f,'utf8').split('\n').filter(l=>!/^\s*(\*|\/\/|\/\*)/.test(l)).join('\n').matchAll(/^[^\/*\n]*?\b(?:from|import)\s*['"]([^'"]+)['"]\s*;/gm)){
        const k=Object.keys(map).sort((a,b)=>b.length-a.length).find(k=>to===k||k.endsWith('/')&&to.startsWith(k)),at=k?path.join(out,map[k]+to.slice(k.length)):path.join(path.dirname(f),to);assert(fs.existsSync(at),path.basename(f)+' asks for '+to+', which is not there');}
    }
  }
  // What is named in the notices is really there.
  const text=fs.readFileSync(path.join(root,'THIRD_PARTY_NOTICES.md'),'utf8');for(const [,f] of text.matchAll(/\]\((licenses\/[^)]+)\)/g))assert(fs.existsSync(path.join(root,f)),f);
  for(const f of ['box2d','pbrt-v3','three','dotnet'])assert(/copyright/i.test(fs.readFileSync(path.join(root,'licenses',f+'.txt'),'utf8')));
  console.log('Notices travel with every game: '+(built.join(', ')||'nothing could be built here'));
}finally{fs.rmSync(dir,{recursive:true,force:true});}

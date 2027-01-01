'use strict';
// The memory of a project. Every change is one entry in CHANGE_JOURNAL.md:
// what, why, proof, how to undo it, and one plain sentence for the owner.
// The tool finds the changed files and runs the proof itself, so an entry can
// neither forget a file nor claim a test that did not pass.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {spawnSync}=require('node:child_process');
const todo=require('./todo');
const JOURNAL='CHANGE_JOURNAL.md',MARKS='changes.txt',PAGE='docs/CHANGES.html';
const usage=`eid changes                      What changed last, and what is not recorded yet
eid changes about TEXT           Every change to a file, function or subject, with what failed
eid changes add                  Record the files changed since the last entry
  --title "..." --what "..." --why "..." --owner "one plain sentence"
  --run "test/NAME.js [--gpu]"   Proof. The tool runs it and refuses if it fails (repeatable)
  --proof "..."                  Proof no program can give, such as a picture
  [--undo "..."] [--by NAME] [--tried "what did not work"] [--open "what is still wrong"]
  [--done L1.6] [--begun L1.6]   Tick a box in TODO.md, or mark it half done (repeatable)
  [--renamed old=new]            Old code then gets a hint and can be repaired (repeatable)
eid changes add --failed "..." --title "..." --why "..."   Remember a try that did not work
eid changes add --decision "..." --title "..." --why "..." Remember a choice, no files needed
eid changes todo [TEXT]          The checklist of everything still to build
eid changes check                Fail if a changed file is not recorded
eid changes prove [TEXT]         Run the recorded proofs again and name those that no longer hold
eid changes fix FILE.eid         Replace names that were renamed since the file was written
eid changes page                 Write ${PAGE}
eid changes start                Begin a record in this folder`;
const HOME=path.resolve(__dirname,'..');
function home(from=process.cwd()){
  for(let d=path.resolve(from);;d=path.dirname(d)){
    if(fs.existsSync(path.join(d,JOURNAL)))return d;
    if(path.dirname(d)===d)return null;
  }
}
// Source files, by kind. Built, downloaded and private folders do not count,
// and a folder with a record of its own looks after itself.
const KINDS=/\.(eid|eidmat|js|mjs|ts|cs|csproj|glsl|comp|py|cmd|html)$/i;
const SKIP=new Set(['node_modules','.git','build','bin','obj','out','dist','licenses','copies','private','venv','.venv','__pycache__']);
function files(root,skip=skipped(root)){
  const list=[],walk=(dir,rel)=>{
    for(const e of fs.readdirSync(dir,{withFileTypes:true})){
      const at=rel?rel+'/'+e.name:e.name,full=path.join(dir,e.name);
      if(e.isDirectory()){
        if(SKIP.has(e.name)||skip.includes(at)||e.name.startsWith('.')||['.git',JOURNAL].some(f=>fs.existsSync(path.join(full,f))))continue;
        walk(full,at);
      }else if(e.isFile()&&KINDS.test(e.name)&&at!==PAGE&&at!==todo.PAGE&&fs.statSync(full).size<2e6)list.push(at);
    }
  };
  walk(root,'');return list.sort();
}
// A line "skip FOLDER" in changes.txt leaves a folder out, for example a copy kept for review.
function skipped(root){
  const f=path.join(root,MARKS);
  return fs.existsSync(f)?[...fs.readFileSync(f,'utf8').matchAll(/^skip (.+?)\r?$/gm)].map(m=>m[1]):[];
}
// Line endings differ between computers and are not a change.
const mark=f=>crypto.createHash('sha256').update(fs.readFileSync(f,'latin1').replace(/\r\n/g,'\n'),'latin1').digest('hex').slice(0,12);
// After a merge a file can have two marks, one from each side. Either is recorded.
// A file that was itself merged matches neither, so the merge needs an entry.
function marks(root){
  const m=new Map(),f=path.join(root,MARKS);
  if(fs.existsSync(f))for(const l of fs.readFileSync(f,'utf8').split(/\r?\n/)){
    const x=/^([0-9a-f]{12}) (.+)$/.exec(l);if(x)m.set(x[2],(m.get(x[2])??new Set()).add(x[1]));
  }
  return m;
}
function changed(root){
  const known=marks(root),now=new Map(files(root).map(f=>[f,mark(path.join(root,f))])),list=[];
  for(const [f,h] of now)if(!known.get(f)?.has(h))list.push({file:f,how:known.has(f)?'changed':'new'});
  for(const f of known.keys())if(!now.has(f))list.push({file:f,how:'removed'});
  return {list,now};
}
const save=(f,text)=>{fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f+'.new',text);fs.renameSync(f+'.new',f);};
const remember=(root,now)=>save(path.join(root,MARKS),skipped(root).map(f=>'skip '+f+'\n').join('')+[...now].map(([f,h])=>h+' '+f).join('\n')+'\n');
// Reads both ways entries have been written: "- **Why.** text" and "- WHY: text".
const SAME={anchor:'for the owner',verified:'proof',rollback:'undo','files/objects':'files',open:'not good enough yet'};
function parse(text){
  const list=[];
  for(const part of text.replace(/\r\n/g,'\n').split(/^## /m).slice(1)){
    const [head,...rest]=part.split('\n'),h=/^\[?(\d{4}-\d\d-\d\d)\]?\s*(?:·\s*)?(.+)$/.exec(head.trim());
    if(!h)continue;
    const fields=[];
    for(const l of rest){
      const m=/^[-*] (?:\*\*([^*]+?)\.?\*\*|([A-Z][A-Z/ ]{2,}):)\s*(.*)$/.exec(l);
      if(m){const name=(m[1]??m[2]).trim();fields.push({name:SAME[name.toLowerCase()]??name.toLowerCase(),text:m[3]});}
      else if(/^[-*] /.test(l))fields.push({name:'what',text:l.slice(2)});
      else if(l.trim()&&fields.length)fields.at(-1).text+=' '+l.trim();
      else if(l.trim())fields.push({name:'what',text:l.trim()});
    }
    const get=n=>fields.filter(f=>f.name===n).map(f=>f.text).join(' ');
    list.push({date:h[1],title:h[2],fields,get,text:part});
  }
  return list;
}
const read=root=>parse(fs.readFileSync(path.join(root,JOURNAL),'utf8'));
const ticks=s=>[...s.matchAll(/`([^`]+)`/g)].map(m=>m[1]);
const plain=e=>e.get('for the owner')||e.get('what').split(/(?<=[.!?]) /)[0];
// Older entries name their tests in the proof itself.
const proofs=e=>[...new Set([...ticks(e.get('proved by')),
  ...e.fields.filter(f=>/^(proof|check)/.test(f.name)).flatMap(f=>ticks(f.text)).map(s=>s.replace(/^node /,'')).filter(s=>/^(test|gauntlet)\/[\w-]+\.js( --gpu)?$/.test(s))])];
// Only a test inside the project may run. The record is a text file and could come from a stranger.
function test(root,line){
  const [file,...args]=line.trim().split(/\s+/);
  if(!/^(test|gauntlet)\/[\w./-]+\.js$/.test(file)||file.includes('..')||args.some(a=>!/^[\w=.,-]+$/.test(a)))
    throw Error(`"${line}" is not a proof the tool can run. Give a script in test/ or gauntlet/, for example test/units.js`);
  if(!fs.existsSync(path.join(root,file)))return {ok:false,said:'the file is gone',s:0};
  const t=Date.now(),r=spawnSync(process.execPath,[path.join(root,file),...args],{cwd:root,encoding:'utf8',windowsHide:true,maxBuffer:1<<28});
  const tail=x=>(x??'').trim().split('\n').at(-1).trim().slice(0,200);
  const failed=(r.stderr??'').split('\n').find(l=>/Error/.test(l));
  return {ok:r.status===0,said:r.status===0?tail(r.stdout):(failed?.trim().slice(0,200)||tail(r.stderr)||'exit '+r.status),s:Math.round((Date.now()-t)/1000)};
}
const LIST=new Set(['run','renamed','done','begun']);
function options(args,allowed){
  const o={run:[],renamed:[],done:[],begun:[]};
  for(let i=0;i<args.length;i++){
    const k=args[i].replace(/^--/,'');
    if(!args[i].startsWith('--')||!allowed.includes(k))throw Error(`Unknown option ${args[i]}\n\n${usage}`);
    const v=args[++i]?.trim();
    if(!v)throw Error('Give a text after --'+k);
    if(LIST.has(k))o[k].push(v);else o[k]=v;
  }
  return o;
}
function add(root,args){
  const o=options(args,['title','what','why','owner','run','proof','undo','by','tried','open','renamed','failed','decision','done','begun']);
  const {list,now}=changed(root),kind=o.failed?'failed':o.decision?'decision':'change';
  const need=kind==='change'?['title','what','why','owner']:['title','why'];
  const missing=need.filter(k=>!o[k]);
  if(missing.length)throw Error('This entry still needs '+missing.map(k=>'--'+k).join(', '));
  if(kind==='change'&&!o.run.length&&!o.proof)throw Error('Every change needs proof. Give --run "test/NAME.js", or --proof if only a person can judge it');
  if(kind==='change'&&!list.length)throw Error('No file changed since the last entry. Use --decision or --failed to remember something else');
  for(const r of o.renamed)if(!/^[a-z_]\w*=[a-z_]\w*$/i.test(r))throw Error('Write a rename as old_name=new_name');
  // The one line the owner reads. A name or a word is not a sentence.
  if(o.owner&&o.owner.split(/\s+/).length<4)throw Error('--owner is the sentence the owner reads. Say in plain words what is better now');
  if((o.done.length||o.begun.length)&&kind!=='change')throw Error('Only a proven change can tick a box');
  todo.known(root,[...o.done,...o.begun]);
  const seen=[];
  for(const line of o.run){
    const r=test(root,line);
    console.log(`${r.ok?'passed':'FAILED'}  ${line}  ${r.s} s  ${r.said}`);
    if(!r.ok)throw Error('Not recorded, because the proof failed. Repair it, or use --failed to remember that this did not work');
    seen.push(`${path.basename(line.split(' ')[0])}: ${r.said}`);
  }
  const git=fs.existsSync(path.join(root,'.git')),end=s=>/[.!?)]$/.test(s)?s:s+'.';
  const line=(name,text)=>text?`- **${name}.** ${end(text)}\n`:'';
  const shown=kind==='change'?list:[];
  const names=how=>shown.filter(f=>f.how===how).map(f=>'`'+f.file+'`');
  const some=a=>a.length>24?a.slice(0,24).join(', ')+` and ${a.length-24} more`:a.join(', ');
  const entry=`## ${new Date().toLocaleDateString('sv')} · ${o.title.replace(/\.$/,'')}\n\n`
    +line('What',o.what??o.decision)+line('Tried and dropped',o.failed)+line('Why',o.why)
    +line('Proof',[o.proof&&end(o.proof),...seen.map(end)].filter(Boolean).join(' '))
    +line('Proved by',o.run.map(r=>'`'+r+'`').join(', '))
    +line('What failed first',o.tried)+line('Not good enough yet',o.open)
    +line('Renamed',o.renamed.map(r=>'`'+r.replace('=','` to `')+'`').join(', '))
    +['changed','new','removed'].map(h=>line({changed:'Files',new:'New files',removed:'Removed files'}[h],some(names(h)))).join('')
    +line('Done on the list',o.done.join(', '))+line('Begun on the list',o.begun.join(', '))
    +line('Undo',o.undo??(kind==='change'&&git?'Revert the commit':''))
    +line('By',o.by)+line('For the owner',o.owner);
  const file=path.join(root,JOURNAL),text=fs.readFileSync(file,'utf8'),nl=text.includes('\r\n')?'\r\n':'\n';
  const at=text.search(/^## \[?\d{4}-/m),body=entry.replace(/\n/g,nl)+nl;
  save(file,at<0?text.trimEnd()+nl+nl+body:text.slice(0,at)+body+text.slice(at));
  // A failed try or a decision does not vouch for files that changed meanwhile.
  if(kind==='change')remember(root,now);
  todo.tick(root,o.done,o.begun,save);
  page(root);
  console.log(`Recorded "${o.title}"${shown.length?` with ${shown.length} file${shown.length>1?'s':''}`:''}. ${PAGE} is up to date.`);
}
const words=(e)=>e.fields.map(f=>`  ${f.name[0].toUpperCase()+f.name.slice(1)}: ${f.text}`).join('\n');
function find(root,text){
  const q=text.toLowerCase(),list=read(root).filter(e=>e.text.toLowerCase().includes(q));
  return {list,rank:e=>(e.title.toLowerCase().includes(q)?2:0)+(e.get('what').toLowerCase().includes(q)?1:0)};
}
function commits(root,text){
  if(!fs.existsSync(path.join(root,'.git')))return [];
  const r=spawnSync('git',['log','--no-merges','-n','8','--date=short','--format=%ad  %s','-S'+text,'--','.',':!'+JOURNAL,':!'+PAGE],{cwd:root,encoding:'utf8',windowsHide:true});
  return r.status===0?r.stdout.trim().split('\n').filter(Boolean):[];
}
function about(root,text){
  if(!text)throw Error('Say what about, for example: eid changes about livePath');
  let {list,rank}=find(root,text),why='';
  if(!list.length&&/^[\w.-]+$/.test(text)){
    // Nobody wrote the name down. Look where it is made and tell the story of that file.
    const made=new RegExp(`(?:\\bfn|\\bfunction|\\bconst|\\blet|\\bclass|\\bstruct|\\bvoid|\\bfloat|\\bvec[234]|\\bint|\\bbool|\\bstatic|def)\\s+${text.replace(/[.-]/g,'\\$&')}\\b`);
    const f=files(root).find(f=>made.test(fs.readFileSync(path.join(root,f),'utf8')));
    if(f){list=find(root,path.basename(f)).list;why=`"${text}" is made in ${f}. ${list.length?'Changes to that file:':'No entry names that file.'}\n`;}
  }
  // Entries from before this tool do not list their files. The commits still know.
  if(!list.length){
    const said=commits(root,text);
    if(said.length)return console.log(`${why||`No entry mentions "${text}".\n`}Commits that added or removed it:\n`+said.map(l=>'  '+l).join('\n'));
    if(!why)return console.log(`Nothing is recorded about "${text}".`);
  }
  const order=list.map((e,i)=>({e,i})).sort((a,b)=>rank(b.e)-rank(a.e)||a.i-b.i).map(x=>x.e);
  console.log(why+order.slice(0,3).map(e=>`${e.date}  ${e.title}\n${words(e)}`).join('\n\n'));
  if(order.length>3)console.log('\nAlso:\n'+order.slice(3,15).map(e=>`  ${e.date}  ${e.title}`).join('\n')+(order.length>15?`\n  and ${order.length-15} more`:''));
}
const pending=list=>`${list.length} file${list.length>1?'s are':' is'} changed and not recorded yet: ${list.slice(0,8).map(f=>f.file).join(', ')}${list.length>8?` and ${list.length-8} more`:''}`;
function recent(root){
  const list=read(root),c=changed(root).list;
  for(const e of list.slice(0,10))console.log(`${e.date}  ${e.title}\n            ${plain(e)}`);
  if(list.length>10)console.log(`\n${list.length} changes are recorded. eid changes about TEXT finds one.`);
  console.log(c.length?pending(c)+'\nRecord them with eid changes add.':'Every changed file is recorded.');
}
function prove(root,text){
  const seen=new Map();
  for(const e of read(root))if(!text||e.text.toLowerCase().includes(text.toLowerCase()))
    for(const p of proofs(e))seen.set(p,[...(seen.get(p)??[]),e]);
  if(!seen.size)return console.log('No entry with a proof the tool can run'+(text?` mentions "${text}".`:'.'));
  let bad=0;
  for(const [line,list] of seen){
    const r=test(root,line);bad+=!r.ok;
    console.log(`${r.ok?'holds ':'BROKEN'}  ${line}  ${r.s} s  ${r.said}`);
    if(!r.ok)for(const e of list)console.log(`        no longer proven: ${e.date}  ${e.title}`);
  }
  console.log(`${seen.size-bad} of ${seen.size} proofs hold.`);
  if(bad)process.exitCode=1;
}
// Oldest first, so a name that moved twice ends at its last place.
function renames(...roots){
  const m=new Map();
  for(const root of new Set(roots.filter(Boolean)))for(const e of read(root).reverse())
    for(const x of e.get('renamed').matchAll(/`(\w+)` to `(\w+)`/g)){
      for(const [k,v] of m)if(v===x[1])m.set(k,x[2]);
      m.set(x[1],x[2]);m.delete(x[2]);
    }
  return m;
}
function hint(error){
  const n=/called "(\w+)"/.exec(error?.message??'')?.[1];
  if(!n||!fs.existsSync(path.join(HOME,JOURNAL)))return error;
  const to=renames(HOME,home()).get(n);
  if(to)error.hint=`It is now called ${to}. "eid changes fix FILE.eid" repairs old code`;
  return error;
}
// Names in code change. Comments and quoted words stay, except code inside {braces} in a text.
function rewrite(src,map){
  let count=0;
  const names=s=>s.replace(/[\p{L}_][\p{L}\p{N}_]*/gu,w=>map.has(w)?(count++,map.get(w)):w);
  const out=src.replace(/\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|[\p{L}_][\p{L}\p{N}_]*/gu,t=>
    t.startsWith('//')?t:t[0]==='"'?t.replace(/\{[^{}]*\}/g,names):names(t));
  return {out,count};
}
function fix(file){
  if(!file||!fs.existsSync(file))throw Error('Give the .eid file to repair');
  const map=renames(HOME,home(path.dirname(path.resolve(file)))),{out,count}=rewrite(fs.readFileSync(file,'utf8'),map);
  if(!count)return console.log('No old names in '+file);
  if(fs.existsSync(file+'.before'))throw Error(file+'.before already exists. Move it away first');
  fs.copyFileSync(file,file+'.before');save(file,out);
  console.log(`${count} old name${count>1?'s':''} replaced in ${file}. The file as it was is ${file}.before`);
}
const STYLE=`:root{color-scheme:light dark;--ink:light-dark(#1c2321,#e6ebe8);--soft:light-dark(#5a6662,#9aa8a3);--line:light-dark(#d5dcd9,#33403b);--back:light-dark(#f7f9f8,#141a18);--good:light-dark(#0b6b4a,#6fd3a8);--warn:light-dark(#94480a,#f0a868)}
*{box-sizing:border-box}body{margin:0;background:var(--back);color:var(--ink);font:17px/1.55 system-ui,sans-serif}
main{max-width:46rem;margin:auto;padding:2.5rem 1.25rem 6rem}h1{font-size:2rem;line-height:1.15;margin:0 0 .4rem}.lead,.none{color:var(--soft);margin:0 0 1.5rem}
input{width:100%;font:inherit;color:inherit;background:transparent;border:1px solid var(--soft);border-radius:6px;padding:.65rem .8rem}
input:focus-visible,summary:focus-visible,a:focus-visible{outline:3px solid var(--good);outline-offset:2px}
h2{font-size:1rem;color:var(--soft);font-weight:600;margin:2.75rem 0 0;padding-bottom:.5rem;border-bottom:1px solid var(--line)}
article{padding:1.4rem 0;border-bottom:1px solid var(--line)}h3{font-size:1.2rem;line-height:1.3;margin:0 0 .3rem;text-wrap:balance}.own{margin:0 0 .4rem}
.tag{margin:0;font-size:.875rem;color:var(--soft)}.tested,.checked{color:var(--good)}.dropped,.open{color:var(--warn)}
.pics{display:flex;gap:.6rem;margin:.9rem 0 .3rem;flex-wrap:wrap}.pics a{flex:1 1 12rem;max-width:24rem}img{width:100%;border-radius:4px;display:block}
summary{cursor:pointer;color:var(--soft);padding:.5rem 0;width:max-content}dl{margin:.4rem 0 0}dt{font-weight:600;margin-top:.8rem}dd{margin:.1rem 0 0;overflow-wrap:anywhere}code{font:.88em ui-monospace,Consolas,monospace}
[hidden]{display:none}
`;
const rich=s=>safe(s).replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/(^|\s)\*([^*]+)\*/g,'$1<em>$2</em>');
const safe=s=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
function page(root){
  const list=read(root),up='../',name=root===HOME?'EIDOLON':path.basename(root);
  const pictures=e=>[...new Set([...e.text.matchAll(/[\w./-]+\.(?:jpg|png|webp)/g)].map(m=>m[0]))].filter(p=>!p.includes('..')&&fs.existsSync(path.join(root,p))).slice(0,3);
  const state=e=>proofs(e).length?['tested','Proven by a test']:e.get('tried and dropped')&&!e.get('proof')?['dropped','Tried, did not work']:e.fields.some(f=>/^(proof|check)/.test(f.name))?['checked','Checked']:['open','No proof written'];
  const row=e=>{
    const [c,label]=state(e),pics=pictures(e);
    return `<article data-find="${safe(e.text.toLowerCase().replace(/\s+/g,' '))}"><h3>${rich(e.title)}</h3><p class="own">${rich(plain(e))}</p><p class="tag ${c}">${label}</p>`
      +(pics.length?`<div class="pics">${pics.map(p=>`<a href="${up+safe(p)}"><img loading="lazy" src="${up+safe(p)}" alt="Picture for: ${safe(e.title)}"></a>`).join('')}</div>`:'')
      +`<details><summary>What, why and proof</summary><dl>${e.fields.filter(f=>f.name!=='for the owner').map(f=>`<dt>${safe(f.name[0].toUpperCase()+f.name.slice(1))}</dt><dd>${rich(f.text)}</dd>`).join('')}</dl></details></article>`;
  };
  const days=[...new Set(list.map(e=>e.date))];
  const day=d=>new Date(d+'T12:00').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'});
  save(path.join(root,PAGE),`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safe(name)} changes</title>
<style>
${STYLE}</style>
<main><h1>What changed in ${safe(name)}</h1><p class="lead">${list.length} changes, newest first. This page is made from the change journal by <code>eid changes</code>.</p>
<input type="search" id="q" aria-label="Search the changes" placeholder="Search, for example skin, clouds or speed">
<p class="none" id="none" hidden>No change mentions that.</p>
${days.map(d=>`<section><h2>${day(d)}</h2>${list.filter(e=>e.date===d).map(row).join('\n')}</section>`).join('\n')}
</main>
<script>
const all=[...document.querySelectorAll('article')],q=document.getElementById('q');
q.addEventListener('input',()=>{const w=q.value.toLowerCase().split(/\\s+/).filter(Boolean);let n=0;
for(const a of all)n+=!(a.hidden=!w.every(x=>a.dataset.find.includes(x)));
for(const s of document.querySelectorAll('section'))s.hidden=![...s.querySelectorAll('article')].some(a=>!a.hidden);
document.getElementById('none').hidden=n>0});
</script></html>
`);
  if(todo.has(root))todo.page(root,{safe,rich,style:STYLE,save});
  return list.length;
}
function main(args){
  const [cmd,...rest]=args;
  if(cmd==='--help'||cmd==='help')return console.log(usage);
  if(cmd==='fix')return fix(rest[0]);
  if(cmd==='start'){
    const root=process.cwd();
    if(fs.existsSync(path.join(root,MARKS)))throw Error('This folder already has a record');
    // An older journal is kept and only learns which files it speaks for.
    if(!fs.existsSync(path.join(root,JOURNAL)))save(path.join(root,JOURNAL),'# Change journal\n\nNewest first. Written by `eid changes add`.\n\n');
    const {now}=changed(root);remember(root,now);
    return console.log(`Started. ${now.size} files are remembered as they are now.`);
  }
  const root=home();
  if(!root)throw Error('No record here yet. Begin one with eid changes start');
  if(!cmd)return recent(root);
  if(cmd==='about')return about(root,rest.join(' '));
  if(cmd==='add')return add(root,rest);
  if(cmd==='prove')return prove(root,rest.join(' '));
  if(cmd==='todo'){if(!todo.has(root))throw Error('There is no TODO.md here');return todo.show(root,rest.join(' '));}
  if(cmd==='page')return console.log(`${page(root)} changes written to ${PAGE}`);
  if(cmd==='check'){
    const {list}=changed(root);
    if(list.length){console.error(pending(list));process.exitCode=1;}else console.log('Every changed file is recorded.');
    return;
  }
  throw Error(usage);
}
// One line after the tests, for whoever forgot.
function remind(){
  const root=home(),list=root?changed(root).list:[];
  if(list.length)console.error(pending(list)+'. Record them with eid changes add.');
}
module.exports={main,remind,parse,changed,home,renames,rewrite,hint,usage};

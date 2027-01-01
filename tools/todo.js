'use strict';
// The checklist of everything still to build, in TODO.md. A box is ticked by
// `eid changes add --done L1.6`, so only together with a proof that passed.
const fs=require('node:fs'),path=require('node:path');
const FILE='TODO.md',PAGE='docs/TODO.html';
const LINE=/^- \[([ x~])\] \*\*([A-Z]\d+\.\d+)\*\* (.+)$/;
const has=root=>fs.existsSync(path.join(root,FILE));
function read(root){
  const parts=[];let part,group,first=[];
  for(const l of fs.readFileSync(path.join(root,FILE),'utf8').split(/\r?\n/)){
    let m;
    if((m=/^## ([A-Z])\. (.+)$/.exec(l)))parts.push(part={id:m[1],name:m[2],groups:[]});
    else if((m=/^### ([A-Z]\d+) (.+)$/.exec(l)))part.groups.push(group={id:m[1],name:m[2],goal:'',items:[]});
    else if((m=LINE.exec(l)))group.items.push({id:m[2],state:{' ':'open','~':'part',x:'done'}[m[1]],text:m[3]});
    else if(l.startsWith('Done when ')&&group)group.goal=l;
    else if((m=/^\d+\. (.+)$/.exec(l))&&!part)first.push(m[1]);
  }
  return {parts,first,items:parts.flatMap(p=>p.groups.flatMap(g=>g.items))};
}
function tick(root,done,begun,save){
  if(!done.length&&!begun.length)return;
  const file=path.join(root,FILE);let text=fs.readFileSync(file,'utf8');
  for(const [ids,box] of [[begun,'~'],[done,'x']])for(const id of ids)
    text=text.replace(new RegExp(`^- \\[[ x~]\\] (\\*\\*${id.replace('.','\\.')}\\*\\* .*?)(?: Done \\d{4}-\\d\\d-\\d\\d\\.)?(\\r?)$`,'m'),
      (_,rest,cr)=>`- [${box}] ${rest}${box==='x'?` Done ${new Date().toLocaleDateString('sv')}.`:''}${cr}`);
  save(file,text);
}
function known(root,ids){
  const all=new Set(has(root)?read(root).items.map(i=>i.id):[]);
  for(const id of ids)if(!all.has(id))throw Error(`${id} is not in ${FILE}`);
}
const count=(items,s)=>items.filter(i=>i.state===s).length;
const total=items=>`${count(items,'done')} of ${items.length} done, ${count(items,'part')} half done`;
function show(root,text){
  const t=read(root),q=text.toLowerCase();
  if(!q){
    console.log(`${total(t.items)}\n\nFirst:\n${t.first.map((f,i)=>`  ${i+1}. ${f}`).join('\n')}\n`);
    for(const p of t.parts){const items=p.groups.flatMap(g=>g.items);console.log(`  ${p.id}  ${p.name.padEnd(36)}${total(items)}`);}
    return console.log('\neid changes todo L1, or a word such as hair, shows the boxes.');
  }
  let n=0;
  for(const p of t.parts)for(const g of p.groups){
    const all=g.id.toLowerCase()===q||p.id.toLowerCase()===q||g.name.toLowerCase().includes(q);
    const items=all?g.items:g.items.filter(i=>i.id.toLowerCase()===q||i.text.toLowerCase().includes(q));
    if(!items.length)continue;n+=items.length;
    console.log(`${g.id} ${g.name}\n   ${g.goal}\n${items.map(i=>`   [${{open:' ',part:'~',done:'x'}[i.state]}] ${i.id} ${i.text}`).join('\n')}`);
  }
  if(!n)console.log(`Nothing on the list mentions "${text}".`);
}
function page(root,{safe,rich,style,save}){
  const t=read(root),box={open:['','Missing'],part:['–','Half done'],done:['✓','Done']};
  const bar=items=>{const n=items.length,d=count(items,'done')/n*100,p=count(items,'part')/n*100;
    return `<span class="bar" aria-hidden="true"><i style="width:${d.toFixed(1)}%"></i><i class="half" style="width:${p.toFixed(1)}%"></i></span>`;};
  const item=i=>{
    const [head,...rest]=i.text.split(/(?<=[:.]) /),more=rest.join(' ');
    return `<li class="${i.state}" data-find="${safe((i.id+' '+i.text).toLowerCase())}" data-blood="${/\bBlood\b(?! has none)/.test(i.text)}"><span class="box" role="img" aria-label="${box[i.state][1]}">${box[i.state][0]}</span><span><b>${rich(head.replace(/[:.]$/,''))}</b>${more?` <span class="say">${rich(more)}</span>`:''}</span><span class="id">${i.id}</span></li>`;
  };
  save(path.join(root,PAGE),`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>EIDOLON checklist</title>
<style>${style}
h2{font-size:1.5rem;color:var(--ink);margin-top:3.5rem;border:0;padding:0}.sum{color:var(--soft);margin:.2rem 0 .5rem}
.bar{display:flex;height:8px;border-radius:4px;background:var(--line);overflow:hidden}.bar i{background:var(--good)}.bar .half{background:var(--warn)}
h3{margin:2rem 0 .15rem}.goal{color:var(--soft);margin:0 0 .6rem}ul{list-style:none;margin:0;padding:0}
li{display:grid;grid-template-columns:1.5rem 1fr auto;gap:.7rem;padding:.5rem 0;border-top:1px solid var(--line)}li b{font-weight:600}.say{color:var(--soft)}
.box{width:1.35rem;height:1.35rem;border:1.5px solid var(--soft);border-radius:4px;text-align:center;line-height:1.15rem;font-weight:700;margin-top:.15rem}
.done .box{background:var(--good);border-color:var(--good);color:var(--back)}.part .box{border-color:var(--warn);color:var(--warn)}
.id{color:var(--soft);font-size:.875rem;font-variant-numeric:tabular-nums}
.pick{display:flex;flex-wrap:wrap;gap:.5rem;margin:.8rem 0 0}.pick label{cursor:pointer;border:1px solid var(--soft);border-radius:6px;padding:.35rem .75rem}.pick input{position:absolute;opacity:0;width:0}
.pick label:has(:checked){background:var(--ink);color:var(--back);border-color:var(--ink)}.pick label:has(:focus-visible){outline:3px solid var(--good);outline-offset:2px}
.first{margin:2.5rem 0 0;padding-left:1.4rem}.first li{display:list-item;border:0;padding:.25rem 0}
</style>
<main><h1>What EIDOLON still needs</h1><p class="lead">${t.items.length} techniques and parts. ${count(t.items,'done')} are done, ${count(t.items,'part')} are half done, ${count(t.items,'open')} are missing.</p>
${bar(t.items)}
<h2>First, in this order</h2><ol class="first">${t.first.map(f=>`<li>${rich(f)}</li>`).join('')}</ol>
<h2>Everything</h2><p class="sum">A box is ticked only when a test has proven it.</p>
<input type="search" id="q" aria-label="Search the checklist" placeholder="Search, for example hair, water or network">
<div class="pick" role="radiogroup" aria-label="Show">${[['all','All'],['open','Missing'],['part','Half done'],['done','Done'],['blood','Blood has it, we do not']].map(([v,n],i)=>`<label><input type="radio" name="show" value="${v}"${i?'':' checked'}>${n}</label>`).join('')}</div>
<p class="none" id="none" hidden>Nothing on the list fits.</p>
${t.parts.map(p=>{const items=p.groups.flatMap(g=>g.items);return `<section><h2>${rich(p.name)}</h2><p class="sum">${total(items)}</p>${bar(items)}
${p.groups.map(g=>`<div class="group"><h3>${g.id} ${rich(g.name)}</h3><p class="goal">${rich(g.goal)}</p><ul>${g.items.map(item).join('\n')}</ul></div>`).join('\n')}</section>`;}).join('\n')}
</main>
<script>
const all=[...document.querySelectorAll('li[data-find]')],q=document.getElementById('q');
function show(){const w=q.value.toLowerCase().split(/\\s+/).filter(Boolean),s=document.querySelector('[name=show]:checked').value;let n=0;
for(const a of all){const fits=s==='all'||a.classList.contains(s)||(s==='blood'&&a.dataset.blood==='true'&&!a.classList.contains('done'));
const g=a.closest('.group').firstChild.textContent.toLowerCase();n+=!(a.hidden=!(fits&&w.every(x=>a.dataset.find.includes(x)||g.includes(x))));}
for(const e of document.querySelectorAll('.group,section'))e.hidden=!e.querySelector('li[data-find]:not([hidden])');
document.getElementById('none').hidden=n>0}
q.addEventListener('input',show);document.querySelector('.pick').addEventListener('change',show);
</script></html>
`);
}
module.exports={FILE,PAGE,has,read,tick,known,show,page};

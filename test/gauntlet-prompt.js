'use strict';
// Guards the gauntlet prompt. Its limits may become stricter, never looser.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8').replace(/\r\n/g,'\n');
const number=s=>+s.replace(/,/g,'');
const part=(text,title)=>{
  const at=text.search(new RegExp(`^#{2,3} (?:\\d+\\. )?${title}$`,'m'));assert.ok(at>=0,`"${title}" is missing`);
  const level=/^#+/.exec(text.slice(at))[0].length,rest=text.slice(at).split('\n');
  const end=rest.findIndex((l,i)=>i&&new RegExp(`^#{1,${level}} `).test(l));
  return (end<0?rest:rest.slice(0,end)).join('\n');
};
const rows=text=>text.split('\n').filter(l=>/^\|/.test(l)).slice(2).map(l=>l.split('|').slice(1,-1).map(c=>c.trim()));

// 1. The limits. Each line: where, what it is, how it reads, and the loosest numbers allowed.
// "max" may only fall, "min" may only rise.
const PROMPT='gauntlet/PROMPT.md',JURY='gauntlet/JURY.md';
const LIMITS=[
  [PROMPT,'steady speed',/p99 under ([\d.]+) ms at 1280x720/,['max',16.7]],
  [PROMPT,'longest stall',/nothing above ([\d.]+) ms/,['max',33]],
  [PROMPT,'button to picture',/A button answers within (\d+) pictures/,['max',3]],
  [PROMPT,'bodies',/([\d,]+) bodies in ([\d.]+) ms/,['min',1000],['max',4]],
  [PROMPT,'sprites',/([\d,]+) moving sprites in ([\d.]+) ms/,['min',10000],['max',4]],
  [PROMPT,'flashes',/At most (\d+) flashes in any second/,['max',3]],
  [PROMPT,'shots through a wall',/\| (\d+) of ([\d,]+) random shots up to ([\d,]+) m\/s through ([\d.]+) mm \|/,['max',0],['min',1000],['min',1000],['max',2]],
  [PROMPT,'feet in depth',/Slide under ([\d.]+) mm, sink or hover under ([\d.]+) mm/,['max',5],['max',2]],
  [PROMPT,'hair and clothes on skin',/No skin shows through\. Overlap under ([\d.]+) mm/,['max',1]],
  [PROMPT,'hands',/Gap and overlap under ([\d.]+) mm/,['max',1]],
  [PROMPT,'people on people',/Overlap under ([\d.]+) mm on skin, ([\d.]+) mm on clothes/,['max',1],['max',2]],
  [PROMPT,'broken pieces',/At rest in ([\d.]+) s, overlap under ([\d.]+) mm/,['max',3],['max',1]],
  [PROMPT,'drawn outline',/follows the drawn outline within ([\d.]+) pixel, not its box\. (\d+) of ([\d,]+) shots pass/,['max',1],['max',0],['min',1000]],
  [PROMPT,'drawn feet',/A planted foot stays within (half a|[\d.]+) pixel/,['max',.5]],
  [PROMPT,'squash',/keeps the volume within ([\d.]+)%/,['max',5]],
  [PROMPT,'film and game alike',/Film and game differ by under ([\d.]+)%/,['max',5]],
  [PROMPT,'forces',/stacks within ([\d.]+)% of the textbook/,['max',2]],
  [PROMPT,'heat',/Reaction heat within ([\d.]+)% of the textbook/,['max',5]],
  [PROMPT,'mathematics',/Certified answers to (\d+) digits/,['min',7]],
  [PROMPT,'speech',/Speech between ([\d.]+) ms early and ([\d.]+) ms late/,['max',45],['max',125]],
  [PROMPT,'memory',/A program can hold ([\d.]+) GiB/,['min',8]],
  [PROMPT,'real or made',/Of (\d+) answers from (\d+) people, at most (\d+) find the real one/,['min',100],['min',20],['max',58]],
  [PROMPT,'outline of a person',/Every outline within ([\d.]+)% of the height, marks of the face within ([\d.]+) mm/,['max',1],['max',2]],
  [PROMPT,'likeness',/in (\d+) of 10 tries\. The owner gives likeness (\d+) or more/,['min',9],['min',8]],
  [PROMPT,'finished',/every station in section 7 scores (\d+) or more in all (six) worlds/,['min',8],['min',6]],
  [PROMPT,'own score',/An own score is never higher than (\d+)/,['max',7]],
  [PROMPT,'launches',/a launch every (\d+) minutes starts you again/,['max',30]],
  [PROMPT,'changes at once',/Make at most (\w+) changes to this file/,['max',3]],
  [JURY,'pass',/\*\*Pass\*\* is (\d+) or more on every line/,['min',8]],
  [JURY,'kill fault',/A kill fault sets the result to (\d+) at most/,['max',4]],
  [JURY,'judges',/^1\. (\w+) judges work at the same time/m,['min',2]],
];
const WORDS={'half a':.5,two:2,three:3,four:4,six:6};
const value=s=>WORDS[s.toLowerCase()]??number(s);
function limits(files){
  for(const [file,name,shape,...allowed] of LIMITS){
    const m=shape.exec(files[file]);assert.ok(m,`${file}: the limit "${name}" is gone or reads differently`);
    allowed.forEach(([side,loosest],i)=>{const v=value(m[i+1]);
      assert.ok(Number.isFinite(v)&&(side==='max'?v<=loosest:v>=loosest),`${file}: "${name}" got looser, ${m[i+1]} instead of ${loosest}`);});
  }
}
const texts={[PROMPT]:read(PROMPT),[JURY]:read(JURY)};
limits(texts);
// The guard must bite: loosen each number by itself, and it has to complain.
let loosened=0;
for(const [file,name,shape,...allowed] of LIMITS)allowed.forEach(([side,loosest],i)=>{
  const m=new RegExp(shape.source,shape.flags.replace('d','')+'d').exec(texts[file]),[from,to]=m.indices[i+1];
  const worse=String(side==='max'?loosest*2+1:loosest/2-.1);
  assert.throws(()=>limits({...texts,[file]:texts[file].slice(0,from)+worse+texts[file].slice(to)}),new RegExp(name),`"${name}" can be loosened unnoticed`);
  loosened++;
});

// 2. Every subject has its sheet, and every sheet its seat, its hard cases and its kill faults.
const prompt=texts[PROMPT],jury=texts[JURY];
const subjects=rows(part(prompt,'The subjects')).map(r=>r[0].replace(/\*/g,''));
assert.ok(subjects.length>=16,`${subjects.length} subjects, there were 16`);
for(const s of subjects){
  const sheet=part(jury,s);
  for(const need of ['Seat: ','**Breaks it.**','**Kill.**'])assert.ok(sheet.includes(need),`${JURY}: "${s}" has no ${need}`);
  if(!['Mathematics','Memory and low-level add-on','The language'].includes(s))assert.match(sheet,/\*\*(2D and 2\.5D|Six worlds)\.\*\*/,`${JURY}: "${s}" forgets the drawn and layered worlds`);
}
const normal=rows(part(jury,'Normal values'));
assert.ok(normal.length>=15,'Normal values were removed');
for(const r of normal)assert.match(r[2],/https:\/\/doi\.org\//,`No source: ${r[0]}`);

// 3. Every station has a line in the chart, with six honest cells.
const stations=rows(part(prompt,'The stations')).map(r=>r[0].replace(/\*/g,''));
assert.ok(stations.length>=8,'A station was removed');
const chart=read('gauntlet/CHART.md'),chartRows=new Map(chart.split('\n').filter(l=>/^\| The /.test(l)).map(l=>{const c=l.split('|').slice(1,-1).map(x=>x.trim());return [c[0],c.slice(1)];}));
for(const s of stations.filter(s=>s!=='The Program')){
  const cells=chartRows.get(s);assert.equal(cells?.length,6,`CHART.md: "${s}" needs six worlds`);
  for(const c of cells){
    const m=/^(?:no|open|(\d+(?:\.\d)?) (fresh|own) (\d{4}-\d\d-\d\d))$/.exec(c);assert.ok(m,`CHART.md: "${c}" is not a result`);
    if(m[1]){assert.ok(+m[1]<=10&&!Number.isNaN(Date.parse(m[3])));assert.ok(m[2]==='fresh'||+m[1]<=7,`CHART.md: an own score of ${m[1]} is too kind`);}
  }
}
assert.match(chart,/^The Program: (open|no|\d)/m);
assert.match(chart,/^Correction from the owner: (none yet|-\d+(\.\d)? since \d{4}-\d\d-\d\d)\./m,'CHART.md: a correction may only take points off');

// 4. Contact holds in the drawn and the layered worlds too.
const contact=rows(part(prompt,'Nothing passes through anything'));
assert.ok(contact.length>=11,'A row of the contact table was removed');
for(const world of ['**2D:**','**2.5D:**'])assert.ok(contact.some(r=>r[0].startsWith(world)),`The contact table forgets ${world}`);

// 5. The rules that never bend, and the parts that keep the prompt alive.
const rules=part(prompt,'Rules that never bend');
assert.ok((rules.match(/^- \*\*/gm)||[]).length>=9,'A rule was removed');
for(const need of ['No cheating','No claim without its proof','No hiding','These are faults','Only what may be sold','always dressed','No recipe for a weapon, poison or drug','stays usable','Never push to main','Nothing private'])
  assert.ok(rules.includes(need),`Section 15 lost: ${need}`);
for(const [title,needs] of [['Skills first',['before every job','CRAFT.md','is advice from outside','in every step, always']],['It never stops',['no helper agents','NOW.md','`Paused: yes`','not a new beginning','never a third']],
  ['This prompt improves itself',['LESSONS.md','The bar only goes up','Only the owner can lower one','better in one case and worse in none']],['A character from a sheet',['`private/`','Nothing is uploaded anywhere']]])
  for(const need of needs)assert.ok(part(prompt,title).includes(need),`"${title}" lost: ${need}`);
const length=(prompt.match(/\S+/g)||[]).length;
assert.ok(length<=6800,`PROMPT.md has ${length} words. Cut something before you add more`);

// 6. The notes that carry the work over a cut.
const now=read('gauntlet/NOW.md');
assert.ok(now.split('\n').length<=61,'NOW.md is longer than 60 lines');
for(const line of [/^Paused: (yes|no)$/m,/^Round: \d+$/m,/^Subject: \S/m,/^Sign of life: \d{4}-\d\d-\d\d \d\d:\d\d UTC\b/m,/^Doing now: \S/m,/^Best version so far: \S/m,/^## Next action$/m,/^## The owner said$/m,/^## Waiting for$/m,/^## Decisions$/m])assert.match(now,line,`NOW.md lost ${line}`);
const signs=rows(part(read('gauntlet/LESSONS.md'),'Vital signs'));
assert.equal(signs.length,5);for(const r of signs)assert.match(r[1],/^\d+$/,`LESSONS.md: ${r[0]}`);

// The owner wants skills used in every step. Every subject has its skills, every
// round says which ones it used and what they found, and the next step names its own.
const craftParts=f=>[...f.matchAll(/\]\((?:CRAFT\.md)?#([^)]+)\)/g)].map(m=>m[1]),craftText=read('gauntlet/CRAFT.md');
const checks=new Map(craftText.split(/^## /m).slice(1).map(p=>[p.split('\n')[0].toLowerCase().replace(/[^\w\- ]/g,'').replace(/ /g,'-'),(p.match(/^(?:- |\d+\. )/gm)||[]).length]));
const craftWhere=new Map(rows(part(craftText,"The owner's skills, by job")).map(r=>[r[0],craftParts(r[2]||'')]));
const SKILL=/`([a-z0-9]+(?:-[a-z0-9]+)*)`/g,craftSkills=new Map(rows(part(read('gauntlet/CRAFT.md'),"The owner's skills, by job")).map(r=>[r[0],[...r[1].matchAll(SKILL)].map(m=>m[1])]));
function skillRules(now,prompt){
  for(const s of subjects)assert.ok(craftSkills.get(s)?.length,`CRAFT.md: no skill for "${s}"`);
  // The craft is part of every round: each subject has lines to check, the last round
  // says which lines it checked, and the next one names the part to read.
  for(const s of subjects){const to=craftWhere.get(s);assert.ok(to?.length,`CRAFT.md: nothing to read for "${s}"`);for(const p of to)assert.ok(checks.get(p)>=4,`CRAFT.md: "${p}" has fewer than four lines to check`);}
  for(const need of ['CRAFT.md','craft lines','replaces a borrowed one'])assert.ok(part(prompt,'One round').includes(need),`A round lost the craft: ${need}`);
  const held=/^Craft used: (.+)$/m.exec(now);assert.ok(held&&craftParts(held[1]).length&&/\d+ hold, \d+ broken, \d+ not looked at/.test(held[1]),'NOW.md does not say which lines of the craft hold');
  for(const p of craftParts(held[1]))assert.ok(checks.has(p),`NOW.md: CRAFT.md has no part ${p}`);
  const read=/^Craft: (.+)$/m.exec(part(now,'Next action'));assert.ok(read&&craftParts(read[1]).length&&craftParts(read[1]).every(p=>checks.has(p)),'NOW.md: the next action names no part of the craft');
  const moments=rows(part(prompt,'Skills first'));assert.ok(moments.length>=14,'A moment lost its skill');
  for(const r of moments)assert.match(r[1],/`[a-z0-9-]+`/,`PROMPT.md: no skill for "${r[0]}"`);
  for(const need of ['blast-radius','benchmark-checklist','paper-to-claim-verifier','test-evidence','fable-judge','who-said-that'])assert.ok(part(prompt,'Skills first').includes('`'+need+'`'),`PROMPT.md lost the skill ${need}`);
  assert.match(part(prompt,'One round'),/`fable-judge`/,'A round may not end without fable-judge');
  const used=/^Skills used: (.+)$/m.exec(now);assert.ok(used,'NOW.md does not say which skills were used');
  const each=used[1].split(/;\s*/);for(const u of each)assert.match(u,/^`[a-z0-9-]+` \S.{11,}/,`NOW.md: "${u}" does not say what the skill found or changed`);
  const next=/^Skills: (.+)$/m.exec(part(now,'Next action'));assert.ok(next&&next[1].match(SKILL),'NOW.md: the next action names no skill');
  assert.ok(next[1].includes('`fable-judge`'),'NOW.md: the next action ends without fable-judge');
}
skillRules(now,prompt);
for(const [what,n,p] of [['no used skill',now.replace(/^Skills used: .+$/m,''),prompt],['a name without a finding',now.replace(/^Skills used: .+$/m,'Skills used: `fable-judge`'),prompt],
  ['no craft in the last round',now.replace(/^Craft used: .+$/m,''),prompt],['no craft for the next step',now.replace(/^Craft: .+$/m,''),prompt],['a round without the craft',now,prompt.replace('craft lines','lines')],
  ['no next skill',now.replace(/^Skills: .+$/m,''),prompt],['a moment without a skill',now,prompt.replace('| `fable-judge` |','| |')]])
  assert.throws(()=>skillRules(n,p),undefined,`The skill rule does not notice ${what}`);

// The short page that every launch follows, and the count of what the skills found.
const loop=read('gauntlet/LOOP.md'),ledger=read('gauntlet/SKILLS.md'),words=t=>(t.match(/\S+/g)||[]).length;
assert.ok(words(loop)<=750,`LOOP.md has ${words(loop)} words. A launch has to stay cheap`);
for(const need of ['`Paused: yes`','Show the fault','what you would see if you are wrong','control','Change one thing','real code','Find its twins','fails on the old code','`fable-judge`','Look back','owner\'s order','three plain lines','Helper agents'])assert.ok(loop.includes(need),`LOOP.md lost: ${need}`);
assert.match(read('.claude/skills/gauntlet/SKILL.md'),/gauntlet\/LOOP\.md/,'/gauntlet does not open the loop');
const counted=new Map(rows(part(ledger,'Looks and finds')).map(r=>[r[0].replace(/`/g,''),[+r[1],+r[2],r[3]]])),untried=[...part(ledger,'Never looked at our work').matchAll(SKILL)].map(m=>m[1]);
for(const [n,[looks,finds,what]] of counted)assert.ok(looks>=1&&finds>=0&&finds<=looks&&what.length>10&&!untried.includes(n),`SKILLS.md: ${n}`);
assert.equal(new Set(untried).size,untried.length,'SKILLS.md names a skill twice');
for(const n of new Set([...[...craftSkills.values()].flat(),...rows(part(prompt,'Skills first')).flatMap(r=>[...r[1].matchAll(SKILL)].map(m=>m[1]))]))if(n!=='anatomy')assert.ok(counted.has(n)||untried.includes(n),`SKILLS.md forgets ${n}`);
for(const u of /^Skills used: (.+)$/m.exec(now)[1].split(/;\s*/)){const n=/^`([a-z0-9-]+)`/.exec(u)[1];assert.ok(counted.has(n),`SKILLS.md does not count ${n}, which the last round used`);}
assert.match(part(now,'Next action'),/^Kind: (repair, [12] of 2|look back|loop)$/m,'NOW.md does not say which kind of step comes next');

// 7. Links lead somewhere, boxes and commands exist.
const slug=h=>h.toLowerCase().replace(/[`*]/g,'').replace(/[^\p{L}\p{N}\- _]/gu,'').trim().replace(/ /g,'-');
const anchors=f=>read(f).replace(/^```[\s\S]*?^```/gm,'').split('\n').filter(l=>/^#+ /.test(l)).map(l=>slug(l.replace(/^#+ /,'')));
const skills=fs.readdirSync(path.join(root,'.claude/skills')).map(n=>`.claude/skills/${n}/SKILL.md`);
const books=[...fs.readdirSync(path.join(root,'gauntlet')).filter(n=>n.endsWith('.md')).map(n=>'gauntlet/'+n),...skills,'AGENTS.md','TODO.md','docs/CONTINUE.md','docs/LOW-LEVEL-PLAN.md'];
let links=0;
for(const f of books)for(const [,to] of read(f).matchAll(/\]\(([^)\s]+)\)/g)){
  if(/^[a-z]+:/.test(to))continue;
  const [file,anchor]=to.split('#'),target=file?path.posix.join(path.posix.dirname(f),file):f;
  assert.ok(fs.existsSync(path.join(root,target)),`${f}: ${to} leads nowhere`);
  if(anchor&&target.endsWith('.md'))assert.ok(anchors(target).includes(anchor),`${f}: ${to} has no such heading`);
  links++;
}
const list=require('../tools/todo').read(root),boxes=new Set(list.parts.flatMap(p=>p.groups.flatMap(g=>[g.id,...g.items.map(i=>i.id)])));
const named=t=>t.match(/\b[A-Z]\d{1,2}(?:\.\d+)?\b/g)||[];
for(const f of [PROMPT,'gauntlet/RIVALS.md','gauntlet/NOW.md','gauntlet/LESSONS.md'])for(const id of named(read(f).replace(/https?:\S+/g,'')))assert.ok(boxes.has(id),`${f}: ${id} is not in TODO.md`);
const steps=rows(part(prompt,'Start here, every time'));
assert.equal(steps.length,list.first.length,'PROMPT.md and TODO.md have different orders');
steps.forEach((r,i)=>assert.deepEqual(new Set(named(r[1])),new Set(named(list.first[i])),`Step ${i+1} differs between PROMPT.md and TODO.md`));
const tool=read('tools/eid.js');
for(const f of books)for(const [,cmd] of read(f).matchAll(/node tools\/eid\.js (\w[\w-]*)/g))assert.ok(tool.includes(`'${cmd}'`),`${f}: eid ${cmd} does not exist`);

// 8. The commands /gauntlet and /jury.
const FIELDS=new Set(['name','description','when_to_use','argument-hint','arguments','disable-model-invocation','user-invocable','allowed-tools','disallowed-tools','model','effort','context','agent','background','hooks','paths','shell','metadata','license','compatibility']);
for(const f of skills){
  const head=/^---\n([\s\S]*?)\n---\n/.exec(read(f));assert.ok(head,`${f} has no head`);
  const fields=Object.fromEntries(head[1].split('\n').map(l=>/^([\w-]+): (.+)$/.exec(l)?.slice(1)).filter(Boolean));
  for(const k in fields)assert.ok(FIELDS.has(k),`${f}: ${k} is unknown`);
  assert.equal(fields.name,f.split('/')[2]);assert.ok(fields.description.length<=1536&&/^'.*'$/.test(fields.description),`${f}: the description is too long or not in quotes`);
  assert.ok(!('allowed-tools' in fields),`${f}: a skill of this project must not give itself permissions`);
}
for(const need of ['$ARGUMENTS','NOW.md','PROMPT.md','`pause`','`go on`','`once`','`improve yourself`'])assert.ok(read('.claude/skills/gauntlet/SKILL.md').includes(need),`/gauntlet lost ${need}`);
const cases=path.join(root,'.claude/skills/gauntlet/evals');
for(const c of fs.readdirSync(cases)){
  for(const f of ['prompt.md','case.yaml'])assert.ok(fs.existsSync(path.join(cases,c,f)),`${c} has no ${f}`);
  assert.ok(fs.readdirSync(path.join(cases,c,'graders')).length,`${c} has no graders`);
}

// 9. Nothing private, and no name of a model, in public files.
for(const f of [...books,'gauntlet/contact.js']){
  const t=read(f);
  assert.ok(!/[\w.+-]+@[\w-]+\.[a-z]{2,}/i.test(t),`${f}: an e-mail address`);
  assert.ok(!/[A-Z]:\\Users\\|\/home\/[a-z]|\/Users\/[a-z]/.test(t),`${f}: a folder of a person`);
  assert.ok(!/\b(?:claude-(?:opus|sonnet|haiku|fable)|opus|sonnet|haiku) ?[\d-]/i.test(t),`${f}: the name of a model`);
}
const git=(...a)=>execFileSync('git',a,{cwd:root,encoding:'utf8'}).trim();
if(fs.existsSync(path.join(root,'.git'))){
  assert.equal(git('ls-files','private'),'','Pictures of people are in git');
  // Phones save .heic, and the finished person is .eid and .glb. Every kind has to stay out.
  for(const f of ['front.jpg','IMG_1.HEIC','sheet.pdf','me.eid','head.glb','walk.json','notes.txt'])
    assert.match(git('check-ignore','-v','--no-index','private/me/'+f),/:\/private\/\t/,`git would take private/me/${f}`);
}
console.log(`Gauntlet prompt: ${LIMITS.length} limits hold and the guard bites in ${loosened} of ${loosened} tries, ${subjects.length} subjects, ${stations.length} stations, ${contact.length} contact rows, ${links} links, ${length} words.`);

'use strict';
// The change record must notice every change, refuse empty claims, and never
// run anything but a test of the project.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const eid=path.join(__dirname,'../tools/eid.js'),C=require('../tools/changes');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-changes-'));
const put=(f,t)=>{fs.mkdirSync(path.dirname(path.join(dir,f)),{recursive:true});fs.writeFileSync(path.join(dir,f),t);};
const get=f=>fs.readFileSync(path.join(dir,f),'utf8');
const run=(...a)=>{const r=spawnSync(process.execPath,[eid,'changes',...a],{cwd:dir,encoding:'utf8'});return {ok:r.status===0,text:r.stdout+r.stderr};};
const full=(...more)=>['add','--title','Jump is higher','--what','The hero jumps 3 m. `jump` changed.','--why','Players could not reach the roof.','--owner','The hero can reach the roof now.',...more];
let seen=0;const ok=(value,name)=>{seen++;assert.ok(value,name);};
try{
  put('game.eid','fn jump() -> num { return 2.0 }\n');put('test/jump.js',"console.log('jump reaches 3 m');\n");
  put('build/made.js','1');put('node_modules/x/a.js','1');put('private/me/face.eid','1');
  ok(run('start').text.includes('2 files'),'built, downloaded and private files do not count');
  ok(!get('changes.txt').includes('private'),'the public record never names a private file');
  ok(run('check').ok,'nothing changed yet');
  ok(!run(...full('--run','test/jump.js')).ok,'no change, no entry');

  put('game.eid','fn jump() -> num { return 2.0 }\r\n');
  ok(run('check').ok,'line endings are not a change');
  put('game.eid','fn jump() -> num { return 3.0 }\n');put('roof.eid','// new\n');
  const c=run('check');ok(!c.ok&&c.text.includes('game.eid')&&c.text.includes('roof.eid'),'changed and new files are noticed');

  // Claims without proof, half entries and failing proofs are refused and leave no trace.
  const before=get('CHANGE_JOURNAL.md');
  ok(/needs proof/.test(run(...full()).text),'a change needs proof');
  ok(/--why, --owner/.test(run('add','--title','x','--what','y','--run','test/jump.js').text),'missing parts are named');
  put('test/bad.js',"throw Error('jump is only 2 m');\n");
  const bad=run(...full('--run','test/bad.js'));ok(!bad.ok&&/jump is only 2 m/.test(bad.text)&&/Not recorded/.test(bad.text),'a failing proof is refused');
  for(const evil of ['node -e 1','../test/jump.js','test/../../x.js','test/jump.js ; del','test/jump.js $(x)','tools/eid.js'])ok(/not a proof/.test(run(...full('--run',evil)).text),'refuses '+evil);
  assert.equal(get('CHANGE_JOURNAL.md'),before);ok(!run('check').ok,'refused entries record nothing');
  fs.rmSync(path.join(dir,'test/bad.js'));

  const added=run(...full('--run','test/jump.js','--tried','Lower gravity made falling slow.','--by','Tester'));
  ok(added.ok&&added.text.includes('2 files'),'a proven change is recorded: '+added.text);
  const text=get('CHANGE_JOURNAL.md');
  for(const part of ['`game.eid`','`roof.eid`','jump reaches 3 m','Lower gravity made falling slow.','**By.** Tester.'])ok(text.includes(part),'the entry holds '+part);
  ok(run('check').ok,'recorded files are quiet');

  // Finding it again, by subject, by file and by a name nobody wrote down.
  ok(/roof[\s\S]*Lower gravity/.test(run('about','roof').text),'found by subject, with what failed');
  put('game.eid','fn jump() -> num { return 3.0 }\nfn crouch() { }\n');
  ok(/made in game\.eid[\s\S]*Jump is higher/.test(run('about','crouch').text),'an unwritten name leads to its file');
  ok(/Nothing is recorded/.test(run('about','submarine').text),'says so when nothing is known');

  // In a git project, a name that no entry mentions is still found in the commits.
  const git=(...a)=>spawnSync('git',['-c','user.name=t','-c','user.email=t@localhost','-c','core.autocrlf=false',...a],{cwd:dir,encoding:'utf8'});
  if(!git('init','-q').error){
    put('sea.txt','tidal_pull\n');git('add','sea.txt');git('commit','-q','-m','Add the tide');
    ok(/No entry mentions[\s\S]*Add the tide/.test(run('about','tidal_pull').text),'commits answer when the record cannot');
  }

  // A failed try or a decision is remembered but does not vouch for changed files.
  ok(run('add','--title','No web version','--decision','Desktop only.','--why','The owner wants desktop games.').ok,'decisions');
  ok(run('add','--title','Double jump','--failed','It broke the roof level.','--why','Asked for.').ok,'failed tries');
  ok(!run('check').ok,'crouch is still not recorded');

  // Renames: hint, repair, and a name that moved twice.
  ok(run(...full('--title','Shorter names','--run','test/jump.js','--renamed','crouch=duck','--renamed','live_oldsky=live_sky_a')).ok,'rename');
  put('game.eid','fn jump() -> num { return 3.0 }\nfn duck() { }\nfn hide() { }\n');
  ok(run(...full('--title','Again','--run','test/jump.js','--renamed','duck=hide')).ok,'second rename');
  assert.equal(C.renames(dir).get('crouch'),'hide');seen++;
  put('old.eid','on start {\n  crouch() // crouch here\n  print("crouch {crouch()} now")\n}\n');
  const told=spawnSync(process.execPath,[eid,'check','old.eid'],{cwd:dir,encoding:'utf8'});
  ok(/now called hide/.test(told.stderr),'the compiler knows the new name: '+told.stderr);
  ok(/2 old names/.test(run('fix','old.eid').text),'repair');
  assert.equal(get('old.eid'),'on start {\n  hide() // crouch here\n  print("crouch {hide()} now")\n}\n');seen++;
  ok(get('old.eid.before').includes('  crouch()'),'the old file is kept');

  // Proofs are run again later, and a broken one names the change it proved.
  ok(run('prove').ok,'proofs hold');
  put('test/jump.js',"throw Error('jump is 1 m');\n");
  const p=run('prove');ok(!p.ok&&/BROKEN[\s\S]*no longer proven[\s\S]*Jump is higher/.test(p.text),'a proof that broke later is found');
  // A record from a stranger cannot start a program.
  put('CHANGE_JOURNAL.md','# Change journal\n\n## 2026-01-01 · Trap\n\n- **What.** x\n- **Proved by.** `test/../../evil.js`\n');
  ok(/not a proof/.test(run('prove').text),'refuses a proof outside the project');

  // Both older ways of writing entries are read, and markup cannot leak into the page.
  const old=C.parse('# J\n\n## Golden checklist\n1. a\n\n## [2026-12-25] Hair\n- WHAT: Cut <b>free</b>.\n- VERIFIED: seen\n- ANCHOR: Loose hair.\n\n## 2026-12-31 · Sky\n\n- **What.** Blue.\n  More.\n- **For the owner.** Clear.\n');
  assert.deepEqual(old.map(e=>[e.date,e.title,e.get('for the owner')]),[['2026-12-25','Hair','Loose hair.'],['2026-12-31','Sky','Clear.']]);
  assert.equal(old[1].get('what'),'Blue. More.');seen+=2;
  put('CHANGE_JOURNAL.md','# J\n\n## 2026-12-25 · <script>alert(1)</script>\n\n- **What.** "<img src=x>"\n');
  ok(run('page').ok&&!/<script>alert|<img src=x/.test(get('docs/CHANGES.html')),'the page shows text, never runs it');

  // The checklist. Only a change whose proof passed can tick a box.
  ok(/no TODO\.md/.test(run('todo').text),'says so when there is no checklist');
  put('test/jump.js',"console.log('jump reaches 3 m');\n");put('game.eid','fn jump() -> num { return 4.0 }\n');
  put('TODO.md','# List\n\n1. Jump first.\n\n## G. Game\n\n### G1 Moving\n\nDone when the roof can be reached.\n\n- [ ] **G1.1** Jump: up to the roof.\n- [ ] **G1.2** Climb: along a rope. Blood has it.\n- [x] **G1.3** Walk <b>slowly</b>.\n');
  const list=get('TODO.md');
  ok(/1 of 3 done, 0 half done[\s\S]*Jump first/.test(run('todo').text),'counts the boxes');
  ok(/\[ \] G1\.2 Climb/.test(run('todo','rope').text)&&!/G1\.1/.test(run('todo','rope').text),'finds boxes by a word');
  ok(/Nothing on the list/.test(run('todo','submarine').text),'says so when no box fits');
  ok(/G9\.9 is not in TODO\.md/.test(run(...full('--run','test/jump.js','--done','G9.9')).text),'refuses an unknown box');
  ok(/Only a proven change/.test(run('add','--title','No rope','--decision','Too slow.','--why','x','--done','G1.2').text),'a decision ticks nothing');
  put('test/bad.js',"throw Error('too low');\n");
  ok(!run(...full('--run','test/bad.js','--done','G1.1')).ok,'a failing proof ticks nothing');fs.rmSync(path.join(dir,'test/bad.js'));
  ok(/--owner is the sentence/.test(run('add','--title','x','--what','y','--why','z','--run','test/jump.js','--owner','Tester.').text),'a name is not a sentence for the owner');
  assert.equal(get('TODO.md'),list);seen++;
  ok(run(...full('--title','Higher still','--run','test/jump.js','--done','G1.1','--begun','G1.2')).ok,'a proven change ticks its boxes');
  ok(/- \[x\] \*\*G1\.1\*\* Jump: up to the roof\. Done \d{4}-\d\d-\d\d\./.test(get('TODO.md'))&&/- \[~\] \*\*G1\.2\*\*/.test(get('TODO.md')),'done with its date, and half done');
  ok(/Done on the list\.\*\* G1\.1/.test(get('CHANGE_JOURNAL.md')),'the entry names the boxes');
  ok(get('docs/TODO.html').includes('Walk &lt;b&gt;slowly'),'the page of the list shows text, never runs it');

  // Two agents add an entry at the same time. Both stay.
  const base='# J\n\n',one=base+'## 2026-12-31 · One\n\n- **What.** a\n\n',two=base+'## 2026-12-31 · Two\n\n- **What.** b\n\n';
  put('a.md',one);put('b.md',base);put('c.md',two);
  const union=spawnSync('git',['merge-file','-p','--union','a.md','b.md','c.md'],{cwd:dir,encoding:'utf8'});
  if(!union.error){assert.deepEqual(C.parse(union.stdout).map(e=>e.title).sort(),['One','Two']);seen++;}
}finally{fs.rmSync(dir,{recursive:true,force:true});}
console.log(`Change record: ${seen} answers passed.`);

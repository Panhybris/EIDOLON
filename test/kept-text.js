'use strict';
// A text must stay what it was for as long as anything holds it, however many
// other texts are made meanwhile, and a long text must never lose its end.
// Before, only a text made right where it was put away was copied to a safe
// place. One that came from a function, an "if" or a struct was overwritten
// after about 64 KB of other texts, and 3,000 letters came back as 2,442.
const E=require('../src/node'),assert=require('node:assert/strict');
const head=`let g:text="G"
let note:text=""
struct Tag { name:text="tag"  n:int=0 }
enum Side { Left Right }
array names: text[8]
array lots: text[20000]
array tags: Tag[4]
object Crate {
  label:text="crate"
  fn title(n:int)->text { return "{label} {n}" }
}
object Loud {
  word:text="loud {1}"
  on start {
    noise()
    g="from Loud {word}"
    wait 0.1
    noise()
  }
}
fn label(n:int)->text { return "item {n}" }
fn same(t:text)->text { return t }
fn first<T>(a:T,b:T)->T { return a }
fn noise() { for i in 0..9000 { let c = char_count("noise number {i}") } }
fn loud(n:int)->bool {
  noise()
  return char_count("loud {n}")>n
}
fn hold_arg(t:text)->text {
  noise()
  return "{t}"
}
fn keep_old(t:text)->text {
  g="changed {2}"
  noise()
  return t
}
fn keep_spawn(t:text)->text {
  spawn Loud
  return t
}
fn slowly() {
  let k="slow {3}"
  noise()
  wait 0.1
  g=k
}
fn keep_wait(t:text)->text {
  background { slowly() }
  return t
}
fn keep_cut(t:text,from:text)->text {
  for i in 0..9000 { let c = substring(from,0,5) }
  return t
}
fn join(a:text,ok:bool,b:text)->text { return "{a}/{ok}/{b}" }
fn store(t:text) { g=t }
fn pick(n:int)->text {
  if n>3 { return "big {n}" }
  return "small {n}"
}
fn side(s:Side,n:int)->text {
  return match s {
    Side.Left => "left {n}"
    Side.Right => label(n)
  }
}
fn deep(n:int)->text {
  if n==0 { return "." }
  let mine="<{n}"
  let inner=deep(n-1)
  return mine+inner+">"
}
fn letters(n:int)->text {
  let t=""
  for i in 0..n { t=t+"{i%10}" }
  return t
}
`;
const cases={
  'let, from a function':['let a=label(1)|noise()|log a','item 1'],
  'let, made in place':['let a="item {1}"|noise()|log a','item 1'],
  'let, from an if':['let a=if 1<2 then label(1) else "no"|noise()|log a','item 1'],
  'let, from an if of made texts':['let n=1|let a=if n<2 then "x{n}" else "y{n}"|noise()|log a','x1'],
  'let, from a match':['let a=side(Side.Left,3)|let b=side(Side.Right,4)|noise()|log a+b','left 3item 4'],
  'let, from a generic function':['let a=first("one {1}","two {2}")|noise()|log a','one 1'],
  'local set again':['let a=""|a=label(1)|noise()|log a','item 1'],
  'local added to':['let a=label(1)|a+="!"|noise()|a+="?"|noise()|log a','item 1!?'],
  'global':['g=label(1)|noise()|log g','item 1'],
  'list':['names[2]=label(1)|noise()|log names[2]','item 1'],
  'list, place from a call':['names[2]="here {1}"|noise()|log names[char_count("{10}")]','here 1'],
  'struct, made in place':['let t:Tag=Tag{name:"T{1}"}|noise()|log t.name','T1'],
  'struct, from a function':['let t:Tag=Tag{name:label(1)}|noise()|log t.name','item 1'],
  'struct field':['let t:Tag=Tag{}|t.name=label(1)|noise()|log t.name','item 1'],
  'list of structs':['tags[1]=Tag{name:label(7),n:2}|tags[2].name="two {2}"|noise()|log tags[1].name+tags[2].name','item 7two 2'],
  'object':['let c=spawn Crate at (1,2) { label=label(5) }|noise()|log c.label','item 5'],
  'object changed':['let c=spawn Crate|c.label="red {1}"|noise()|log c.label+" "+c.title(4)','red 1 red 1 4'],
  'object function':['let c=spawn Crate|let a=c.title(3)|noise()|log a','crate 3'],
  'argument':['log hold_arg("item {1}")','item 1'],
  'argument from a function':['log hold_arg(label(1))','item 1'],
  'argument, its global changes':['g="old {1}"|log keep_old(g)+g','old 1changed 2'],
  'argument, a later one makes texts':['let a=label(1)|log join(a,loud(1),hold_arg("z{2}"))','item 1/1/z2'],
  'argument, a later "and" makes texts':['let a=label(1)|log join(a,1<2 and loud(1),a)','item 1/1/item 1'],
  'argument, a new object makes texts':['log keep_spawn("own {1}")+" "+g','own 1 from Loud loud 1'],
  'argument, waiting code makes texts':['log keep_wait("own {1}")','own 1'],
  'argument, the host makes texts':['log keep_cut("own {1}","outside {2}")','own 1'],
  'argument put away':['store("item {1}")|noise()|log g','item 1'],
  'through a function':['let a=same("item {1}")|noise()|log a','item 1'],
  'two returns':['let a=pick(5)|let b=pick(1)|noise()|log a+b','big 5small 1'],
  'parts of one text':['log label(1)+hold_arg("z")+label(2)','item 1zitem 2'],
  'compared':['log if label(1)==hold_arg(label(1)) then "same" else "different"','same'],
  'a call in a call':['let a=same(same(label(1))+same("b{2}"))|noise()|log a','item 1b2'],
  'calls inside calls':['log deep(6)','<6<5<4<3<2<1.>>>>>>'],
  'from the host':['let s="alpha beta {3}"|let a=substring(s,0,5)|let b=part_at(s," ",1)|let c=trim("  c{1} ")|noise()|log a+b+c+s','alphabetac1alpha beta 3'],
  'one letter at a time':['let t=letters(900)|noise()|log "{char_count(t)} {substring(t,890,900)}"','900 0123456789'],
};
// Too much for the mode where every new text moves all others.
const crowds={
  '20000 different texts put away':['let a="first {1}"|for i in 0..20000 { g="kept number {i}" }|let b="later {1}"|noise()|log a+b','first 1later 1'],
  '400 KB put away':['let a="first {1}"|let w=letters(130)|for i in 0..3000 { g="{i} {w}" }|log a','first 1'],
  '9000 different in a list':['for i in 0..9000 { lots[i]="entry {i}" }|noise()|let bad=0|for i in 0..9000 { if lots[i]!="entry {i}" { bad+=1 } }|log "{bad} changed"','0 changed'],
  '20000 alike in a list':['for i in 0..20000 { lots[i]="cell of a kind {i%10}" }|noise()|let bad=0|for i in 0..20000 { if lots[i]!="cell of a kind {i%10}" { bad+=1 } }|log "{bad} changed"','0 changed'],
  '3000 letters, 60 times':['let bad=0|for i in 0..60 { if char_count(letters(3000))!=3000 { bad+=1 } }|log "{bad} cut"','0 cut'],
  '131075 letters':['let t="0123456789abcdef"|while char_count(t)<60000 { t=t+t }|let long="{t}{t}end"|noise()|log "{char_count(t)} {char_count(long)} {substring(long,131060,131075)}"','65536 131075 456789abcdefend'],
};
const on=code=>`on start {\n  ${code.split('|').join('\n  ')}\n}`;
const all=table=>head+Object.entries(table).map(([,[code]],i)=>`fn case_${i}() {\n  ${code.split('|').join('\n  ')}\n}`).join('\n')+
  `\non start {\n${Object.keys(table).map((_,i)=>`  case_${i}()`).join('\n')}\n}`;
// Where every text moves all others, a few do what thousands do otherwise.
const few=src=>src.replaceAll('0..9000 { let c','0..30 { let c');
function check(table,opt,how,change=s=>s) {
  const got=E.run(change(all(table)),opt).log;
  const names=Object.keys(table);
  assert.deepEqual(got.map((v,i)=>names[i]+': '+v),names.map(n=>n+': '+table[n][1]),how);
}
for (const optimize of [true,false]) {
  check(cases,{optimize},'optimize '+optimize);
  check(crowds,{optimize},'optimize '+optimize);
}
// Each one again by itself, straight in "on start" and not in a function.
function alone(table,change=s=>s) {
  for (const [name,[code,want]] of Object.entries(table)) assert.deepEqual(E.run(change(head+on(code))).log,[want],'alone: '+name);
}
alone(cases);
alone(crowds);

// A program that goes on for a while: waiting code, objects, a hud, a save
// and a rewind, each with texts that stay and texts that come and go.
const long=head+`object Talker {
  said:text="nothing"
  on start {
    let mine="talker {self.x:0}"
    let k=label(7)
    wait 0.5
    said=mine+" {k}"
    parallel {
      wait 0.2
      wait 0.1
    }
    let more=mine+"!"
    wait 0.5
    said=said+more
  }
}
let turn=0
let kept:text=""
on start {
  kept="kept {1}"
  spawn Talker at (3,0)
  spawn Talker at (4,0)
}
always {
  turn+=1
  note=label(turn)
  noise()
}
hud { text "{kept} {note}" at (10,10) }
`;
function talk(g,steps) {
  for (let i=0;i<steps;i++) { g.step(); if (i%7===0) g.render(); }
  return [g.g('kept'),g.g('note'),...g.of('Talker').map(i=>g.p('said',i))];
}
const wanted=['kept 1','item 90','talker 3 item 7talker 3!','talker 4 item 7talker 4!'];
function whole(change=s=>s) {
  const src=change(long), g=E.run(src);
  talk(g,40);
  const saved=E.pack(g.game), held=E.shot(g.game);
  assert.deepEqual(talk(g,50),wanted);
  E.unshot(g.game,held);
  assert.deepEqual(talk(g,50),wanted,'after going back');
  const other=E.run(src);
  assert.equal(E.unpack(other.game,saved).ok,true);
  assert.deepEqual(talk(other,50),wanted,'after loading a save');
}
whole();

// Now every new text moves all the others, so one that is held anywhere the
// program forgot to look shows at once.
const calm=E.LIBS.core, rule='return heap_p + n + 8 > 262144 }';
assert.equal(calm.split(rule).length,2,'the rule for making room was renamed');
E.LIBS.core=calm.replace(rule,'return true }');
try {
  for (const optimize of [true,false]) check(cases,{optimize},'moving, optimize '+optimize,few);
  alone(cases,few);
  whole(few);
} finally { E.LIBS.core=calm; }

// When a text truly does not fit, the program stops and says where.
const stops=code=>{ try { E.run(head+on(code)); } catch (e) { return e; } assert.fail('This should have stopped: '+code); };
const first=head.split('\n').length;
let e=stops('let t="0123456789abcdef"|while true { t=t+t }');
assert.match(e.message,/no room for a text of 262144 bytes/);
assert.equal(e.line,first+2);
e=stops('let w=letters(100)|for i in 0..20000 { lots[i]="{i} {w}" }');
assert.match(e.message,/no room for a text/);
assert.equal(e.line,first+2);
e=stops('let a=deep(1000000)|log a');
assert.match(e.message,/keeps calling itself/);
// Packaged programs carry only parts of the runner. They stop as clearly.
{
  const Module=require('node:module'), pack=require('../tools/package-node');
  const packed=(code)=>{ const m=new Module('packed.cjs'); m.paths=[]; m._compile(pack(E,E.compile(head+on(code))),require('node:path').join(__dirname,'packed.cjs')); return m.exports.start(); };
  assert.deepEqual(packed(cases['let, from a function'][0]).log,[cases['let, from a function'][1]]);
  assert.throws(()=>packed('let t="0123456789abcdef"|while true { t=t+t }'),/no room for a text of 262144 bytes/);
  for (const name of ['../tools/package-node.js','../tools/build-game.js'])
    for (const list of require('node:fs').readFileSync(require.resolve(name),'utf8').match(/\[[^\]]*'headless'\]/g))
      assert.match(list,/'noRoom'/,name+' must carry E.noRoom');
}
console.log(`${Object.keys(cases).length+Object.keys(crowds).length} ways to keep a text, long texts, saves, going back and clear stops passed, also when every text moves.`);

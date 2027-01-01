'use strict';
// A text made inside another text. The outer text used to begin first, and a
// part that made its own text moved the one shared start: "A" + label(4) gave
// "item 4item 4" instead of "Aitem 4".
const E=require('../src/node'),assert=require('node:assert/strict');
const head=`let g:text="G"
let hits:int=0
struct Tag { name:text="tag" }
fn label(n:int)->text { return "item {n}" }
fn twice(t:text)->text { return "{t}{t}" }
fn deep(n:int)->text { if n==0 { return "." } return "<"+deep(n-1)+">" }
fn size_of(n:int)->int { return char_count("item {n}") }
fn bump()->int { hits+=1 return hits }
fn rename()->int { g="new {hits}" return 1 }
`;
const cases=[
  ['"A"+label(4)','Aitem 4'],
  ['label(4)+"A"','item 4A'],
  ['"first {label(3)} last"','first item 3 last'],
  ['"size {size_of(3)} end"','size 6 end'],
  ['"a"+name+"b"+n+"c"','aAdab4c'],
  ['"{label(1)}|{label(2)}|{label(3)}"','item 1|item 2|item 3'],
  ['twice("x{n}")','x4x4'],
  ['twice(twice("x{n}")+"-")','x4x4-x4x4-'],
  ['deep(3)','<<<.>>>'],
  ['"{n>3}:{label(5)}:{1.25:2}"','1:item 5:1.25'],
  ['"{if n>3 then label(6) else label(7)}!"','item 6!'],
  ['"["+t.name+"]"','[T4]'],
  ['"{vec(1,2)} {label(8)}"','1, 2 item 8'],
  ['"é{label(1)}世界"','éitem 1世界'],
  ['char_count("a{n}b")','3'],
  // Parts are worked out once each, from left to right.
  ['"{hits}{bump()}{bump()}{hits}"','0122'],
  ['"{g}{rename()}{g}"','G1new 2'],
];
const body=cases.map(([code])=>'  log '+code).join('\n');
const program=head+`on start {\n  let n=4\n  let name="Ada"\n  let t:Tag=Tag{name:"T{n}"}\n${body}\n}`;
for (const optimize of [true,false]) {
  const got=E.run(program,{optimize}).log;
  assert.deepEqual(got.map((v,i)=>cases[i][0]+' = '+v),cases.map(([code,want])=>code+' = '+want),'optimize '+optimize);
}

// Random nesting against the same expression in JavaScript.
let seed=20270101;
const draw=n=>{ seed=Math.imul(seed^seed>>>15,0x2c1b3c6d)+0x9e3779b9|0; return (seed>>>0)%n; };
function tree(depth) {
  const k=depth?draw(6):draw(3),i=draw(90);
  if (k===0) { const s=['a','é','<b>','世'][draw(4)]; return [`"${s}"`,s]; }
  if (k===1) return [`label(${i})`,'item '+i];
  if (k===2) return ['name','Ada'];
  const a=tree(depth-1),b=tree(depth-1);
  if (k===3) return [`(${a[0]}+${b[0]})`,a[1]+b[1]];
  if (k===4) return [`twice(${a[0]})`,a[1]+a[1]];
  return [`join(${a[0]},${i},${b[0]})`,`${a[1]}[${i}]${b[1]}`];
}
const trees=Array.from({length:120},()=>tree(4));
const many=head+'fn join(a:text,i:int,b:text)->text { return "{a}[{i}]{b}" }\non start {\n  let name="Ada"\n'+trees.map(([code])=>'  log '+code).join('\n')+'\n}';
const made=E.run(many).log;
assert.equal(made.length,trees.length);
trees.forEach(([code,want],i)=>assert.equal(made[i],want,code));
console.log(`${cases.length} nested texts, with and without the optimizer, and ${trees.length} random ones match JavaScript.`);

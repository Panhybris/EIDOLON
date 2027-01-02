'use strict';
// A text with values can hold a line break, a tab and curly brackets: \n \t \{ \}. Before,
// "one\ntwo" was written out with the backslash, and a program could not write a file of several
// lines from one text. Every other backslash stays, and so does a whole Windows path.
const E=require('../src/node'),assert=require('node:assert/strict');
const B='\\',cases=[
  [`"one${B}ntwo"`,'one\ntwo'],
  [`"${B}n"`,'\n'],
  [`"${B}n${B}n{n}${B}n"`,'\n\n4\n'],
  [`"{n}${B}n{n+1}"`,'4\n5'],
  [`"a${B}tb"`,'a\tb'],
  [`"fn ${B}{ return {n} ${B}}"`,'fn { return 4 }'],
  [`"${B}{n${B}}"`,'{n}'],
  [`"${B}{{n}${B}}"`,'{4}'],
  [`"{1.25:1}${B}n"`,'1.3\n'],
  [`"é${B}n世界"`,'é\n世界'],
  // what has no meaning stays as it was typed
  [`"50${B}%"`,`50${B}%`],
  [`"${B}"`,B],
  [`"a${B}"`,`a${B}`],
  // a path of Windows keeps every backslash, also with a value in it
  [`"C:${B}new${B}table.csv"`,`C:${B}new${B}table.csv`],
  [`"C:${B}new${B}{n}.csv"`,`C:${B}new${B}4.csv`],
  [`"${B}${B}server${B}new"`,`${B}${B}server${B}new`],
  // the two ways to write several lines are one text
  [`if "a${B}nb" == rows then "same" else "other"`,'same'],
  [`line_count("a${B}nb${B}nc")`,'3'],
  [`line_at("a${B}nb",1)`,'b'],
  [`char_count("${B}n${B}t")`,'2'],
];
const source=`const rows="""a\nb"""\nconst SPLIT="x${B}ny"\nlet kept:text="k${B}nk"\non start {\n  let n=4\n${cases.map(([c])=>'  log '+c).join('\n')}\n  log SPLIT\n  log kept\n}`;
const want=[...cases.map(c=>c[1]),'x\ny','k\nk'];
for(const optimize of [true,false]){
  const got=E.run(source,{optimize}).log;
  assert.deepEqual(got.map((v,i)=>[cases[i]?.[0],v]),want.map((v,i)=>[cases[i]?.[0],v]),'optimize '+optimize);
}
// Old sources that are reviewed in the legacy edition keep the old result.
assert.equal(E.run(`on start { log "one${B}ntwo" }`,{edition:'legacy'}).log[0],`one${B}ntwo`);
// On the screen of a live game every line is a row of its own, and an empty one leaves its place.
const live={cmds:[]};E.run(`on start {\n  let n=3\n  live_hud_text("a${B}n${B}nb {n}", 10, 20, 10, "ffffff", 1, 0)\n  live_hud_text("one", 1, 2, 10, "ffffff", 1, 0)\n}`,{live});
assert.deepEqual(live.cmds.filter(c=>c[0]==='hud_text').map(c=>[c[1],c[2],c[3]]),[['a',10,20],['b 3',10,46],['one',1,2]]);
// A mistake behind a line break is still shown in the line where it stands.
assert.throws(()=>E.run(`on start {\n  log "a${B}nb {oops}"\n}`),e=>/oops/.test(e.message)&&e.line===2);
console.log(`Line breaks passed: ${want.length} texts, two ways of compiling.`);

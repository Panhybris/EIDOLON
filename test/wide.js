'use strict';
// A wide thing in a flat game is felt, however wide it is, and it never takes the
// place of a small one. Before, it was left out without a word when it covered
// more squares than the game had room for.
const assert=require('node:assert/strict'),E=require('../src/node');
const BALLS='for i in 0..40 { spawn Ball at (i*30-600, -300-(i%4)*30) }';
let count=0;
// How many of the balls are below the top of the ground at the end?
function fallen({floor='20000 x 20',cap=64,tick=60,ball=10,start='',spawn='spawn Floor at (0,0)',below=0}) {
  const g=E.run(`game "Wide" { size 640 x 360 capacity ${cap} tick ${tick} }
object Floor { shape box ${floor} fixed }
object Ball { shape circle ${ball} material iron }
let low = 0
let all = 0
on start { ${spawn} ${start||BALLS} }
always { low = 0  all = 0  for c in Ball { all += 1  if c.y > ${below} { low += 1 } } }`);
  g.step(4*tick);assert.ok(g.g('all')>0,'nothing fell, so nothing was tested');count++;return g.g('low');
}
assert.equal(fallen({}),0,'a floor 20,000 points wide is a ghost');
assert.equal(fallen({floor:'8400 x 20'}),0,'a floor that only just fits leaves no room for the balls');
assert.equal(fallen({floor:'2000 x 20',ball:3}),0,'small balls make small squares, and a floor of 2,000 points is a ghost');
assert.equal(fallen({spawn:'',start:BALLS+' spawn Floor at (0,0)'}),0,'the floor was made after the balls');
assert.equal(fallen({floor:'1000000000 x 20'}),0,'a thousand million points wide');
assert.equal(fallen({floor:'1e30 x 20'}),0,'a width that makes no sense');
assert.equal(fallen({start:BALLS+' spawn Floor at (0,-120)',below:-120}),0,'two wide floors, one above the other');
for(const tick of [20,240])assert.equal(fallen({tick}),0,tick+' pictures a second');
// More squares than an int can count. The top of this block is 500,000 points up.
assert.equal(fallen({floor:'1000000 x 1000000',start:'spawn Ball at (0,-500300)',below:-499990}),0,'a block of a million by a million');
assert.equal(fallen({floor:'60000 x 20000',cap:4096,start:'spawn Ball at (0,-10300)',below:-9990}),0,'thick ground in a large game');
// A wide zone that only notices still notices, once for each ball.
const zone=E.run(`game "Wide" { size 640 x 360 capacity 64 }
let n = 0
object Ball { shape circle 10 }
object Zone { shape box 20000 x 20 fixed sensor  on hit Ball { n += 1 } }
on start { spawn Zone at (0,0)  ${BALLS} }`);
zone.step(240);assert.equal(zone.g('n'),40,'a wide zone misses balls or counts them twice');count++;
console.log(`Wide things: ${count} cases, nothing falls through and nothing is counted twice.`);

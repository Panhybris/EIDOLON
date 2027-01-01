'use strict';
// Chemistry in flat worlds against the textbook: atoms, heat, pH and fuels.
const assert=require('node:assert/strict'),E=require('../src/node');
const beaker=(acid,base,water='H2O(l)')=>`use "science"
game "Beaker" { capacity 64 }
reaction neutral {
  HCl(aq) + NaOH(aq) -> NaCl(aq) + ${water}
  rate 1e7
}
object Flask {
  fixed
  size 10x10
  litres 1
  holds HCl ${acid}
  holds NaOH ${base}
}
let f: entity = none
let before: num = 0
let after: num = 0
let ph: num = 0
on start { f = spawn Flask at (100,100)  before = f.temperature }
every 0.1s { ph = ph_of(f)  after = f.temperature }
`;
function mix(acid,base){
  const g=E.run(beaker(acid,base));g.step(120);
  // Four substances in the order of the equation, in the flask, which is the first object.
  const mol=[...new Float64Array(g.mem.buffer,g.c.arrays.amt.a,8)].slice(4);
  const out={mol,before:g.g('before'),after:g.g('after'),ph:g.g('ph')};g.game.team?.stop();return out;
}
const near=(a,b,share,what)=>assert.ok(Math.abs(a-b)<=Math.abs(b)*share,`${what}: ${a}, textbook ${b}`);

// 0.05 mol react in a litre of water. Textbook: 55.8 kJ for each mole.
const r=mix(.1,.05),kJ=1000*4.184*(r.after-r.before)/.05/1000;
near(kJ,55.8,.05,'Heat of acid and base in kJ/mol');
near(r.ph,-Math.log10(.05),.01,'pH of what is left');
const [hcl,naoh,nacl,h2o]=r.mol,atoms={H:hcl+naoh+2*h2o,Cl:hcl+nacl,Na:naoh+nacl,O:naoh+h2o};
for(const [e,n] of Object.entries({H:.15,Cl:.1,Na:.05,O:.05}))assert.ok(Math.abs(atoms[e]-n)<1e-9,`${e} atoms: ${atoms[e]} of ${n} mol`);

// An equation that loses atoms is refused, and the right one is offered.
const src=beaker(.1,.05,'2 H2O(l)');
assert.throws(()=>E.run(src),e=>/isn't balanced/.test(e.message)&&E.show(e,src).includes('Balanced, it is: HCl + NaOH -> NaCl + H2O'));

// Energy of fuels, water leaving as steam, in MJ/kg.
for(const [f,mj] of [['CH4',50],['C3H8',46.35],['C2H6O',26.8]])near(E.chem.burn(f).joules/1e6,mj,.05,f);

const hot=mix(10,10).after-273.15,open=hot>101;
console.log(`Chemistry: heat ${kJ.toFixed(1)} kJ/mol, pH ${r.ph.toFixed(2)}, atoms kept, 3 fuels right.${open?` Known fault, still open: water reaches ${hot.toFixed(0)} °C and stays liquid.`:' Water boils at 100 °C.'}`);

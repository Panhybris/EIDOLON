// Validation for EIDOLON Spatial-Hash Crowd Engine (400 agents) & AI compiler fix-it hints.
'use strict';
const assert = require('node:assert/strict');
const E = require('../src/node.js');

// 1. 400-agent crowd separation & steering test
const crowdSrc = `
use "crowd"
on start {
  crowd_reset()
  for i in 0..400 {
    let gx = ((i % 20) - 10) * 0.45
    let gz = ((i / 20) - 10) * 0.45
    let id = crowd_spawn(gx, gz, 0.35, 2.2)
    crowd_set_goal(id, -gx * 0.5, -gz * 0.5)
  }
  assert crowd_count() == 400
  for step in 0..45 {
    crowd_step(1.0 / 60.0)
  }
  // Spot check no NaN / runaway displacement
  let nan_bad = 0
  for i in 0..400 {
    let x = crowd_x(i)
    let z = crowd_z(i)
    if x != x or z != z or abs(x) > 50.0 or abs(z) > 50.0 {
      nan_bad += 1
    }
  }
  assert nan_bad == 0
  log "ok crowd 400 agents"
}
`;
const t0 = performance.now();
const cr = E.run(crowdSrc);
const ms = (performance.now() - t0).toFixed(1);
assert.ok(cr.log.some(l => l.includes('ok crowd 400 agents')), 'Expected crowd success, got: ' + cr.log.join('\n'));
console.log(`ok crowd_step 400 agents x45 ticks (${ms} ms total)`);

// 2. AI fix-it hints for common foreign-language idioms
function expectHint(src, substr) {
  let caught = null;
  try { E.run(src); } catch (e) { caught = e; }
  assert.ok(caught, 'Expected error for: ' + src);
  assert.ok((caught.hint || '').includes(substr), `Expected hint containing "${substr}", got: ${JSON.stringify(caught.hint)} (msg=${caught.message})`);
}
expectHint('on start { if true && false {} }', "and");
expectHint('on start { if true || false {} }', "or");
expectHint('on start { let x = acos(0.5) }', "atan2");
expectHint('on update { let x = 1 }', "always");
console.log('ok all 4 AI compiler fix-it hints');
console.log('crowd_and_hints tests passed');

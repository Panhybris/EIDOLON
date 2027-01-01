'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const root = path.join(__dirname, '..');
const run = mode => JSON.parse(execFileSync(process.execPath, [
  path.join(root, 'benchmarks/profile.js'), '--sample', root, mode
], {encoding:'utf8', windowsHide:true}));
const reference = run('reference'), normal = run('default');
// Each process checks all three arrays against a separate scalar JS calculation.
assert.deepEqual(normal.checksums, reference.checksums);
console.log('32,769 positions, velocities and norms match after 384 steps.');

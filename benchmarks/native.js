'use strict';
// Same source, compiler, host, flags and linker as the standalone executable.
// The benchmark entry calls three exports inside one process to exclude startup.
const fs = require('node:fs'), path = require('node:path');
const [output, root = path.join(__dirname,'..')] = process.argv.slice(2);
if (!output) throw Error('Use node benchmarks/native.js OUTPUT.exe [compiler-root]');
const E = require(path.resolve(root,'src/node.js'));
const source = fs.readFileSync(path.join(__dirname,'particles.eid'),'utf8');
const c = E.compileKernel(source,['reset','advance','measure'],{simd:false,nativeLoops:true});
const harness = fs.readFileSync(path.join(__dirname,'native.c'),'utf8');
const result = require('../tools/native').link(E,c,output,'O3',() => [
  ...['displacement','velocity','energy'].map(k=>'#define '+k.toUpperCase()+' '+c.arrays[k].a),
  harness
].join('\n'));
console.log(JSON.stringify(result,null,2));

// Carry the compiled Wasm and the headless runtime in one Node script.
// Keep user data in a JSON payload, separate from the JavaScript source.
'use strict';
const fs = require('node:fs'), path = require('node:path');
module.exports = function packageNode(E,compiled) {
  const sources = ['standard','keep','hands','solid'].map(name =>
    fs.readFileSync(path.join(__dirname,'../src',name+'.js'),'utf8'));
  const api = ['linkModules','contractError','deep','noRoom','outside','where','show','headless']
    .map(name => 'E.' + name + ' = ' + E[name].toString() + ';');
  const { wasm, sourceFiles, stats, ...metadata } = compiled;
  const encoded = Buffer.from(JSON.stringify(metadata)).toString('base64');
  return [
    '#!/usr/bin/env node',
    "'use strict';",
    "const fs = require('node:fs'), path = require('node:path'), root = __dirname;",
    'const E = globalThis.EID = {};',
    ...sources, ...api,
    'E.KEYS = ' + JSON.stringify(E.KEYS) + ';',
    'const program = ' + require('./program').toString() + ';',
    "const c = JSON.parse(Buffer.from('" + encoded + "','base64').toString('utf8'));",
    "c.wasm = Buffer.from('" + Buffer.from(wasm).toString('base64') + "','base64');",
    'c.sourceFiles = {};',
    `function start(opt={}) {
  return E.headless(room => {
    if (room && room > c.max) throw new Error('Entity capacity exceeded in a fixed-size build');
    return c;
  }, opt);
}
module.exports = {start};
if (require.main === module) try {
  const cli = program(process.argv.slice(2), 'run', {folder:root}, true);
  cli.run(start);
} catch (e) {
  console.error(e.line === undefined ? e.message : E.where(c, e.line) + ': ' + e.message);
  process.exitCode = 1;
}`
  ].join('\n');
};

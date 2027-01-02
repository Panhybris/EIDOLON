// A finished game carries itself in several sizes. While it is developed, a game that runs out of
// room is compiled again with more. A finished one has no compiler, so without these it would stop
// growing just there, in the hands of a player. Each size is about 60 KB when packed.
'use strict';
const zlib = require('node:zlib');
// The sizes that E.keeper (src/keep.js) asks for: four times as much each time, up to 65,000.
// A world that starts very small goes to 4,096 at once, so that there are never more than three.
function larger(compiled) {
  const all = [];
  if (!compiled.again) return all;
  for (let room = Math.max(4096, compiled.max * 4); compiled.max < 65000; room *= 4) {
    let c; try { c = compiled.again(Math.min(65000, room)); } catch { break; } // the game allows no more memory
    const { wasm, sourceFiles, stats, ...metadata } = c;
    all.push({ ...metadata, sourceFiles: {}, wasm: Buffer.from(wasm).toString('base64') });
    if (c.max >= 65000) break;
  }
  return all;
}
// As text inside a script: [[how many objects fit, the packed game], ...]
const packed = compiled => JSON.stringify(larger(compiled).map(c => [c.max, zlib.gzipSync(JSON.stringify(c), { level: 9 }).toString('base64')]));
// This goes into the script. Only the size that is needed is unpacked.
const unpack = `.map(([max, z]) => ({ max, get() { const c = JSON.parse(require('node:zlib').gunzipSync(Buffer.from(z, 'base64'))); c.wasm = Buffer.from(c.wasm, 'base64'); return c; } }))`;
// One file beside a web game, which the page unpacks by itself.
const bundle = compiled => zlib.gzipSync(JSON.stringify(larger(compiled)), { level: 9 });
module.exports = { packed, unpack, bundle };

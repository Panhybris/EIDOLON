// Shared by source runs and portable Node builds. Keep this function self-contained.
'use strict';
module.exports = function program(args, cmd, opt, packed = false) {
  const fs = require('node:fs'), path = require('node:path');
  const targets = new Map();
  let steps = 0, trials = 1, filter = '';
  opt.files = new Map();
  opt.written = new Set();
  while (args.length) {
    const flag = args.shift();
    if (flag === '--') { opt.args = args.splice(0); break; }
    if (flag === '--stdin') { opt.stdin = fs.readFileSync(0,'utf8'); continue; }
    const v = args.shift();
    if (flag === '--read' || (flag === '--write' && cmd === 'run')) {
      const pos = v?.indexOf('=');
      if (!v || pos < 1 || pos === v.length - 1) throw Error('Use ' + flag + ' name=path');
      const name = v.slice(0,pos), dest = path.resolve(v.slice(pos+1));
      if (flag === '--read') opt.files.set(name,fs.readFileSync(dest,'utf8'));
      else {
        if (targets.has(name) || [...targets.values()].includes(dest)) throw Error('Repeated output ' + v);
        if (fs.existsSync(dest)) throw Error('Output already exists at ' + dest);
        targets.set(name,dest);
      }
      continue;
    }
    if (flag === '--wasm') {
      const pos = v?.indexOf('='), name = v?.slice(0,pos);
      if (!v || pos < 1 || pos === v.length - 1 || !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name))
        throw Error('Use --wasm name=FILE.wasm');
      opt.modules ??= new Map();
      if (opt.modules.has(name)) throw Error('Repeated module ' + name);
      opt.modules.set(name, fs.readFileSync(v.slice(pos+1)));
      continue;
    }
    if (flag === '--seed' && !packed && v) opt.seed = Number(v);
    else if (cmd === 'test' && flag === '--filter' && v) filter = v;
    else if (cmd === 'test' && flag === '--trials' && v && Number.isSafeInteger(+v) && +v > 0) trials = +v;
    else if (cmd === 'run' && flag === '--steps' && v && Number.isSafeInteger(+v) && +v >= 0) steps = +v;
    else throw new Error('Bad option or missing value for ' + flag);
  }
  return {
    trials, filter,
    run(start) {
      opt.outputs = new Set(targets.keys());
      opt.log = line => console.log(line);
      const game = start(opt);
      try { game.step(steps); } finally { game.game.team?.stop(); }
      for (const name of opt.written) fs.writeFileSync(targets.get(name), opt.files.get(name), {flag:'wx'});
    }
  };
};

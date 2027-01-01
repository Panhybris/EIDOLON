'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.argv[2]||'.'), E=require(path.join(root,'src/node'));
const src=fs.readFileSync(path.join(__dirname,'contact-yard.eid'),'utf8');
const game=E.run(src,{seed:31337});
game.step(120);
const times=[];
let bytes;
for(let i=-5;i<40;i++) {
  const t=performance.now();
  bytes=E.pack(game.game);
  if(i>=0) times.push(performance.now()-t);
}
const saved=E.peek(bytes);
if(saved.why||saved.head.tick!==120) throw Error('Save validation failed');
times.sort((a,b)=>a-b);
console.log({median:times[19],p95:times[37],bytes:bytes.length,
  digest:require('node:crypto').createHash('sha256').update(bytes).digest('hex')});

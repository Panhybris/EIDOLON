'use strict';
// Capture the same WebAssembly command stream the interactive player consumes.
const fs=require('node:fs'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
function bake(file,dir,seconds=15,hz=120){
  if(!Number.isInteger(hz)||hz<60||hz>480||!(seconds>0))throw Error('Invalid take length or frequency');
  const live=require('./play').createLiveState();
  live.dt=1/hz;
  const game=require('../src/node').run(fs.readFileSync(file,'utf8'),{folder:path.dirname(file),live,seed:358});
  fs.mkdirSync(dir,{recursive:true});
  const commands=path.join(dir,'commands.jsonl'),out=path.join(dir,'poses.jsonl');
  const fd=fs.openSync(commands,'w');
  try {
    for(let i=0;i<=Math.ceil(hz*seconds);i++){
      game.step(1);
      fs.writeSync(fd,JSON.stringify(live.cmds)+'\n');
      live.cmds.length=0;
    }
  }finally{fs.closeSync(fd);}
  const exe=path.join(root,'film/build/bin/eidolon-film'+(process.platform==='win32'?'.exe':''));
  const r=spawnSync(exe,['motion','--in',commands,'--out',out,'--hz',String(hz)],{stdio:'inherit',windowsHide:true});
  if(r.error)throw r.error;
  if(r.status!==0)throw Error('Motion bake failed');
  return out;
}
module.exports={bake};
if(require.main===module) console.log(bake(path.resolve(process.argv[2]||'examples/motion_take.eid'),
  path.resolve(process.argv[3]||'film/out/take'),Number(process.argv[4]||15),Number(process.argv[5]||120)));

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
function plan(dir){
  const [header,...frames]=fs.readFileSync(path.join(dir,'poses.jsonl'),'utf8').trim().split(/\r?\n/).map(line=>JSON.parse(line));
  if(frames.length!==15*header.hz+1)throw Error('Intermission needs exactly 15 seconds');
  const a=[],g=[],c=[];
  for(let i=0;i<frames.length;i++){
    const t=i/header.hz;
    if(i%Math.max(1,Math.floor(header.hz/24))!==0 && i!==frames.length-1)continue;
    const {root,yaw,goal}=frames[i];
    const ease=(from,to)=>{
      const u=Math.max(0,Math.min(1,(t-from)/(to-from)));
      return u*u*(3-2*u);
    };
    const close=ease(3.35,5.75)-ease(6.39,8.35);
    const seat=ease(7.7,8.45)-ease(9.26,10.05);
    const run=ease(10.21,11.67)-ease(13.45,14.7);
    const portrait=ease(12.98,14.82);
    const track=1.98-.76*ease(0,3.8)-.63*ease(3.8,5.84)-.57*ease(6.24,8.3)+1.55*ease(8.65,11.88)-1.21*ease(12.96,14.94);
    const dist=4.65-2.37*close-.73*seat+.47*run-3.20*portrait;
    const tx=.095*close,ty=.927+.389*close-.227*seat-.08*run+.635*portrait;
    const tz=root[2]+.16*close-.135*seat+.41*run-.18*(1-ease(1.7,2.7));
    const cy=1.14+.39*close-.16*seat-.26*run+.477*portrait;
    const focus=Math.hypot(dist,cy-ty)-.06*close-.096*portrait;
    a.push([t,...root,0,yaw*180/Math.PI,0]);
    if(t===0 || (t>5.36 && t<7.06) || i===frames.length-1)g.push([t,...goal]);
    c.push([t,tx+Math.sin(track)*dist,cy,tz+Math.cos(track)*dist,tx,ty,tz,49+5*close+17*portrait,focus,4.2+1.4*close+1.8*portrait]);
  }
  return {dir,actor:a,glass:g,cameras:c,hz:header.hz,frames};
}
function stage(dir){
  const {actor,glass,cameras}=plan(dir);
  const keys=(name,rows)=>rows.map(args=>name+'('+args.map(n=>Number(n.toFixed(7)).toString()).join(',')+')').join('\n  ');
  const out=path.join(dir,'intermission.eid');
  const source=fs.readFileSync(path.join(root,'examples/intermission.eid'),'utf8');
  fs.writeFileSync(out,source.replace('// @actor',keys('key',actor)).replace('// @glass',keys('key',glass)).replace('// @camera',keys('lens',cameras)));
  return out;
}
module.exports={bake,plan,stage};
if(require.main===module){
  if(process.argv[2]==='--stage') console.log(stage(path.resolve(process.argv[3]||'film/out/take')));
  else console.log(bake(path.resolve(process.argv[2]||'examples/motion_take.eid'),
    path.resolve(process.argv[3]||'film/out/take'),Number(process.argv[4]||15),Number(process.argv[5]||120)));
}

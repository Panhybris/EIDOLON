'use strict';
// A film gets the same lighting, camera integration and print response in
// boards, probes and delivery. Keep explicit choices including zero intact.
function finish(scene, options, cmd) {
  if(!['frame','board','render','probe','plates','inspect','proof'].includes(cmd))return;
  for(const [key,value] of Object.entries({...scene.atmosphere,...scene.grade,...scene.diffraction,...scene.detail,...scene.style}))options[key]??=value;
  const inMotion=scene.frames>1 && (scene.cameras.length>1 ||
    scene.objects.some(o=>o.owner?.keys?.length||o.owner?.body||typeof o.local==='function'));
  // An explicit temporal split refers to the sampling budget in the source.
  if(options.spp===undefined&&options.samples===undefined)scene.spp=Math.max(scene.spp,inMotion?24:32);
  if(options.samples===undefined&&options.shutter!==0&&inMotion){
    const divisor=[6,5,4,3,2].find(n=>scene.spp%n===0&&scene.spp/n>=2);
    if(divisor){options.samples=divisor;options.shutter??=180;}
  }
  if(options.samples>1)options.shutter??=180;
  const chapel=scene.tracks.has('blade.tip');
  options.wear??=chapel?.89:.55;
  // Over a land the haze of the day already fills the air, at its true distance.
  if(scene.lands&&scene.haze!==undefined)options.haze??=0;
  options.haze??=chapel?.0043:scene.lights.length?.0008:0;
  options.contrast??=chapel?1.39:1.24;
  options.saturation??=chapel?.84:.96;
  options.warmth??=chapel?-.08:0;
  options.vignette??=chapel?.71:.29;
  options.grain??=.28;
}
// The same choices as words for the renderer, with their limits. The command line and the
// open renderer of Panstudio both ask here, so that one picture cannot differ from the other.
function settings(options){
  const out=[];
  if(['contrast','saturation','warmth'].some(name=>options[name]!==undefined))options.contrast??=1.24;
  for(const [k,min,max] of [['wear',0,1],['grain',0,1],['vignette',0,1],['haze',0,1],['contrast',.6,1.8],['saturation',0,2],['warmth',-1,1],['starburst',0,3],['detail',0,2],['rotation',-360,360]]){
    const v=options[k];
    if(v===undefined)continue;
    if(v<min || v>max)throw Error('Use --'+k+' between '+min+' and '+max+' at render time');
    out.push('--'+k,String(v));
  }
  return out;
}
module.exports=Object.assign(finish,{settings});

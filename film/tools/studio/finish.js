'use strict';
// A film gets the same lighting, camera integration and print response in
// boards, probes and delivery. Keep explicit choices including zero intact.
function finish(scene, options, cmd) {
  if(!['frame','board','render','probe','plates','inspect','proof'].includes(cmd))return;
  for(const [key,value] of Object.entries({...scene.atmosphere,...scene.grade,...scene.diffraction,...scene.detail}))options[key]??=value;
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
  options.haze??=chapel?.0043:scene.lights.length?.0008:0;
  options.contrast??=chapel?1.39:1.24;
  options.saturation??=chapel?.84:.96;
  options.warmth??=chapel?-.08:0;
  options.vignette??=chapel?.71:.29;
  options.grain??=.28;
}
module.exports=finish;

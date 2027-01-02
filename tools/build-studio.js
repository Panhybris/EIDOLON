'use strict';
// Compile the GPU kernels first so MSBuild copies them into the renderer directory.
const {spawnSync}=require('node:child_process');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
function run(bin,args){
  const job=spawnSync(bin,args,{cwd:root,windowsHide:true,stdio:'inherit'});
  if(job.error)throw new Error('Cannot start '+bin+'. Install it or put it on PATH.',{cause:job.error});
  if(job.status!==0)process.exit(job.status??1);
}
const sdk=process.env.VULKAN_SDK;
const sdkCompiler=sdk&&path.join(sdk,'Bin',process.platform==='win32'?'glslc.exe':'glslc');
const localCandidates=[
  path.join(root,'tools','bin',process.platform==='win32'?'glslangValidator.exe':'glslangValidator'),
  path.join(root,'tools','bin',process.platform==='win32'?'glslang.exe':'glslang'),
  path.join(root,'..','tools','bin',process.platform==='win32'?'glslangValidator.exe':'glslangValidator'),
  path.join(root,'..','tools','bin',process.platform==='win32'?'glslang.exe':'glslang')
];
const localGlslang=localCandidates.find(p=>fs.existsSync(p));
const compiler=process.env.GLSLC||(sdkCompiler&&fs.existsSync(sdkCompiler)?sdkCompiler:localGlslang)||'glslc';
const isGlslang=/glslang/i.test(path.basename(compiler));
const KERNELS=[['studio'],['live','studio','-DLIVE'],['post'],['glass','studio','-DGLASS'],['clouds','studio','-DGLASS','-DCLOUDS'],['photons','studio','-DGLASS','-DPHOTONS'],
  ['lights','studio','-DGLASS','-DLIGHTS'],['lights_clouds','studio','-DGLASS','-DCLOUDS','-DLIGHTS'],['photons_lights','studio','-DGLASS','-DPHOTONS','-DLIGHTS'],
  ['people_lights','studio','-DGLASS','-DPEOPLE','-DLIGHTS'],['people_round_lights','studio','-DGLASS','-DPEOPLE','-DROUND','-DLIGHTS'],
  ['people_lights_clouds','studio','-DGLASS','-DCLOUDS','-DPEOPLE','-DLIGHTS'],['people_round_lights_clouds','studio','-DGLASS','-DCLOUDS','-DPEOPLE','-DROUND','-DLIGHTS'],
  ['people','studio','-DGLASS','-DPEOPLE'],['people_round','studio','-DGLASS','-DPEOPLE','-DROUND'],
  ['people_clouds','studio','-DGLASS','-DCLOUDS','-DPEOPLE'],['people_round_clouds','studio','-DGLASS','-DCLOUDS','-DPEOPLE','-DROUND']];
// The kernels do not depend on each other, so half of the processor's cores work on them at once.
const {spawn}=require('node:child_process'),lanes=Math.max(2,Math.min(8,require('node:os').availableParallelism()>>1));
function kernel([shader,from=shader,...extra]){
  const base='film/shaders/'+from,out='film/shaders/'+shader+'.spv';
  const args=isGlslang
    ? ['-V','--target-env','vulkan1.2','-Ifilm/shaders',...extra,base+'.comp','-o',out]
    : ['--target-env=vulkan1.2','-O','-I','film/shaders',...extra,base+'.comp','-o',out];
  return new Promise((yes,no)=>{
    const job=spawn(compiler,args,{cwd:root,windowsHide:true});let said='';
    job.stdout.on('data',d=>{said+=d;});job.stderr.on('data',d=>{said+=d;});
    job.on('error',e=>no(new Error('Cannot start '+compiler+'. Install it or put it on PATH.',{cause:e})));
    job.on('close',code=>{
      // Round hair needs a card of the 50 series and a newer shader compiler. Without one the
      // renderer draws the same hair in flat strips, as it does on every older card.
      if(code&&extra.includes('-DROUND')&&/GL_NV_linear_swept_spheres/.test(said)){fs.rmSync(path.join(root,out),{force:true});console.log('Left out '+shader+': this shader compiler does not know round hair. Only cards of the 50 series use it.');return yes();}
      if(said.trim())process.stderr.write(said);
      if(code)return no(Object.assign(new Error(shader+' could not be compiled'),{code}));yes();
    });
  });
}
(async()=>{
const wait=[...KERNELS];
await Promise.all(Array.from({length:lanes},async()=>{while(wait.length)await kernel(wait.shift());}));
// The project targets .NET 11. Build against .NET 10 when that is the newest SDK present.
const sdkVersion=spawnSync('dotnet',['--version'],{cwd:root,encoding:'utf8',windowsHide:true});
const major=Number(/^(\d+)\.\d+\.\d+/m.exec(sdkVersion.stdout??'')?.[1]);
run('dotnet',['build','film/film.csproj','-c','Release','--nologo',...(major===10?['-p:EidolonNet=net10.0']:[])]);
})().catch(e=>{console.error(e.message);process.exit(e.code||1);});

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
for(const [shader,from=shader,...extra] of [['studio'],['live','studio','-DLIVE'],['post'],['glass','studio','-DGLASS'],['clouds','studio','-DGLASS','-DCLOUDS'],['photons','studio','-DGLASS','-DPHOTONS'],
  ['people','studio','-DGLASS','-DPEOPLE'],['people_round','studio','-DGLASS','-DPEOPLE','-DROUND'],
  ['people_clouds','studio','-DGLASS','-DCLOUDS','-DPEOPLE'],['people_round_clouds','studio','-DGLASS','-DCLOUDS','-DPEOPLE','-DROUND'],
  ['smart'],['studio-smart','studio','-DSMART'],['glass-smart','studio','-DSMART','-DGLASS']]){
  const base='film/shaders/'+from,out='film/shaders/'+shader+'.spv';
  const args=isGlslang
    ? ['-V','--target-env','vulkan1.2','-Ifilm/shaders',...extra,base+'.comp','-o',out]
    : ['--target-env=vulkan1.2','-O','-I','film/shaders',...extra,base+'.comp','-o',out];
  run(compiler,args);
}
// The project targets .NET 11. Build against .NET 10 when that is the newest SDK present.
const sdkVersion=spawnSync('dotnet',['--version'],{cwd:root,encoding:'utf8',windowsHide:true});
const major=Number(/^(\d+)\.\d+\.\d+/m.exec(sdkVersion.stdout??'')?.[1]);
run('dotnet',['build','film/film.csproj','-c','Release','--nologo',...(major===10?['-p:EidolonNet=net10.0']:[])]);

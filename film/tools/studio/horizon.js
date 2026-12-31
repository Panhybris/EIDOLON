'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const run=(bin,args)=>require('node:child_process').execFileSync(bin,args,{maxBuffer:24*1024*1024,windowsHide:true});
const size=2048*512*6;
function readEXR(file){
  if(!fs.lstatSync(file).isFile())throw Error('Use a regular 2:1 OpenEXR file');
  const args=['-v','error','-f','exr_pipe','-i',file];
  const info=JSON.parse(run('ffprobe',[...args,'-show_entries','stream=width,height,pix_fmt','-of','json'])).streams[0];
  if(info.width!==2048||info.height!==1024||!/^gbrap?f16le$|^gbrpf16le$/.test(info.pix_fmt))
    throw Error('Use a 2048 by 1024, linear half-float RGB or RGBA panorama');
  // Retain the native half-floats. No video-range conversion or clipping.
  const raw=run('ffmpeg',[...args,'-frames:v','1','-vf','crop=2048:512:0:0','-pix_fmt',info.pix_fmt,'-f','rawvideo','-']);
  if(raw.length<size)throw Error('Incomplete environment');
  return raw.subarray(0,size);
}
function load(name,dir){
  if(name==='dusk'){
    const map=require('./materials/dusk.json');
    const raw=zlib.inflateSync(Buffer.from(map.gbr16,'base64'),{maxOutputLength:size});
    if(raw.length!==size)throw Error('Invalid dusk sky');
    return raw;
  }
  const weather=require('./weather');
  if(weather.names.includes(name))return weather.night(name);
  if(!/^[a-zA-Z0-9_-]+\.exr$/.test(name))throw Error('Use dusk, storm, clearing or a named EXR beside the film');
  return readEXR(path.join(dir,name));
}
module.exports={load,readEXR};

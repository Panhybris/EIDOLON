'use strict';
// Finish the 15 s performance from a completed frame sequence. Audio uses the
// native take and lens path, with no external clips or recorded samples.
const path=require('node:path');
const fs=require('node:fs');
const {spawnSync}=require('node:child_process');
const {plan}=require('./motion');
const {filename,board}=require('../film/tools/studio/review');
const foley=require('../film/tools/studio/foley');
const rate=24,seconds=15,count=rate*seconds;
function execute(tool,args){
  const r=spawnSync(tool,args,{windowsHide:true,maxBuffer:16000000});
  if(r.error)throw r.error;
  if(r.status!==0)throw Error(tool+' failed\n'+r.stderr);
  return r.stdout;
}

function sound(take,wav){
  const {hz,frames,cameras}=take,footfalls=[],knocks=[];
  const height=frames[0].goal[1];
  for(let i=1;i<frames.length;i++){
    const a=frames[i-1],b=frames[i],time=i/hz;
    for(const [plant,index] of [['left',8],['right',32]]){
      if(a[plant]||!b[plant])continue;
      const [x,,z]=b.joints[index],s=Math.sin(b.yaw),c=Math.cos(b.yaw);
      const point=[b.root[0]+x*c+z*s,b.root[1],b.root[2]+z*c-x*s];
      const speed=hz*Math.hypot(b.root[0]-a.root[0],b.root[2]-a.root[2]);
      const start=Math.max(0,i-Math.round(.042*hz));
      const drop=hz*Math.max(0,frames[start].joints[index][1]-b.joints[index][1])/(i-start);
      footfalls.push({time,point,speed,drop});
    }
    if(a.grip<.78&&b.grip>=.78)knocks.push([time,...b.goal,1481,.018,.105]);
    if(a.goal[1]>height+.0001&&b.goal[1]<=height+.0001){
      knocks.push([time,...b.goal,233,.027,.41],[time,...b.goal,1481,.074,.22]);
    }
    const hip=b.joints[0][1];
    if(a.joints[0][1]>.55&&hip<=.55)knocks.push([time,...b.root,78,.041,.32]);
  }
  foley(wav,{cameras,curve:'smooth',fps:rate,frames:count,footfalls,knocks});
  return {footfalls:footfalls.length,knocks:knocks.length};
}

function verify(file){
  const info=JSON.parse(execute('ffprobe',['-v','error','-show_entries',
    'stream=codec_name,codec_type,width,height,avg_frame_rate,nb_frames,duration,sample_rate:format=duration','-of','json',file]));
  const v=info.streams.find(s=>s.codec_type==='video'),a=info.streams.find(s=>s.codec_type==='audio');
  if(!v||v.codec_name!=='h264'||v.width!==1280||v.height!==720||v.avg_frame_rate!==rate+'/1'||
     +v.nb_frames!==count||+v.duration!==seconds||+info.format.duration!==seconds||
     !a||+a.sample_rate!==48000||Math.abs(+a.duration-seconds)>.001)throw Error(JSON.stringify(info));
  // Preserve PTS through decoding. Downsample only for measuring frame change.
  const hash=execute('ffmpeg',['-v','error','-xerror','-i',file,'-map','0:v:0','-fps_mode','passthrough',
    '-f','framehash','-']).toString().trim().split(/\r?\n/).filter(s=>!s.startsWith('#')).map(s=>s.split(',').map(p=>p.trim()));
  if(hash.length!==count||new Set(hash.map(row=>row[5])).size!==count||hash.some((row,i)=>Number(row[2])!==i))
    throw Error('Missing, duplicate or mistimed decoded frames');
  const raw=execute('ffmpeg',['-v','error','-xerror','-i',file,'-an','-vf','scale=160:90:flags=area,format=gray',
    '-fps_mode','passthrough','-f','rawvideo','-']);
  const stride=160*90,changes=[];
  if(raw.length!==count*stride)throw Error('Short decode');
  for(let i=1;i<count;i++){
    let sum=0;
    for(let j=i*stride;j<(i+1)*stride;j++)sum+=Math.abs(raw[j]-raw[j-stride]);
    changes.push({frame:i,delta:sum/stride});
  }
  const peaks=changes.sort((a,b)=>b.delta-a.delta).slice(0,6);
  if(peaks[0].delta>40)throw Error('Inspect large frame change at '+peaks[0].frame);
  return {video:v,audio:a,distinct:hash.length,peaks};
}

function finish(dir){
  const src=path.join(dir,'frames'),wav=path.join(dir,'intermission.wav'),file=path.join(dir,'Intermission.mp4');
  for(let i=0;i<count;i++)if(!fs.existsSync(filename(src,i)))throw Error('Missing frame '+i);
  const take=plan(path.join(dir,'take')),contacts=sound(take,wav);
  const filter='scale=out_color_matrix=bt709:out_range=tv,format=yuv444p,removegrain=m0=2:m1=2:m2=2,hqdn3d=3:2.5:3.2:2.7,eq=contrast=1.058:saturation=1.09:brightness=0.009,format=yuv420p';
  execute('ffmpeg',['-hide_banner','-v','error','-xerror','-y','-framerate',String(rate),'-start_number','0',
    '-i',path.join(src,'%06d.png'),'-i',wav,'-t',String(seconds),'-vf',filter,
    '-colorspace','bt709','-color_primaries','bt709','-color_trc','iec61966-2-1','-color_range','tv',
    '-c:v','libx264','-preset','fast','-crf','15','-threads','4','-c:a','aac','-b:a','192k',
    '-bsf:v','h264_metadata=colour_primaries=1:transfer_characteristics=13:matrix_coefficients=1:video_full_range_flag=0',
    '-movflags','+faststart',file]);
  const report={contacts,...verify(file)};
  fs.writeFileSync(path.join(dir,'Intermission.json'),JSON.stringify(report,null,2)+'\n');
  const {scene,review}=require('../film/tools/studio/motionReview')(take,1280,720,rate);
  board(src,scene.contacts.map(c=>c.frame),path.join(dir,'Intermission-board.png'));
  require('../film/tools/studio/player')(path.join(dir,'Intermission.html'),file,'Intermission',scene,review,0,count);
  console.log(file,report);
}
module.exports={sound,verify,finish};
if(require.main===module)finish(path.resolve(process.argv[2]||'film/out'));

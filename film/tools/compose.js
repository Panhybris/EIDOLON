// Build filters from validated numbers and generated labels. Media paths go
// through argument arrays and titles are read literally from UTF-8 files.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {command}=require('./edit');
const num=n=>String(+n.toFixed(9));
const encoder={
  h264:['-c:v','libx264','-preset','medium','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart'],
  hevc:['-c:v','libx265','-crf','18','-pix_fmt','yuv420p','-tag:v','hvc1','-movflags','+faststart'],
  // A free format without any loss, for cutting and grading elsewhere.
  ffv1:['-c:v','ffv1','-level','3','-pix_fmt','yuv422p10le','-g','1','-slices','16','-slicecrc','1'],
  // A quick film to look at while working. VP8 and Opus are free of licence fees.
  preview:['-c:v','libvpx','-deadline','realtime','-cpu-used','8','-b:v','4M','-crf','18','-pix_fmt','yuv420p'],
  png:['-c:v','png','-pix_fmt','rgb24','-frames:v','1','-update','1'],
  exr:['-c:v','exr','-pix_fmt','gbrpf32le','-frames:v','1','-update','1']
};
function curve(a,key,fps) {
  let prev={t:0,...a}, segments=[];
  for(const q of a.keys) {
    const u='clip((t-'+num(a.first/fps+prev.t)+')/'+num(q.t-prev.t)+',0,1)';
    const f=q.smooth?'('+u+'*'+u+'*(3-2*'+u+'))':u;
    segments.push([num(q.t+a.first/fps),prev[key]+'+('+ (q[key]-prev[key]) + ')*'+f]);
    prev=q;
  }
  return segments.reverse().reduce((s,[end,v])=>'if(lt(t,'+end+'),'+v+','+s+')',String(prev[key]));
}
function mix(p, measured, analyze) {
  const inputs=[],filters=[],buses={voice:[],bed:[],effect:[]};
  for (const [i,a] of p.audio.entries()) {
    inputs.push('-i',a.file);
    const delay=Math.round(a.at*48000);
    filters.push('['+i+':a:0]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,'+
      'atrim=start='+num(a.offset)+':duration='+num(a.d)+',asetpts=PTS-STARTPTS,volume='+num(a.gain)+
      ',adelay='+delay+'S:all=1,apad,atrim=duration='+num(p.duration)+'[a'+i+']');
    buses[a.bus].push('[a'+i+']');
  }
  const sum=(labels,n)=>{
    filters.push(labels.join('')+(labels.length===1?'anull':'amix=inputs='+labels.length+':normalize=0')+'['+n+']');
    return '['+n+']';
  };
  const tracks=[];
  if (buses.voice.length && buses.bed.length) {
    sum(buses.voice,'speech'); sum(buses.bed,'bed');
    filters.push('[speech]asplit[side][voice]',
      '[bed][side]sidechaincompress=threshold=0.02:ratio=8:attack=40:release=350[duck]');
    tracks.push('[duck]','[voice]');
  } else tracks.push(...buses.voice,...buses.bed);
  sum([...tracks,...buses.effect],'combined');
  let fx='alimiter=limit=0.95:level=0:latency=1';
  if (p.master) {
    fx='loudnorm=I='+p.master.lufs+':TP='+p.master.peak+':LRA=11:print_format=json';
    if (measured) {
      const fields=['input_i','input_lra','input_tp','input_thresh','target_offset'];
      if(fields.some(k=>!Number.isFinite(Number(measured[k])))) throw Error('Cannot master silence or an unmeasurably short signal');
      fx+=':measured_I='+measured.input_i+':measured_LRA='+measured.input_lra+
        ':measured_TP='+measured.input_tp+':measured_thresh='+measured.input_thresh+
        ':offset='+measured.target_offset+':linear=true';
    }
  }
  filters.push('[combined]'+fx+',aresample=48000,apad,atrim=end_sample='+Math.round(p.duration*48000)+'[mixed]');
  return [...inputs,'-filter_complex',filters.join(';'),'-map','[mixed]',...(analyze?['-f','null','-']:['-c:a','pcm_f32le','mix.wav'])];
}
function loudness(stderr) {
  const matches=stderr.toString().match(/\{\s*"input_i"[^}]*\}/g);
  if (!matches) throw Error('No loudness measurement returned by FFmpeg');
  return JSON.parse(matches.at(-1));
}
// A fixed subpixel coverage mask for each circle. An 8-bit matte works
// with any frame rate and translates with the layer.
function disc(size,stroke) {
  const r=size/2, data=Buffer.alloc(size*size);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const d=r-Math.hypot(x+.5-r,y+.5-r);
    const edge=stroke?Math.min(d,stroke-d):d;
    data[y*size+x]=Math.round(255*Math.max(0,Math.min(1,edge+.5)));
  }
  return Buffer.concat([Buffer.from('P5\n'+size+' '+size+'\n255\n'),data]);
}
function render(p,options) {
  const {fps,width,height,frames}=p;
  // wide: a smaller picture for looking, with 3D shots in few samples. The film itself stays as it is.
  const {codec,out,frame,board,font,range,wide}=options;
  const still=frame!==undefined || board!==undefined || !!range;
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'eid-edit-'));
  const ff=(args,verbose=false)=>command('ffmpeg',['-hide_banner','-nostdin','-n','-v',verbose?'info':'error',...args],tmp);
  const inputs=[], filters=[];
  let sources=0,master;
  const plates=new Map();
  const input=(file,still)=>{
    if(still) inputs.push('-loop','1','-framerate',String(fps));
    inputs.push('-i',file);
    return '['+(sources++)+':v:0]';
  };
  const write=(file,data)=>fs.writeFileSync(path.join(tmp,file),data);
  const copy=(file,name)=>fs.copyFileSync(file,path.join(tmp,name));
  try {
    if (!encoder[codec]) throw Error('Unknown output format');
    const duration=num(p.duration);
    const base=frame===undefined?'trim=end_frame='+frames:'trim=end_frame=1,setpts=PTS+'+frame;
    filters.push('color=c=black:s='+width+'x'+height+':r='+fps+',format=rgb24,'+base+'[v0]');
    let n=0;
    for(const a of p.layers) {
      if(frame!==undefined && (a.first>frame || a.last<=frame)) continue;
      const k=n++;
      // drawtext uses the same canvas as the program, translated by overlay.
      const w=a.w??width, h=a.h??height, count=a.last-a.first;
      let layer;
      if(['drawn','shape','gradient'].includes(a.kind)) {
        // Painted by EIDOLON itself on clear sheets as large as the picture.
        const folder=path.join(tmp,'drawn'+k); plates.set('drawn'+k,folder); fs.mkdirSync(folder);
        const made=require('./drawn').plates(p,a,folder,frame===undefined?null:frame-a.first);
        if(frame!==undefined||made===1) layer=input(path.join(folder,'000000.png'),true);
        else { inputs.push('-framerate',String(fps)); layer=input(path.join(folder,'%06d.png')); }
        layer+='format=rgba';
      } else if(a.kind==='clip') {
        // A straight cut at matching FPS can seek directly to the source frame.
        // Keep the full plate sequence for time remaps, fractional offsets and FPS conversion.
        const seek=a.scene && frame!==undefined && a.start===1 && a.end===1 &&
          a.scene.fps===fps && Number.isInteger(a.offset*fps);
        if (a.scene) {
          // Render each distinct 3D take once to lossless numbered plates.
          const pick=seek?a.offset*fps+frame-a.first:null;
          const id=JSON.stringify([a.file,a.scene,pick,wide&&[w,h]]);
          let folder=plates.get(id);
          if(!folder) {
            folder=path.join(tmp,'shot'+plates.size);
            plates.set(id,folder);
            command(process.execPath,[path.join(__dirname,'../../tools/eid.js'),'studio','plates',a.file,
              '--out',folder,'--shutter',String(a.scene.shutter),'--samples',String(a.scene.samples),
              ...(wide?['--size',Math.round(Math.min(wide,w)/2)*2+'x'+Math.round(Math.min(wide,w)*h/w/2)*2,'--spp',String(4*a.scene.samples)]:[]),
              ...(seek?['--picks',String(pick)]:[]),
              ...a.scene.controls.flatMap(([k,v])=>['--set',k+'='+v])]);
          }
          if(!seek) inputs.push('-framerate',String(a.scene.fps));
          layer=input(path.join(folder,seek?String(pick).padStart(6,'0')+'.png':'%06d.png'),!!seek);
        } else layer=input(a.file,a.still);
        if (!a.still && !seek) {
          const slope=2*(a.end-a.start)/a.d;
          // Inverse of source(t) = v0*t + (v1-v0)*t*t/(2*duration).
          const time=a.start===a.end?'PTS/'+num(a.start):
            '2*PTS/('+num(a.start)+'+sqrt(max(0,'+num(a.start*a.start)+'+('+num(slope)+')*PTS*TB)))';
          layer+='setpts=PTS-STARTPTS,trim=start='+num(a.offset)+':duration='+num(a.take)+
            ',settb=AVTB,setpts=PTS-STARTPTS,setpts=\''+time+'\',fps='+fps+':start_time=0:round=near,tpad=stop_mode=clone:stop='+count+',';
        }
        layer+='scale='+w+':'+h+':flags=lanczos,setsar=1,format=rgba';
      } else {
        const color=a.kind==='title'?'black@0':a.color;
        layer='color=c='+color+':s='+w+'x'+h+':r='+fps+',format=rgba';
        if (a.kind==='title') {
          const name='title'+k+'.txt'; write(name,a.text);
          const f=font || (process.platform==='win32'?path.join(process.env.WINDIR||'C:/Windows','Fonts','arialbd.ttf'):null);
          if(f && !fs.existsSync(path.join(tmp,'title.ttf'))) copy(f,'title.ttf');
          layer+=',drawtext='+(f?'fontfile=title.ttf:':'')+'textfile='+name+':expansion=none:fontsize='+a.size+
            ':fontcolor='+a.color+':x=0:y=0';
        }
      }
      layer+=',trim=end_frame='+count+',setpts=PTS-STARTPTS';
      if(a.kind==='disc') {
        const name='ring'+k+'.pgm'; write(name,disc(w,a.stroke));
        const shape=input(name,true);
        filters.push(layer+'[circle'+k+']');
        layer='[circle'+k+']'+shape+'alphamerge=shortest=1';
      }
      if(a.mask) {
        const mask=input(a.mask,a.maskStill);
        filters.push(layer+',split[fill'+k+'][alpha'+k+']',
          '[alpha'+k+']alphaextract[orig'+k+']',
          mask+'fps='+fps+',scale='+w+':'+h+',format=gray,trim=end_frame='+count+',setpts=PTS-STARTPTS[matte'+k+']',
          '[orig'+k+'][matte'+k+']blend=all_mode=multiply:shortest=1[cut'+k+']');
        layer='[fill'+k+'][cut'+k+']alphamerge';
      }
      if(a.fadeIn) layer+=',fade=t=in:alpha=1:d='+num(a.fadeIn);
      if(a.fadeOut) layer+=',fade=t=out:alpha=1:st='+num(a.d-a.fadeOut)+':d='+num(a.fadeOut);
      if(a.opacity!==1) layer+=',colorchannelmixer=aa='+num(a.opacity);
      filters.push(layer+',setpts=PTS+'+a.first+'/('+fps+'*TB)[l'+k+']');
      const own=['drawn','shape','gradient'].includes(a.kind);
      let x=own?'0':curve(a,'x',fps), y=own?'0':curve(a,'y',fps), bottom='[v'+k+']';
      const target='overlay@layer'+k;
      if(a.motion && !own) {
        [x,y]=a.motion[(frame??a.first)-a.first];
        if(frame===undefined) {
          const commands=a.motion.map(([px,py],i)=>
            num(Math.max(0,(a.first+i-.25)/fps))+' '+target+' x '+px+', '+target+' y '+py+';');
          const file='track'+k+'.txt'; write(file,commands.join('\n'));
          filters.push(bottom+'sendcmd=f='+file+'[base'+k+']');
          bottom='[base'+k+']';
        }
      }
      filters.push(bottom+'[l'+k+']'+target+'=format=rgb:eof_action=pass:repeatlast=0:x=\'round('+x+
        ')\':y=\'round('+y+')\':enable=\'between(t,'+num((a.first-.25)/fps)+','+num((a.last-.25)/fps)+')\'[v'+n+']');
    }
    const finish=[];
    if(p.lut) {copy(p.lut,'grade.cube'); finish.push('lut3d=file=grade.cube');}
    if(board) {
      const ids=Array.from({length:board},(_,i)=>Math.round(i*(frames-1)/(board-1)));
      const cols=Math.ceil(Math.sqrt(board));
      finish.push("select='"+ids.map(i=>'eq(n,'+i+')').join('+')+"'",'scale=320:-2',
        'tile='+cols+'x'+Math.ceil(board/cols)+':nb_frames='+board+':padding=2:color=black');
    }
    if(wide&&wide<width) finish.push('scale='+Math.round(wide/2)*2+':-2:flags=bicubic');
    if(range) finish.push('trim=start_frame='+range[0]+':end_frame='+range[1]);
    if(codec==='exr') finish.push('format=gbrpf32le','zscale=transferin=iec61966-2-1:transfer=linear');
    finish.push('setpts=PTS-STARTPTS');
    filters.push('[v'+n+']'+finish.join(',')+'[picture]');
    write('graph.txt',filters.join(';\n'));
    const audio=!still && p.audio.length;
    if(audio) {
      const measure=p.master && loudness(ff(mix(p,null,true),true).stderr);
      const q=ff(mix(p,measure,false),!!p.master);
      if(measure) master=loudness(q.stderr);
      inputs.push('-i','mix.wav');
    }
    const args=[...inputs,'-filter_complex_threads','1','-/filter_complex','graph.txt','-map','[picture]'];
    if(audio) args.push('-map',sources+':a:0','-c:a',codec==='ffv1'?'pcm_s24le':codec==='preview'?'libopus':'aac','-ar','48000');
    if(!still) args.push('-t',duration);
    const encoding=range ? [...encoder[codec].slice(0,4),'-start_number',String(range[0])] : encoder[codec];
    ff([...args,...encoding,out]);
    return {out,master};
  } finally {
    for (const folder of plates.values()) fs.rmSync(folder,{recursive:true,force:true});
    // Only files created inside our unique scratch directory are removed.
    for(const name of fs.readdirSync(tmp)) {
      if (/^(?:ring\d+\.pgm|track\d+\.txt|title\d+\.txt|title\.ttf|mix\.wav|grade\.cube|graph\.txt)$/.test(name)) fs.unlinkSync(path.join(tmp,name));
    }
    fs.rmdirSync(tmp);
  }
}
module.exports={render,curve};

'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync}=require('node:child_process');
const help = `eid studio check|inspect|probe|proof|bake|frame|board|plates|render FILE.eid [--set name=value] [--spp N]
  proof --out take.json [--strict]     Check all frames and export projected tracks
  --strict                             Fail if a studio_guard rule is violated
  inspect [--picks 0,24,48]            List controls, camera poses and shot stats
  board --out sheet.png [--cols 3]     Render a grid at --picks or 9 evenly spaced frames
  --contacts                           Sample approach, impact and follow-through
  probe [--out estimate.json]          Measure sample frames and estimate time and disk
  plates --out NEW_FOLDER              Write numbered PNGs, optionally at --picks
  --fps 60                             Re-evaluate motion at a multiple of original fps
  --size 1920x1080                     Override render dimensions
  scopes FILE.png [MORE.png]           Measure luma percentiles and clipping
  Film finishing runs by default. Explicit values take precedence.
  --vignette 0.3 --grain 0.25          Lens shading and fine grain, both 0..1
  --starburst 1 --rotation 12          Six-blade glare strength 0..3 and angle in degrees
  --detail 1                           Local contrast and sharpness around the subject, 0..2
  --style anime                        A drawn look: anime, cartoon, comic, manga, pencil, watercolour, oil, pixel, cutout, charcoal, cel
  --haze 0.0015 --wear 0.8             Single scattering and material weathering
  --contrast 1.2 --saturation 0.9      Adjust the print curve and colour
  --warmth 0.15                        Shift the red/blue balance (-1 to 1)
  --foley                              Mix procedural rain and contact sounds
  --review FILE.html                   Save a self-contained scrub and scopes player
  --shutter 180 --samples 4            Integrate the fixed spp budget over time
  bake --out shot.eid3                 Write geometry and sampled motion
  frame --frame N --out still.png      Render one zero-based frame (.exr for HDR)
  plates --out NEW_FOLDER --linear     Include raw scene-linear RGBA32F beside PNGs
  render --out movie.mp4               Render all frames using FFmpeg, H.264 with 8 bits
  render --out movie.mp4 --codec hevc  HEVC with 10 bits
  render --out movie.mkv               FFV1 with 16 bits, without any loss, for cutting and grading
  render --out NEW_FOLDER --codec png  One picture for each frame with 16 bits a colour
  render --out NEW_FOLDER --codec exr  The open light of each frame as OpenEXR, before the print
  --start N --end N                    Select a range (exclusive end)
  --font PATH                          Set a lettering font
  --raw                                Disable denoising`;
// Interleaved float RGBA to planar GBRA. No colour conversion or display curve.
function exr(raw,scene,out) {
  const size=scene.width*scene.height;
  const src=fs.readFileSync(raw);
  if (src.length!==16*size) throw Error('Incomplete float plate');
  const pixels=new Float32Array(src.buffer,src.byteOffset,size*4);
  const planes=new Float32Array(size*4);
  for (let i=0;i<size;i++) {
    planes[i]=pixels[i*4+1]; planes[size+i]=pixels[i*4+2];
    planes[2*size+i]=pixels[i*4]; planes[3*size+i]=pixels[i*4+3];
  }
  const file=raw+'.planar';
  fs.writeFileSync(file,planes);
  run('ffmpeg',['-v','error','-y','-f','rawvideo','-pixel_format','gbrapf32le',
    '-video_size',scene.width+'x'+scene.height,'-i',file,'-frames:v','1',
    '-c:v','exr','-compression','zip16','-format','float','-update','1',out]);
}
function run(tool,args) {
  const p=spawnSync(tool,args,{stdio:'inherit',windowsHide:true});
  if (p.error) throw p.error;
  if (p.status!==0) throw Error(path.basename(tool)+' failed with status '+p.status);
}
async function main(args) {
  const [cmd,file,...rest]=args;
  if (!cmd || cmd==='--help') return console.log(help);
  if (cmd==='scopes') return console.log(JSON.stringify(require('./scopes')(args.slice(1))));
  if (!file || !['check','inspect','probe','proof','bake','frame','board','plates','render'].includes(cmd)) throw Error(help);
  const params=new Map(), options={};
  while (rest.length) {
    const k=rest.shift();
    if (k==='--raw'||k==='--strict'||k==='--linear'||k==='--foley'||k==='--contacts') { options[k.slice(2)]=true; continue; }
    const val=rest.shift();
    if (!val || val.startsWith('--')) throw Error('Missing value for '+k);
    if(k==='--set') {
      const i=val.indexOf('=');
      if (i<1) throw Error('Use --set name=value');
      params.set(val.slice(0,i),val.slice(i+1));
    } else if (['--out','--font','--size','--picks','--review','--codec','--style','--styles'].includes(k)) options[k.slice(2)]=val;
    else if (['--shutter','--haze','--wear','--contrast','--saturation','--warmth','--vignette','--grain','--starburst','--rotation','--detail','--style-much','--line','--stroke','--boil'].includes(k) && /^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(val)) options[k.slice(2)]=Number(val);
    // The text may come from another file, such as one that an editor has not saved yet.
    else if(k==='--text') options.text=fs.readFileSync(val,'utf8');
    else if (['--frame','--fps','--spp','--start','--end','--samples','--cols'].includes(k) && /^\d+$/.test(val)) options[k.slice(2)]=Number(val);
    else throw Error('Invalid option or value '+k);
  }
  const {compile,bake}=require('./build');
  const scene=compile(file,params,options);
  require('./finish')(scene,options,cmd);
  const {picksFor,board,inspect,filename}=require('./review');
  if (options.size) {
    if (!/^\d+x\d+$/.test(options.size)) throw Error('Use --size WIDTHxHEIGHT');
    const size=options.size.split('x').map(Number);
    if (size.some(n=>n<2 || n>8192 || n%2)) throw Error('Use even dimensions between 2 and 8192');
    // Guard distances are specified in pixels at the authored canvas height.
    for(const g of scene.guards) g.step*=size[1]/scene.height;
    [scene.width, scene.height]=size;
  }
  if(options.review && (cmd!=='render'||!options.review.toLowerCase().endsWith('.html')))throw Error('Use --review FILE.html with render');
  if(options.foley && cmd!=='render')throw Error('Use --foley with render');
  const settings=require('./finish').settings(options);
  if(cmd==='bake'&&settings.length)throw Error('Use '+settings[0]+' at render time');
  if(options.style&&cmd!=='bake')settings.push('--style',options.style);
  // One picture in many looks: the light is worked out once, only the drawing differs.
  if(options.styles){if(cmd!=='frame')throw Error('Use --styles with frame');settings.push('--styles',options.styles);}
  for(const k of ['style-much','line','stroke','boil'])if(options.style&&options[k]!==undefined)settings.push('--'+k,String(options[k]));
  const shutter=options.shutter??0, samples=options.samples??(shutter?2:1);
  if (shutter<0 || shutter>360 || samples<1 || samples>32 || scene.spp%samples || (shutter>0)!==(samples>1))
    throw Error('Use a shutter from 0 to 360 degrees and 2 to 32 time samples dividing spp for an open shutter, 1 for a closed shutter');
  if ((options.picks||options.contacts) && !['inspect','plates','board','probe'].includes(cmd)) throw Error('Use --picks or --contacts with board, plates, probe or inspect');
  if (options.picks&&options.contacts)throw Error('Choose --contacts or --picks');
  if (options.cols!==undefined && (cmd!=='board' || options.cols<1 || options.cols>6)) throw Error('Use --cols 1 to 6 with board');
  if (cmd==='bake' && shutter) throw Error('Set shutter at render time');
  const first=cmd==='frame'?options.frame??0:options.start??0;
  const end=cmd==='frame'?first+1:options.end??scene.frames;
  if (first>=end || end>scene.frames) throw Error('Invalid frame range');
  const picks=options.contacts?require('./review').contactPicks(scene,first,end):picksFor(first,end,options.picks);
  if (options.linear && cmd!=='plates') throw Error('Use --linear with plates or --out still.exr with frame');
  const hdr=cmd==='frame' && /\.exr$/i.test(options.out);
  // A finished film goes into one file, or into a new folder with one picture for each frame.
  const codec=cmd==='render'?options.codec??({'.mkv':'ffv1'}[path.extname(options.out??'').toLowerCase()]??'h264'):undefined,pictures=codec==='png'||codec==='exr';
  if(options.codec&&cmd!=='render')throw Error('Use --codec with render');
  if(codec&&!['h264','hevc','ffv1','png','exr'].includes(codec))throw Error('Use --codec h264, hevc, ffv1, png or exr');
  if(options.review&&codec!=='h264')throw Error('Use --review with an H.264 film');
  const ext={probe:options.out?'.json':undefined,proof:'.json',board:'.png',bake:'.eid3',frame:hdr?'.exr':'.png',render:pictures?undefined:codec==='ffv1'?'.mkv':'.mp4'}[cmd];
  const out=options.out && path.resolve(options.out);
  if (ext && (!out || path.extname(out).toLowerCase()!==ext)) throw Error('Choose --out ending in '+ext);
  if ((cmd==='plates'||pictures) && (!out || fs.existsSync(out))) throw Error('Use --out with a new folder for '+(pictures?'pictures':'plates'));
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'eid-studio-'));
  try {
    const packet=path.join(temp,'movie.eid3');
    if((cmd==='proof'||options.review) && scene.frames*(scene.tracks.size+1)>200000) throw Error('Too many track samples for one JSON proof');
    const review=require('./projection').audit(picks,cmd==='proof'||!!options.review);
    const info=await bake(scene,packet,review);
    info.warnings=review.warnings;
    if(scene.contacts){
      info.contacts=scene.contacts;
      for(const c of scene.contacts) if(Math.abs(c.gapMetres)>.02) info.warnings.push({
        rule:'missed_contact',track:c.attacker,firstFrame:c.frame,frames:1,gapMetres:c.gapMetres});
    }
    if (cmd==='proof') {
      const digest=require('node:crypto').createHash('sha256');
      const fd=fs.openSync(packet,'r'),buf=Buffer.alloc(1024*1024);
      try {
        for(let n;(n=fs.readSync(fd,buf,0,buf.length,null))>0;) digest.update(buf.subarray(0,n));
      } finally { fs.closeSync(fd); }
      info.sha256=digest.digest('hex');
      fs.mkdirSync(path.dirname(out),{recursive:true});
      fs.writeFileSync(out,JSON.stringify({...info,curve:scene.curve,controls:scene.controls,shutter,samples,trackFrames:review.frames},null,2));
    }
    if (options.strict && info.warnings.length) throw Error('Framing checks failed '+JSON.stringify(info.warnings));
    if (cmd==='inspect') return console.log(JSON.stringify({...info,...inspect(scene,picks,shutter,samples,review)}));
    const sparse=cmd==='board'||cmd==='probe'||options.picks||options.contacts;
    if(cmd!=='probe')console.log(JSON.stringify({...info,shutter,samples,...(sparse?{picks}:{})}));
    if (cmd==='check'||cmd==='proof') return;
    if(out)fs.mkdirSync(path.dirname(out),{recursive:true});
    if (cmd==='bake') return fs.copyFileSync(packet,out);
    const renderer=path.resolve(__dirname,'../../build/bin/eidolon-film'+(process.platform==='win32'?'.exe':''));
    const profileFile=path.join(temp,'timing.json');
    run(renderer,['packet','--in',packet,'--out',temp,'--start',String(first),'--end',String(end),
      ...(cmd==='probe'?['--profile',profileFile]:[]),...settings,'--shutter',String(shutter),'--samples',String(samples),...(sparse?['--picks',picks.join(',')]:[]),...(options.raw?['--raw']:[]),...(hdr||options.linear?['--linear']:[]),...(codec==='exr'?['--exr']:codec&&codec!=='h264'?['--deep']:[])]);
    if(cmd==='probe'){
      const data=JSON.parse(fs.readFileSync(profileFile,'utf8'));
      const result={...info,shutter,samples,...require('./review').profile(data,picks,end-first,temp)};
      if(out)fs.writeFileSync(out,JSON.stringify(result,null,2));
      return console.log(JSON.stringify(result));
    }
    const raw=(directory,f)=>filename(directory,f).replace(/\.png$/,'.rgba32f');
    if(hdr) return exr(raw(temp,first),scene,out);
    if (cmd==='board') return board(temp,picks,out,options.cols);
    if (cmd==='plates') {
      fs.mkdirSync(out);
      for(const f of sparse?picks:Array.from({length:end-first},(_,i)=>first+i)) {
        fs.copyFileSync(filename(temp,f),filename(out,f),fs.constants.COPYFILE_EXCL);
        if (options.linear) fs.copyFileSync(raw(temp,f),raw(out,f),fs.constants.COPYFILE_EXCL);
      }
      return;
    }
    if(pictures){
      fs.mkdirSync(out);
      for(let f=first;f<end;f++){const name=String(f).padStart(6,'0')+'.'+codec;fs.copyFileSync(path.join(temp,name),path.join(out,name),fs.constants.COPYFILE_EXCL);}
      return;
    }
    if (cmd==='frame') {
      const name=String(first).padStart(6,'0')+'.png'; fs.copyFileSync(path.join(temp,name),out);
      for(const look of (options.styles||'').split(',').filter(Boolean)) fs.copyFileSync(path.join(temp,look,name),out.replace(/\.png$/i,'.'+look+'.png'));
    }
    else {
      const sound=path.join(temp,'effects.wav');
      if(scene.knocks?.length||scene.sounds?.length||scene.objects.some(o=>o.owner.water)) options.foley=true;
      if(options.foley) require('./foley')(sound,scene,first,end);
      run('ffmpeg',['-hide_banner','-v','error','-y','-framerate',String(scene.fps),'-start_number',String(first),'-i',path.join(temp,'%06d.png'),
        ...(options.foley?['-i',sound,...(codec==='ffv1'?['-c:a','pcm_s24le']:['-c:a','aac','-b:a','192k'])]:[]),
        ...(codec==='ffv1'?['-vf','format=gbrp16le','-color_primaries','bt709','-color_trc','iec61966-2-1']:['-vf','scale=out_color_matrix=bt709:out_range=tv,format='+{h264:'yuv420p',hevc:'yuv420p10le'}[codec],'-colorspace','bt709','-color_primaries','bt709',
        '-color_trc','iec61966-2-1','-color_range','tv']),...{h264:['-c:v','libx264','-preset','fast','-crf','15','-bsf:v','h264_metadata=colour_primaries=1:transfer_characteristics=13:matrix_coefficients=1:video_full_range_flag=0'],
          hevc:['-c:v','libx265','-preset','medium','-crf','14','-x265-params','log-level=error:colorprim=bt709:transfer=iec61966-2-1:colormatrix=bt709:range=limited','-tag:v','hvc1'],ffv1:['-c:v','ffv1','-level','3','-g','1','-slices','16','-slicecrc','1']}[codec],
        ...(codec==='ffv1'?[]:['-movflags','+faststart']),out]);
      if(options.review)require('./player')(options.review,out,path.basename(file),scene,review,first,end);
    }
  } finally { fs.rmSync(temp,{recursive:true,force:true}); }
}
module.exports={main};

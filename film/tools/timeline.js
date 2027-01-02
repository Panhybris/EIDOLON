'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {read,inspect,audit,probe}=require('./edit');
const {render}=require('./compose');
const png=require('./png');
const help=`node tools/eid.js film COMMAND EDIT.eid [--set key=value] [--seed N] [--font file.ttf]
  check                      Check sources and scan all frames (--strict fails on warnings)
  plan                       Print the resolved layers, tracks and warnings as JSON
  inspect --frame N          List active layers, source times, positions and sound cues
  pick --frame N --xy X,Y    Inspect a pixel and the scheduled layers
  compare --frame N --ref F  Compare with a reference PNG (--tolerance N sets maximum 8-bit error)
  frame --frame N --out F    Save a PNG or linear EXR
  board --count N --out F    Make a PNG contact sheet
  sequence --out DIR         Write PNG or EXR frames [--codec exr] [--start N --end N] [--resume]
  render --out F             H.264 MP4, HEVC MP4 (--codec hevc), or FFV1 MKV without loss
  render --out F.webm --wide 960   A quick small film to look at while working
Frame numbers start at zero. Output files must be new.`;
function main(args) {
  const cmd=args.shift();
  if (!cmd || cmd==='--help') return console.log(help);
  const file=args.shift();
  if (!file || !['check','plan','inspect','pick','compare','frame','board','render','sequence'].includes(cmd)) throw Error(help);
  const params=new Map(), options=Object.create(null);
  while (args.length) {
    const key=args.shift();
    if (key==='--strict'||key==='--resume') { options[key.slice(2)]=true; continue; }
    const value=args.shift();
    if (!value) throw Error('Missing value for '+key);
    if (key==='--set') {
      const i=value.indexOf('=');
      if (i<1) throw Error('Use --set name=value');
      params.set(value.slice(0,i),value.slice(i+1));
    } else if (['--seed','--font','--frame','--xy','--ref','--tolerance','--count','--codec','--out','--start','--end','--text','--wide'].includes(key)) {
      options[key.slice(2)]=value;
    } else throw Error('Unknown option '+key);
  }
  // The text may come from another file, such as one that an editor has not saved yet.
  const p=read(file,params,Number(options.seed??1),options.text?{text:fs.readFileSync(options.text,'utf8')}:{});
  const print=data=>console.log(JSON.stringify(data,null,2));
  if (cmd==='plan'||cmd==='check'||options.strict) audit(p);
  if(options.strict && p.warnings.length) throw Error(p.warnings.join('\n'));
  if(cmd==='plan') return print(p);
  if(cmd==='check') return print({frames:p.frames,fps:p.fps,layers:p.layers.length,tracks:p.audio.length,warnings:p.warnings});
  const font=options.font && path.resolve(options.font);
  if(cmd==='sequence') return print(require('./sequence').sequence(p,options,font));
  // A smaller picture for looking, and 3D shots in few samples.
  const wide=options.wide===undefined?undefined:Number(options.wide);
  if(wide!==undefined&&(!Number.isInteger(wide)||wide<64||wide>8192)) throw Error('Use --wide 64 to 8192');
  const opt={font,wide};
  if (cmd==='board') {
    opt.board=Number(options.count??Math.min(6,p.frames));
    if(!Number.isInteger(opt.board)||opt.board<2||opt.board>Math.min(64,p.frames)) throw Error('Use 2 to 64 tiles within the frame count');
  } else if(cmd!=='render') {
    opt.frame=Number(options.frame);
    if (!Number.isInteger(opt.frame)||opt.frame<0||opt.frame>=p.frames) throw Error('Choose --frame 0 through '+(p.frames-1));
  }
  if(cmd==='inspect') return print(inspect(p,opt.frame));
  if(cmd==='pick'||cmd==='compare') {
    const temp=fs.mkdtempSync(path.join(os.tmpdir(),'eid-frame-')), out=path.join(temp,'frame.png');
    try {
      render(p,{...opt,codec:'png',out});
      const {w,h,rgb}=png.read(out);
      if(cmd==='pick') {
        const xy=(options.xy||'').split(',').map(Number),[x,y]=xy;
        if(xy.length!==2||!xy.every(Number.isInteger)||x<0||x>=w||y<0||y>=h) throw Error('Choose --xy X,Y within the picture');
        const i=(y*w+x)*3;
        return print({...inspect(p,opt.frame),x,y,rgb:[...rgb.subarray(i,i+3)]});
      }
      if(!options.ref) throw Error('Choose a reference with --ref image.png');
      const ref=png.read(options.ref),tol=Number(options.tolerance??0);
      if(ref.w!==w||ref.h!==h) throw Error('Reference dimensions differ');
      if(!Number.isFinite(tol)||tol<0||tol>255) throw Error('Tolerance must be in 0..255');
      let max=0, total=0, changed=0, worst=0;
      for(let i=0;i<rgb.length;i+=3) {
        let d=0;
        for(let c=0;c<3;c++) {
          const err=Math.abs(ref.rgb[i+c]-rgb[i+c]);
          total+=err*err; d=Math.max(d,err);
        }
        if(d>max) {max=d;worst=i/3;}
        if(d>tol) changed++;
      }
      print({frame:opt.frame,max,rmse:Math.sqrt(total/rgb.length),changed,worst:changed?[worst%w,Math.floor(worst/w)]:null});
      if(changed) process.exitCode=1;
      return;
    } finally { if(fs.existsSync(out)) fs.unlinkSync(out); fs.rmdirSync(temp); }
  }
  if(!options.out) throw Error('Specify --out with a new filename');
  opt.out=path.resolve(options.out);
  if(fs.existsSync(opt.out)) throw Error('Output already exists at '+opt.out);
  const ext=path.extname(opt.out).toLowerCase();
  opt.codec=options.codec??({'.png':'png','.exr':'exr','.mp4':'h264','.mkv':'ffv1','.webm':'preview'})[ext];
  const valid=cmd==='render'?(ext==='.mkv'?['ffv1']:ext==='.mp4'?['h264','hevc']:ext==='.webm'&&wide?['preview']:[]):
    ext==='.png'?['png']:cmd==='frame'&&ext==='.exr'?['exr']:[];
  if(!valid.includes(opt.codec)) throw Error('Invalid format or extension for '+cmd);
  const result=render(p,opt);
  if(cmd==='render'&&opt.codec!=='preview') {
    const metadata=probe(opt.out);
    const v=metadata.streams.find(s=>s.codec_type==='video');
    if(+v.nb_frames!==p.frames||v.width!==p.width||v.height!==p.height) throw Error('Exported layout or frame count differs from the timeline');
    if(p.audio.length&&!metadata.streams.some(s=>s.codec_type==='audio')) throw Error('Missing exported sound');
    result.frames=p.frames;
  }
  print(result);
}
module.exports={main};

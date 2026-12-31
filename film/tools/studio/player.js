'use strict';
// A single local file, with the movie and its matching frame proof embedded.
const fs=require('node:fs');
const {spawnSync}=require('node:child_process');
function player(file,movie,title,scene,review,first,end){
  if(fs.statSync(movie).size>100*1024*1024)throw Error('Use a smaller preview under 100 MiB');
  const r=spawnSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height,nb_frames,avg_frame_rate',
    '-of','json',movie],{encoding:'utf8',windowsHide:true});
  if(r.status!==0)throw r.error||Error('Cannot read preview');
  const [v]=JSON.parse(r.stdout).streams;
  const [n,d]=v.avg_frame_rate.split('/').map(Number);
  if(v.width!==scene.width||v.height!==scene.height||Number(v.nb_frames)!==end-first||n!==scene.fps*d)
    throw Error('Preview geometry or timing mismatch');
  const data={title,first,end,width:scene.width,height:scene.height,fps:scene.fps,
    cues:(scene.contacts??[]).filter(c=>c.frame>=first&&c.frame<end),
    pins:review.frames.slice(first,end).map(f=>f.points.filter(p=>p.x!==null).map(p=>[p.name,Math.round(p.x),Math.round(p.y)]))};
  const media=fs.readFileSync(movie).toString('base64');
  const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>EIDOLON · Shot review</title>
<style>
*{box-sizing:border-box}body{background:#0d0f12;color:#f2f1e9;font:15px system-ui;margin:0}
main{width:min(1200px,96vw,141vh);margin:2.4vh auto}
header,footer,.row{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
header{margin-bottom:16px}b{letter-spacing:.18em;font-size:13px}b:before{content:"";display:inline-block;width:5px;height:13px;margin-right:10px;background:#fc8759;vertical-align:-1px}
.mono,output,button,select{font:13px ui-monospace,Consolas,monospace;font-variant-numeric:tabular-nums}output{color:#ffac82}
.end{margin-left:auto}.muted{color:#aab1b9}figure{position:relative;margin:0;background:#030609;line-height:0}video{width:100%;height:auto}canvas{position:absolute;width:100%;height:100%;left:0;top:0;pointer-events:none}
input{width:100%;height:14px;margin:12px 0 16px;accent-color:#fc8759}
button,select{background:#1b2026;border:1px solid #353945;color:#fff;padding:9px 13px;border-radius:4px;cursor:pointer}button:hover,select:hover{border-color:#e7ad89}
button:focus-visible,select:focus-visible,input:focus-visible{outline:2px solid #ff8863}button[aria-pressed=true],#toggle{background:#f99363;color:#181412;border-color:#f99363}
#toggle{min-width:76px;font-weight:bold}.row{gap:7px}.cues{border-top:1px solid #34393e;padding-top:14px;margin-top:16px}.cues button{color:#d1d6d9}.cues button.active{border-color:#fc8759;color:#fc8759}
footer{font-size:12px;margin:20px 0 0}.meter{height:42px;width:190px;position:static;background:#15191f}
@media(max-width:680px){main{margin-top:20px}.mono,output,button,select{font-size:12px}button,select{padding:9px}#title{display:none}.meter{width:100%}.cues{row-gap:7px}}
</style></head>
<body><main>
<header><b>EIDOLON</b><span id="title" class="muted"></span><span id="spec" class="end muted mono"></span></header>
<figure><video playsinline preload="auto" id="clip" src="data:video/mp4;base64,${media}"></video><canvas id="overlay"></canvas></figure>
<input id="bar" type="range" min="0" step="1" value="0" aria-label="Frame">
<div class="row"><button id="toggle">Play</button><button id="prev" title="Previous frame" aria-label="Previous frame">−1</button><button id="next" title="Next frame" aria-label="Next frame">+1</button>
<output id="frame"></output><select id="rate" aria-label="Playback speed"><option value="1">1×</option><option value=".5">½×</option><option value=".25">¼×</option></select>
<button id="pins" aria-pressed="false">Tracking</button><button id="live" aria-pressed="false">Live scopes</button><button id="loop" aria-pressed="false">Loop</button><button id="mute" class="end">Mute</button></div>
<div class="row cues" id="hits"></div>
<footer class="muted"><canvas class="meter" id="hist" width="256" height="48" aria-label="Display luma histogram"></canvas><span id="levels" class="mono"></span><span id="performance" class="mono"></span>
<span class="end">Space plays &nbsp; · &nbsp; ← → step &nbsp; · &nbsp; T toggles tracking</span></footer>
</main><script>
const data=${JSON.stringify(data).replace(/</g,'\\u003c')};
const q=id=>document.getElementById(id), v=q('clip'), bar=q('bar'), overlay=q('overlay'),ctx=overlay.getContext('2d');
const num=f=>String(f).padStart(3,'0'), pad=f=>Math.max(0,Math.min(data.end-data.first-1,f));
overlay.width=data.width; overlay.height=data.height;
bar.max=data.end-data.first-1;
q('title').textContent=data.title;q('spec').textContent=data.width+' × '+data.height+'   /   '+data.fps+' FPS';
let index=0,show=false,live=false,lastScope=-Infinity,overlayDirty=false,displayTime,largestGap=0,firstDrop=0;
const buf=document.createElement('canvas');buf.width=256;buf.height=144;
const b=buf.getContext('2d',{willReadFrequently:true}),meter=q('hist').getContext('2d');
function scopes(){
  if(v.readyState<2)return;
  b.drawImage(v,0,0,256,144);
  const x=b.getImageData(0,0,256,144).data,levels=new Uint32Array(256);
  for(let i=0;i<x.length;i+=4)levels[Math.round(.2126*x[i]+.7152*x[i+1]+.0722*x[i+2])]++;
  const peak=Math.max(...levels);meter.clearRect(0,0,256,48);
  for(let i=0;i<256;i++){meter.fillStyle=i<5||i>250?'#fc8759':'#acc1ce';meter.fillRect(i,48,1,-48*Math.sqrt(levels[i]/peak));}
  const pct=p=>{let n=p*256*144;for(let i=0;i<256;i++){n-=levels[i];if(n<=0)return i;}};
  q('levels').textContent='Luma   P05 '+num(pct(.05))+'   P95 '+num(pct(.95));
}
function draw(i){
  index=pad(i);bar.value=index;
  const f=index+data.first;
  q('frame').textContent='F '+num(f)+' / '+num(data.end-1);
  if(overlayDirty)ctx.clearRect(0,0,data.width,data.height);
  overlayDirty=show;
  if(show){
    const sc=data.width/960;
    for(const [name,x,y] of data.pins[index]||[]){
      ctx.beginPath();ctx.arc(x,y,3.8*sc,0,Math.PI*2);ctx.strokeStyle='#121519';ctx.lineWidth=2*sc;ctx.stroke();
      ctx.fillStyle=/glove|ankle/.test(name)?'#ff955f':'#a3fff7';ctx.fill();
    }
  }
  for(const el of q('hits').children)el.classList.toggle('active',+el.dataset.frame===f);
}
function seek(i){v.pause();draw(i);v.currentTime=(index+.1)/data.fps;}
function toggle(){if(v.paused){if(v.ended)v.currentTime=0;v.play().catch(()=>{});}else v.pause();}
function cue(f,label){const el=document.createElement('button');el.dataset.frame=f;el.textContent=num(f)+'  '+label;el.onclick=()=>seek(f-data.first);q('hits').appendChild(el);}
cue(data.first,'Start');for(const c of data.cues)cue(c.frame,c.kind);cue(data.end-1,'End');
bar.oninput=()=>seek(+bar.value);
q('toggle').onclick=toggle;q('prev').onclick=()=>seek(index-1);q('next').onclick=()=>seek(index+1);
q('rate').onchange=e=>v.playbackRate=+e.target.value;
q('pins').onclick=e=>{show=!show;e.target.setAttribute('aria-pressed',show);draw(index)};
q('loop').onclick=e=>{v.loop=!v.loop;e.target.setAttribute('aria-pressed',v.loop)};
q('mute').onclick=e=>{v.muted=!v.muted;e.target.textContent=v.muted?'Unmute':'Mute'};
v.onclick=toggle;v.onplay=()=>q('toggle').textContent='Pause';v.onpause=()=>q('toggle').textContent='Play';
q('live').onclick=e=>{live=!live;e.target.setAttribute('aria-pressed',String(live));if(live||v.paused)scopes()};
const dropped=()=>v.getVideoPlaybackQuality?.().droppedVideoFrames||0;
function summary(){q('performance').textContent=(dropped()-firstDrop)+' dropped   ·   Widest gap '+Math.round(largestGap)+' ms';}
v.addEventListener('playing',()=>{firstDrop=dropped();largestGap=0;displayTime=undefined;q('performance').textContent='';if(!live)q('levels').textContent='Scopes paused';});
v.addEventListener('pause',()=>{scopes();summary();});
v.onseeked=()=>{displayTime=undefined;if(v.paused)scopes();};v.onloadeddata=scopes;
function present(t,stamp){
  if(v.paused||v.seeking)return;
  draw(Math.floor(stamp*data.fps+.0001));
  if(displayTime!==undefined)largestGap=Math.max(largestGap,t-displayTime);
  displayTime=t;
  // Reading pixels back from the GPU can stall playback. The full scopes
  // are always refreshed after a seek or pause. Sample at 4 Hz when enabled.
  if(live&&t-lastScope>=250){scopes();lastScope=t}
}
function update(t,meta){v.requestVideoFrameCallback(update);present(meta.presentationTime??t,meta.mediaTime)}
if(v.requestVideoFrameCallback)v.requestVideoFrameCallback(update);
else v.ontimeupdate=()=>present(performance.now(),v.currentTime);
v.onended=()=>{draw(+bar.max);summary();scopes()};
document.onkeydown=e=>{
  if(e.target.tagName==='SELECT'||e.target.tagName==='INPUT'||e.key===' '&&e.target.tagName==='BUTTON')return;
  if(e.key===' '){e.preventDefault();toggle();}
  if(e.key==='ArrowRight')seek(index+1);if(e.key==='ArrowLeft')seek(index-1);
  if(e.key.toLowerCase()==='t')q('pins').click();
};
draw(0);
</script></body></html>`;
  fs.mkdirSync(require('node:path').dirname(file),{recursive:true});
  fs.writeFileSync(file,html);
}
module.exports=player;

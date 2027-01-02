// The stage for a film of layers. The picture itself comes from the tool that makes
// the film. Over it lie the outlines of the layers, which can be picked, moved and sized.
const make=(tag,c)=>{const e=document.createElement(tag);e.className=c;return e;};
export class Cut{
  constructor(stage,{picture,onPick,onMove,onDone,onFrame}){
    Object.assign(this,{stage,picture,onPick,onMove,onDone,onFrame});this.look=stage.querySelector('#look');this.reel=stage.querySelector('#reel');this.layers=stage.querySelector('#layers');this.data=null;this.chosen=null;this.frame=0;this.pen=document.createElement('canvas').getContext('2d');
    new ResizeObserver(()=>{this.fit();this.ask();}).observe(stage);this.layers.addEventListener('pointerdown',e=>this.down(e));
  }
  show(data){this.data=data;this.fit();this.draw();this.ask();}
  hide(){this.data=null;this.layers.textContent='';this.stop();}
  fit(){const f=this.data?.film;if(!f?.width)return;const W=this.stage.clientWidth-24,H=this.stage.clientHeight-24,a=f.width/f.height,w=Math.max(10,Math.min(W,H*a)),h=w/a;this.box={x:(W+24-w)/2,y:(H+24-h)/2,w,h};for(const e of [this.look,this.reel,this.layers])Object.assign(e.style,{left:this.box.x+'px',top:this.box.y+'px',width:w+'px',height:h+'px'});this.onFrame?.(this.box);}
  // How large a title is, in points of the film. The film writes it with the same bold letters.
  tall(t){if(t.w)return [t.w,t.h];this.pen.font=`bold ${t.size}px Arial, Helvetica, sans-serif`;return [Math.max(8,this.pen.measureText(t.text||'').width),t.size*1.16];}
  at(t){const k=this.frame-t.first;return t.follow?t.follow[Math.max(0,Math.min(t.follow.length-1,k))]:window.EidPlace.position({x:t.x,y:t.y,keys:t.path},k/this.data.film.fps);}
  // Outlines of what shows at this moment, in the order in which it is painted.
  draw(){
    const d=this.data;if(!d)return;const f=d.film;this.layers.textContent='';d.things.slice(0,d.layers).forEach((t,i)=>{if(this.frame<t.first||this.frame>=t.last)return;const [x,y]=this.at(t),[w,h]=this.tall(t),e=make('div','layer'+(i===this.chosen?' on':'')+(t.kind==='disc'?' disc':'')+(w>=f.width*.98&&h>=f.height*.98?' whole':''));Object.assign(e.style,{left:x/f.width*100+'%',top:y/f.height*100+'%',width:w/f.width*100+'%',height:h/f.height*100+'%'});e.dataset.i=i;
      if(i===this.chosen&&!t.follow){const g=make('i','grip');g.title='Pull to size';e.append(g);}this.layers.append(e);});
  }
  choose(i){this.chosen=i;this.draw();}
  seek(frame,ask=true){this.frame=frame;this.draw();if(ask)this.ask();}
  // Always the newest moment, one picture at a time.
  async ask(){
    if(!this.data)return;if(this.busy){this.more=true;return;}this.busy=true;this.more=false;
    try{const b=await this.picture(this.frame,Math.min(this.data.film.width,Math.round(this.box.w*Math.min(2,devicePixelRatio))));if(b&&this.data){const u=URL.createObjectURL(b);await new Promise(y=>{this.look.onload=this.look.onerror=y;this.look.src=u;});if(this.last)URL.revokeObjectURL(this.last);this.last=u;this.look.hidden=false;}}catch{}
    this.busy=false;if(this.more)this.ask();
  }
  down(e){
    if(e.button!==0)return;const grip=e.target.classList.contains('grip'),el=e.target.closest('.layer');if(!el)return this.onPick(null);const i=+el.dataset.i;
    if(i!==this.chosen&&!grip){
      // What is chosen already may lie under something else. It keeps the hand.
      const own=[...this.layers.children].find(q=>+q.dataset.i===this.chosen),r=own?.getBoundingClientRect();if(!(r&&!own.classList.contains('whole')&&e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom&&e.altKey===false&&el.classList.contains('whole')))this.onPick(i);}
    const t=this.data.things[this.chosen];if(!t)return;e.preventDefault();this.layers.setPointerCapture(e.pointerId);const k=this.data.film.width/this.box.w,x0=e.clientX,y0=e.clientY,[w,h]=this.tall(t);let going=false;
    this.layers.onpointermove=m=>{const dx=(m.clientX-x0)*k,dy=(m.clientY-y0)*k;if(!going){if(Math.hypot(m.clientX-x0,m.clientY-y0)<4)return;if(t.follow){this.onDone('This follows something that moves by itself. Change what it follows in the code');this.layers.onpointermove=null;return;}going=true;this.onMove('start',t);}
      this.onMove('move',t,grip?{size:[Math.max(1,w+dx),Math.max(1,m.shiftKey?h*(w+dx)/w:h+dy)],by:(w+dx)/w}:{move:[Math.round(m.shiftKey&&Math.abs(dx)<Math.abs(dy)?0:dx),Math.round(m.shiftKey&&Math.abs(dy)<=Math.abs(dx)?0:dy)]});};
    this.layers.onpointerup=this.layers.onpointercancel=()=>{this.layers.onpointermove=this.layers.onpointerup=null;if(going)this.onDone();};
  }
  // The quick film, with sound, in step with the timeline.
  async play(url,from,tick,end){const v=this.reel;if(v.src!==url){v.src=url;await new Promise((y,n)=>{v.onloadeddata=y;v.onerror=()=>n(Error('This browser cannot play the quick film'));});}v.currentTime=from;v.hidden=false;this.look.hidden=true;v.onended=end;await v.play();const go=()=>{if(v.paused)return;tick(v.currentTime);requestAnimationFrame(go);};go();}
  stop(){this.reel.pause();this.reel.hidden=true;this.look.hidden=false;}
  drop(){this.stop();this.reel.removeAttribute('src');}
}

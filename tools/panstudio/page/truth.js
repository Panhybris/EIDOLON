// The true picture, live. The film renderer stands open beside the window and draws what the view
// shows. While something moves it is asked for small pictures, as large as its speed allows. When
// all is at rest the picture gets finer step by step. What the hand holds is drawn as the hand has
// it, long before the film is built anew.
const STEPS=[8,32,128,512,2048],near=(a,b)=>a.length===b.length&&a.every((v,i)=>Math.abs(v-b[i])<=1e-5*Math.max(1,Math.abs(v),Math.abs(b[i])));
// The edges of a soft light that aims at a point, as panel() in film/tools/studio/turn.js makes them.
export function panel(x,y,z,tx,ty,tz,width,height){const sub=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l);},n=unit([tx-x,ty-y,tz-z]),a=unit(sub(Math.abs(n[1])>.99999?[0,0,1]:[0,1,0],n)),v=sub(n,a);return [...a.map(q=>q*width),...v.map(q=>q*height)];}
export class Truth{
  constructor(view,ask,told){Object.assign(this,{view,ask,told,on:true,finest:512,cost:6,busy:null,turn:0,presses:0,pressed:[],kneaded:new Map(),film:null,shown:null,level:0,rest:0,key:'',hand:null});}
  // What the hand has pressed into a body. It is sent with the next question and stays in the renderer.
  press(person,words){this.pressed.push([person,window.EidForm.text(words)]);this.presses++;}
  // The same for solid things: single points, the newest place of each.
  knead(object,r){let m=this.kneaded.get(object);if(!m)this.kneaded.set(object,m=new Map());for(let k=0;k<r.count;k++)m.set(r.index[k],[r.p[3*k],r.p[3*k+1],r.p[3*k+2]]);this.presses++;}
  // The film that the renderer holds now, and the scene that it was made from.
  take(film,data,rows,width){this.film=film;this.data=data;this.rows=rows;this.width=width;this.hand=null;this.view.bend=null;this.pressed=[];this.kneaded.clear();this.forget();this.why='';this.view.need();}
  // A picture that is still on its way belongs to the film before.
  forget(){this.key='';this.shown=null;this.turn++;this.busy=null;}
  drop(){this.film=null;this.hand=null;this.forget();this.view.truth=null;this.view.need();}
  // What is different now from the film that the renderer holds.
  changes(frame,eye){
    const v=this.view,now=v.data,was=this.data,out={};if(!now||!was)return null;
    if(now!==was){
      if(now.objects.length!==was.objects.length||now.lights.length!==was.lights.length||now.film.width!==was.film.width||now.film.height!==was.film.height)return null;
      const paint=[];for(let i=0;i<now.objects.length;i++){const a=now.objects[i],b=was.objects[i];if(a.mesh!==b.mesh||a.finish!==b.finish||a.stock!==b.stock)return null;if(!near(a.paint,b.paint))paint.push([i,...a.paint]);}
      if(paint.length)out.paint=paint;
      const light=[];now.lights.forEach((l,i)=>{const b=was.lights[i];if(!near(l.v,b.v)||!near(l.axes||[],b.axes||[]))light.push([i,...l.v,...(l.axes||[0,0,0,0,0,0])]);});if(light.length)out.light=light;
      const f=now.film,g=was.film;if(!near(f.sky,g.sky)||f.exposure!==g.exposure||f.bloom!==g.bloom)out.air=[[0,...f.sky,f.exposure,f.bloom]];
      // Another sky picture, print or movement needs the film itself.
      if(JSON.stringify(now.zones)!==JSON.stringify(was.zones)||f.horizon?.id!==g.horizon?.id||JSON.stringify(f.print)!==JSON.stringify(g.print))return null;
    }
    // Things stand where the view has them, when the film does not say the same.
    if(this.rows&&v.meshes.length===now.objects.length&&(now!==was||v.moving||this.hand)&&(!now.heavy||v.moving||this.hand)){const only=now.heavy||v.moving?v.chosen:null,at=frame*this.width+9,move=[];
      for(let i=0;i<v.meshes.length;i++){const q=v.meshes[i];if(only!==null&&q.userData.owner!==only)continue;const e=q.matrix.elements,r=[e[0],e[1],e[2],e[4],e[5],e[6],e[8],e[9],e[10],e[12],e[13],e[14]],b=this.rows.subarray(at+i*12,at+i*12+12);if(!near(r,[...b]))move.push([i,...r]);}
      if(move.length)out.move=move;}
    // Bones that are in the hand, or were a moment ago, in degrees on top of what the renderer's film says.
    if(v.bend)out.bend=v.bend;
    if(v.lamp)out.light=[...(out.light||[]).filter(l=>l[0]!==v.lamp[0]),v.lamp];
    // One light alone: all others are dark for as long as somebody looks at it.
    if(v.solo)now.lights.forEach((l,i)=>{if((i===v.solo.i)!==!!v.solo.without)return;out.light=(out.light||[]).filter(q=>q[0]!==i);out.light.push([i,...l.v.slice(0,4),0,0,0,...(l.axes||[0,0,0,0,0,0])]);});
    if(eye)out.eye=[[0,...eye]];return out;
  }
  // Called for each picture of the screen.
  tick(now,{frame,playing,bad}){
    // While the brush moves the ground, the quick view shows it. The renderer has the new ground a moment after the stroke.
    const v=this.view;if(!this.on||!this.film||v.bones?.building||v.brushing&&!v.rest&&!v.wet){if(v.truth){v.truth=null;v.need();}return;}
    const film=v.cam===v.film,eye=v.eye(frame),held=this.changes(frame,eye);
    // Something new came into the scene. The last true picture stays for a moment, because the renderer mostly has the new film before the eye sees the change.
    if(!held){this.lost??=now;if(v.truth&&now-this.lost>650){v.truth=null;v.need();}this.key='';return;}this.lost=null;
    if(v.bones?.on)held.stiff=1;if(v.rest){held.rest=1;held.hair=v.hairy?1:0;}const key=JSON.stringify([this.film.film,frame,held,v.w,v.h,film,this.presses]);
    if(key!==this.key){this.before=this.rest;this.key=key;this.rest=now;this.level=0;}
    // Old pictures stay for a moment while the next one is on its way, so that nothing flickers.
    const fresh=this.shown&&(this.shown.key===key||this.shown.film===film&&now-this.shown.at<Math.max(220,2.5*(this.took||80)));if(!fresh&&v.truth){v.truth=null;v.need();}
    // A fine picture that nobody waits for any more is given up as soon as the next question comes.
    if(this.busy&&(!this.busy.still||this.busy.key===key))return;const box=film&&v.box?v.box:{w:v.w,h:v.h},dense=Math.min(2,devicePixelRatio),full=[box.w*dense,box.h*dense].map(n=>Math.max(16,Math.round(n/2)*2)),moving=playing||v.moving||v.brushing||now-this.rest<110;
    let spp,k=1;if(this.shown?.key===key&&!moving){if(this.level>=STEPS.length||STEPS[this.level]>this.finest)return;spp=STEPS[this.level];}
    else if(moving){
      // As large as it can be in a twentieth of a second. Slow scenes wait until nothing moves.
      if(this.shown?.key===key&&this.shown.scale>=.99)return;const most=(playing?Math.min(45,900/(v.data.film.fps||24)):48)-6;spp=4;k=Math.min(1,Math.sqrt(most/(this.cost*spp)/(full[0]*full[1]/1e6)));if(k<.2){if(playing||now-this.rest<110)return;k=.2;}
    }else{
      spp=STEPS[0];const px=full[0]*full[1]/1e6;
      // People with all their hair take seconds. A small picture comes first, so that something true is there soon.
      if(this.cost*spp*px>900&&this.shown?.key!==key){spp=4;k=Math.max(.16,Math.min(1,Math.sqrt(420/(this.cost*spp)/px)));}
    }
    const w=Math.max(16,Math.round(full[0]*k/2)*2),h=Math.max(16,Math.round(full[1]*k/2)*2),still=!moving,samples=still&&film?this.film.samples:1;
    const from=film?null:v.stand();const turn=++this.turn;this.busy={still,key};const t0=performance.now();
    const mould=this.pressed.splice(0);if(mould.length)held.mould=mould;if(this.kneaded.size){held.clay=[...this.kneaded].flatMap(([o,m])=>[...m].map(([i,p])=>[o,i,...p.map(v=>Math.round(v*1e6)/1e6)]));this.kneaded.clear();}
    this.ask({film:this.film.film,frame,width:w,height:h,spp,samples,shutter:samples>1?this.film.shutter:0,...held}).then(r=>{
      if(!r)return;const ms=performance.now()-t0;this.took=ms;const c=Math.max(.02,r.took-5)/(w*h/1e6)/Math.max(spp,samples);this.cost=this.cost*.6+c*.4;if(spp>=32)this.pace=c;this.last={ms:Math.round(ms),w,h,spp};
      if(this.turn!==turn||this.key!==key&&!(moving&&film===(v.cam===v.film)))return;
      this.shown={key,at:performance.now(),film,scale:k,spp};if(still&&this.key===key)this.level=STEPS.indexOf(spp)+1;v.truth={data:r.data,w,h,from,fresh:true};v.need();this.told?.(this);
    }).catch(e=>{this.why=e.message;this.on=false;this.told?.(this);}).finally(()=>{if(this.turn===turn)this.busy=null;});
  }
}

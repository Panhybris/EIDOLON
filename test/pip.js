'use strict';
// Pip, a small robot with a scarf. Everything about it is written here as numbers, so nobody owns
// it but EIDOLON. Films and tests use it: node test/pip.js writes examples/pip.ink again.
const fs=require('node:fs'),path=require('node:path');
const C={body:'#2f9c95',deep:'#217277',light:'#8fdccf',face:'#fff0dc',cheek:'#ffe2c6',scarf:'#f28b3c',fold:'#cf6624',boot:'#4a3d63',sole:'#332a47',lamp:'#ffd166',panel:'#1d4f57'},INK='#14202b';
const two=v=>Math.round(v*10)/10||0,flat=p=>p.flat().map(two);
const oval=(x,y,a,b,turn=0,n=40)=>{const c=Math.cos(turn),s=Math.sin(turn);return Array.from({length:n},(_,i)=>{const t=2*Math.PI*i/n,u=a*Math.cos(t),v=b*Math.sin(t);return[x+u*c-v*s,y+u*s+v*c];});};
// A box with round corners, from its middle.
const box=(x,y,a,b,r,turn=0)=>{const c=Math.cos(turn),s=Math.sin(turn),p=[];for(const[i,[u,v]]of[[1,1],[-1,1],[-1,-1],[1,-1]].entries())for(let k=0;k<=10;k++){const t=Math.PI/2*(i+k/10),X=u*(a-r)+r*Math.cos(t),Y=v*(b-r)+r*Math.sin(t);p.push([x+X*c-Y*s,y+X*s+Y*c]);}return p;};
const turned=(p,a,x=0,y=0)=>p.map(([u,v])=>[x+(u-x)*Math.cos(a)-(v-y)*Math.sin(a),y+(u-x)*Math.sin(a)+(v-y)*Math.cos(a)]);
// Shapes lie over each other like cut paper: what comes later covers what came before.
class Draw{
  constructor(){this.items=[];this.edge=[];}
  // inside: painted only where the shape is, for shadows and light.
  shape(colour,p,{w=2.4,inside=[]}={}){
    this.items.push({c:C[colour],d:flat(p)});
    if(inside.length)this.items.push({clip:[flat(p)],items:inside.map(([c,q])=>({c:C[c],d:flat(q)}))});
    this.edge.push(flat(grow(p,w*.55)));return w?this.line([...p,p[0]],w):this;
  }
  line(p,w=1.6){this.items.push({l:[{d:flat(p),w:p.map(()=>w)}]});return this;}
  done(height,face){return{height,at:[0,0],areas:[],black:[],shine:[],lines:[],rim:[],edge:this.edge,fixes:this.items,...(face?{face}:{})};}
}
function grow(p,d){const n=p.length;if(p.reduce((s,[x,y],i)=>s+x*p[(i+1)%n][1]-p[(i+1)%n][0]*y,0)<0)d=-d;return p.map((q,i)=>{const a=p[(i+n-1)%n],b=p[(i+1)%n],x=b[0]-a[0],y=b[1]-a[1],l=Math.hypot(x,y)||1;return[q[0]+y/l*d,q[1]-x/l*d];});}
function eye(x,y,a,b){
  const up=k=>Array.from({length:9},(_,i)=>{const t=Math.PI*(1-i/8);return[x+a*Math.cos(t),y+b*.72*Math.sin(t)+k*Math.sin(t)];}),low=Array.from({length:9},(_,i)=>{const t=Math.PI*(1+i/8);return[x+a*Math.cos(t),y+b*.82*Math.sin(t)];});
  return{top:flat(up(2.6)),low:flat(up(0).reverse()),lid:flat(low),iris:[x,y-.6,a*.66,b*.70],shine:[[x+a*.24,y+b*.30,a*.20,b*.20],[x-a*.26,y-b*.28,a*.11,b*.10]]};
}
const COLOURS={iris:'#2a7f8e',low:'#49b3b0',glow:'#a8eadb',deep:'#14424f',ring:'#0e2a35',lip:'#7c3a2c',nose:'#c98a62',blush:'#f59c78'};
function head(x,y,side,d=new Draw()){
  const s=side?1:0;
  if(!side)for(const k of[-1,1])d.shape('deep',box(x+k*28,y,6,11,4));
  d.shape('deep',box(x-s*4,y+29,2.2,6,1),{w:1.6});d.shape('lamp',oval(x-s*4,y+38,5,5));
  d.shape('body',box(x,y,27,25,17),{inside:[['deep',oval(x+4,y-30,40,16)],['light',oval(x-13,y+17.5,7.5,3,.5)]]});
  d.shape('face',box(x+s*6,y-2,s?17:20,16,12),{w:1.6});
  if(side)d.shape('deep',box(x-17,y-1,6.5,10,5));
  return d;
}
const mouth=(x,y,a)=>({d:flat([[x-a,y+.6],[x-a*.5,y-.5],[x,y-.9],[x+a*.5,y-.5],[x+a,y+.6]]),w:[.5,1.1,1.3,1.1,.5]});
function front(wave=0){
  const d=new Draw();
  const arm=(s,a)=>{const p=[s*25,108],t=q=>turned(q,a,...p);d.shape('face',t(oval(s*25,61,6.6,7.5)));d.shape('body',t(box(s*25,90,7.2,22,7)),{inside:[['deep',t(box(s*25+6.4,90,3.4,24,1))]]});d.shape('deep',t(box(s*25,68,8.4,4,3)),{w:2});};
  for(const s of[-1,1]){d.shape('body',box(s*12,38,8,22,3),{inside:[['deep',box(s*12+6.6,38,3.4,24,1)]]});d.shape('boot',box(s*14,10,13,9.5,7),{inside:[['sole',box(s*14,0,16,5,1)]]});}
  arm(-1,-.10);if(!wave)arm(1,.10);
  d.shape('body',box(0,86,25,33,18),{inside:[['deep',oval(33,80,18,50)],['deep',oval(0,52,30,7)]]});
  d.shape('panel',box(0,80,11,9,4),{w:1.8,inside:[['lamp',oval(-4.5,81,2.6,2.6)],['lamp',oval(4.5,81,2.6,2.6)]]});
  if(wave)arm(1,.10+wave);
  const end=turned(box(-13,104,5.5,14,3),-.12,-13,116);d.shape('scarf',end,{inside:[['fold',oval(-13,118,9,5)]]});d.line([[-16.5,93],[-15.9,98]],1.2);d.line([[-13,92.4],[-12.6,97.6]],1.2);
  d.shape('scarf',box(0,119,24,6.5,6),{inside:[['fold',oval(4,110,24,6)]]});
  head(0,152,false,d);
  return d.done(194,{colours:COLOURS,eyes:[eye(-9.5,152,5.6,7.4),eye(9.5,152,5.6,7.4)],brows:[{d:flat([[-5.4,162.4],[-9.6,163.6],[-13.6,162.4]]),w:[.9,1.3,.5]},{d:flat([[5.4,162.4],[9.6,163.6],[13.6,162.4]]),w:[.9,1.3,.5]}],cheeks:[[-15,144.4,3.6,2.2],[15,144.4,3.6,2.2]],mouth:mouth(0,143.5,4.4)});
}
function walker(){
  const body=new Draw();body.shape('body',box(0,86,18,31,16),{inside:[['deep',oval(-25,84,15,44)],['deep',oval(0,54,24,7)]]});body.shape('panel',box(8.5,80,6,9,4),{w:1.8,inside:[['lamp',oval(9.5,82,2.6,2.6)]]});
  body.shape('scarf',box(0,119,19,6.5,6),{inside:[['fold',oval(-3,110,20,6)]]});
  const h=head(0,152,true).done(70,{colours:COLOURS,eyes:[eye(2.5,152,4.4,7.2),eye(16,152,4.2,7)],brows:[{d:flat([[5.8,162.2],[2.4,163.4],[-1.4,162.2]]),w:[.9,1.3,.5]},{d:flat([[13.4,162.2],[16,163.2],[18.8,162]]),w:[.9,1.3,.5]}],cheeks:[[-3,144.6,3,2]],mouth:mouth(10.5,143.6,3.6)});
  // Foot and hand have their joint at 0,0.
  const foot=new Draw();foot.shape('boot',[[-9,5],[-10,-4],[-9,-11.5],[-5,-12],[8,-12],[17,-12],[20,-10],[19,-5],[14,-1.5],[9,1],[7,5]],{inside:[['sole',box(4,-14,18,5,1)]]});
  const hand=new Draw();hand.shape('face',oval(0,-5,6,7));
  const tail=new Draw();tail.shape('scarf',[[-16,123],[-15,114],[-26,109],[-38,106],[-39,113],[-28,118]],{inside:[['fold',oval(-14,116,7,9)]]});tail.line([[-37,109.5],[-32,110.8]],1.2);
  const bone=(parent,at,to,more)=>({...(parent?{parent}:{}),at,to,...more}),bones={hips:bone(null,[0,72],[0,88]),chest:bone('hips',[0,88],[0,122]),head:bone('chest',[0,126],[0,180]),hair1:bone('chest',[-15,118],[-38,109])};
  for(const[s,x,up,step]of[['N',1,0,0],['F',-1,0,3]]){
    bones['thigh'+s]=bone('hips',[x,70],[x,41+step/2]);bones['shin'+s]=bone('thigh'+s,[x,41+step/2],[x,12+step]);bones['foot'+s]=bone('shin'+s,[x,12+step],[x+16,3+step],{sole:[[x-9,step],[x+18,step]]});
    bones['arm'+s]=bone('chest',[x,110],[x,88]);bones['fore'+s]=bone('arm'+s,[x,88],[x,68]);bones['hand'+s]=bone('fore'+s,[x,68],[x,58]);
  }
  const limb=(name,bones,wide,far,end,cuff)=>({name,limb:{bones,wide,colour:far?C.deep:C.body,shade:far?C.panel:C.deep,ink:INK,line:2.4,sag:.05,folds:[],end,...(cuff?{cuff:{wide:8,long:5,colour:far?C.panel:C.deep,shade:C.panel}}:{})}});
  const arm=(s,far)=>limb('arm'+s,['arm'+s,'fore'+s],[[0,7.2],[1,7],[2,6.8]],far,{drawing:'pip.hand',bone:'hand'+s},true),leg=(s,far)=>limb('leg'+s,['thigh'+s,'shin'+s],[[0,8.4],[1,8],[2,7.4]],far,{drawing:'pip.foot',bone:'foot'+s});
  return{drawings:{'pip.body':body.done(70),'pip.head':h,'pip.foot':foot.done(16),'pip.hand':hand.done(14),'pip.tail':tail.done(18)},
    figure:{parts:[arm('F',true),leg('F',true),{name:'tail',drawing:'pip.tail',bones:['chest','hair1'],soft:[6]},leg('N',false),{name:'body',drawing:'pip.body',bones:['hips','chest'],soft:[14]},{name:'head',drawing:'pip.head',bones:['head'],soft:[]},arm('N',false)],bones,faces:1,step:3}};
}
function make(){
  const w=walker(),drawings={front:front()},names=[];
  for(let i=0;i<6;i++){const n='wave_'+i;names.push(n);drawings[n]=front(2.05+.32*Math.sin(2*Math.PI*i/6));}
  return{eidolon:'drawing',version:1,ink:INK,colours:Object.values(C),clips:{wave:{drawings:names}},figures:{walker:w.figure},drawings:{...drawings,...w.drawings}};
}
const text=()=>JSON.stringify(make())+'\n';
module.exports={make,text,oval,box,C,INK};
if(require.main===module){const f=path.join(__dirname,'..','examples','pip.ink');fs.writeFileSync(f,text());console.log('examples/pip.ink '+Math.round(fs.statSync(f).size/1024)+' KB');}

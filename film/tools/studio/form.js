// The proportions of a person, one number each, and the person as a whole under the hand.
//
// A form says how far bone, fat and muscle move when it goes from 0 to 1 or to -1. All of them
// are ways added to the resting body, so their order does not matter and one of them can change
// without asking the others. The sculpted strokes of sculpt.js come on top.
//
// The same file runs in Node and in a browser page, which must load sculpt.js first. Like there,
// only + - * / and the square root are used, so that every computer gets the same bits.
//
// Places on a face are millimetres in this file: X from the middle to the side, Y up from the
// eyes, Z to the front from the middle of the neck. How much a form moves was chosen so that 1 is
// about as far as one person in fifty has it. Weight sits where fat sits under human skin, and
// muscle where its belly is, not where the whole limb is.
(function(root,make){const api=make(typeof module==='object'&&module.exports?require('./sculpt'):root.EidSculpt);if(typeof module==='object'&&module.exports)module.exports=api;else root.EidForm=api;})(globalThis,function(S){
'use strict';
const clamp=(x,a,b)=>x<a?a:x>b?b:x,ramp=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
// A soft hill around a place, 1 in its middle and nothing beyond twice its size.
const hill=q=>{if(q>=4)return 0;const a=1-q*.25,b=a*a;return b*b;};
const band=(x,mid,wide)=>hill((x-mid)*(x-mid)/(wide*wide));
// Smooth chance along a line, 0 to 1. Skin never folds like a ruler.
const dice=(i,s)=>{let h=Math.imul(i,73856093)^Math.imul(s,19349663);h=Math.imul(h^h>>>15,0x2c1b3c6d);h=Math.imul(h^h>>>12,0x297a2d39);return ((h^h>>>15)>>>0)/4294967296;};
const chance=(x,s)=>{const i=Math.floor(x),t=x-i,f=t*t*(3-2*t);return dice(i,s)*(1-f)+dice(i+1,s)*f;};
const len=(x,y,z)=>Math.sqrt(x*x+y*y+z*z);
// ---- The model, read from a .glb as it lies in memory ----
const COUNT={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16},TYPE={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array},TOP={5120:127,5121:255,5122:32767,5123:65535};
// buffer: an ArrayBuffer with a .glb file. Gives what Figure needs.
function read(buffer){
  const v=new DataView(buffer);if(buffer.byteLength<20||v.getUint32(0,true)!==0x46546C67)throw Error('This is not a .glb model');
  const size=v.getUint32(12,true),json=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,size)));let bin=0;
  for(let at=20+size;at+8<=buffer.byteLength;at+=8+v.getUint32(at,true))if(v.getUint32(at+4,true)===0x004E4942){bin=at+8;break;}
  const numbers=i=>{
    const a=json.accessors[i],w=json.bufferViews[a.bufferView],per=COUNT[a.type],T=TYPE[a.componentType],wide=T.BYTES_PER_ELEMENT,from=bin+(w.byteOffset??0)+(a.byteOffset??0),step=w.byteStride??wide*per,n=a.count*per;
    if(a.sparse)throw Error('This model stores points sparsely. Export it without sparse accessors');
    if(step===wide*per&&from%wide===0){const whole=new T(buffer,from,n);if(!a.normalized)return whole.slice();const out=new Float32Array(n),top=TOP[a.componentType];for(let k=0;k<n;k++)out[k]=whole[k]/top;return out;}
    const get={5120:'getInt8',5121:'getUint8',5122:'getInt16',5123:'getUint16',5125:'getUint32',5126:'getFloat32'}[a.componentType],out=new (a.normalized?Float32Array:T)(n),top=a.normalized?TOP[a.componentType]:1;
    for(let k=0;k<a.count;k++)for(let c=0;c<per;c++)out[k*per+c]=v[get](from+k*step+c*wide,true)/top;return out;
  };
  const up=new Map();(json.nodes||[]).forEach((n,i)=>n.children?.forEach(c=>up.set(c,i)));
  const where=i=>{let p=[0,0,0];for(;i!==undefined;i=up.get(i)){const {translation:t=[0,0,0],rotation:q=[0,0,0,1],scale:s=[1,1,1]}=json.nodes[i],a=p.map((x,c)=>x*s[c]),b=[2*(q[1]*a[2]-q[2]*a[1]),2*(q[2]*a[0]-q[0]*a[2]),2*(q[0]*a[1]-q[1]*a[0])];p=[a[0]+q[3]*b[0]+q[1]*b[2]-q[2]*b[1]+t[0],a[1]+q[3]*b[1]+q[2]*b[0]-q[0]*b[2]+t[1],a[2]+q[3]*b[2]+q[0]*b[1]-q[1]*b[0]+t[2]];}return p;};
  const order=json.skins?.[0]?.joints||[],joints=order.map(i=>({name:json.nodes[i].name,up:order.indexOf(up.get(i)),at:where(i)})),parts=[];
  for(const node of json.nodes||[])if(node.mesh!==undefined)for(const q of json.meshes[node.mesh].primitives){
    const a=q.attributes;if(a.POSITION===undefined)continue;const mesh=json.meshes[node.mesh],name=json.materials?.[q.material]?.name??mesh.name??'',part={name,skinned:node.skin!==undefined&&a.JOINTS_0!==undefined,p:numbers(a.POSITION),n:a.NORMAL!==undefined?numbers(a.NORMAL):null,t:q.indices!==undefined?Uint32Array.from(numbers(q.indices)):null,shapes:{}};
    part.t??=Uint32Array.from({length:part.p.length/3},(_,i)=>i);
    if(part.skinned){const sets=[0,1].filter(k=>a['JOINTS_'+k]!==undefined),m=part.p.length/3;part.reach=4*sets.length;part.j=new Uint8Array(m*part.reach);part.w=new Float32Array(m*part.reach);for(const k of sets){const j=numbers(a['JOINTS_'+k]),w=numbers(a['WEIGHTS_'+k]);for(let i=0;i<m;i++)for(let c=0;c<4;c++){part.j[i*part.reach+4*k+c]=j[4*i+c];part.w[i*part.reach+4*k+c]=w[4*i+c];}}}
    (mesh.extras?.targetNames||[]).forEach((n,i)=>{if(q.targets?.[i]?.POSITION!==undefined)part.shapes[n]=numbers(q.targets[i].POSITION);});
    if(a._REGION0!==undefined)part.kind=[numbers(a._REGION0),a._REGION1!==undefined?numbers(a._REGION1):null];part.rest=a._REST!==undefined;
    const c=mesh.extras?.cloth;if(c){part.net={p:numbers(c.points),t:Uint32Array.from(numbers(c.indices)),flat:numbers(c.flat)};part.bind=numbers(a._BIND);part.share=numbers(a._SHARE);}
    parts.push(part);
  }
  const x=json.extras||{},u=x.under&&{p:numbers(x.under.points),t:Uint32Array.from(numbers(x.under.indices)),j:numbers(x.under.joints),w:numbers(x.under.weights)};if(u)u.reach=u.j.length/(u.p.length/3);
  return {parts,joints,under:u,lids:x.lids,standing:x.standing,sole:x.sole||0};
}
// ---- The forms ----
// at: the middle of a pull, way: how far and where it goes at 1, size: how far it reaches. A pull
// beside the middle is made on both sides. Each face has its own landmarks, in L.
const both=(at,way,size)=>({at,way,size});
// Limbs: how much longer each joint's part becomes along its bone, or larger all around it.
const SIDES=['L','R'],FINGERS=['Index','Middle','Ring','Little','Thumb'].flatMap(f=>[1,2,3].map(i=>f+i+'_'));
const FORMS={
  'face length':{group:'face',less:'short lower face',more:'long lower face',face:L=>[(X,Y,Z,o)=>{const w=ramp(6,L.menton[1]+6,Y)*ramp(L.menton[1]-70,L.menton[1]-4,Y)*ramp(12,72,Z);o[1]-=12*w;},(X,Y,Z,o)=>{o[1]+=3*ramp(24,80,Y);}]},
  'face width':{group:'face',less:'narrow',more:'broad',face:L=>[(X,Y,Z,o)=>{const a=Math.abs(X),w=ramp(L.menton[1]-40,-70,Y)*(1-.45*ramp(50,100,Y))*ramp(-60,30,Z);o[0]+=(X<0?-1:1)*6.5*ramp(14,72,a)*w;}]},
  'jaw width':{group:'face',less:'narrow jaw',more:'broad jaw',face:L=>[both([56,L.mouth[1]-6,54],[8.5,-.5,0],[30,30,38]),both([38,L.menton[1]+14,98],[3.5,0,0],[22,20,30])]},
  'jaw angle':{group:'face',less:'steep, high jaw angle',more:'square, low jaw angle',face:L=>[both([56,L.mouth[1]-16,50],[2.2,-9.5,-5],[17,20,24]),both([50,L.mouth[1]-34,66],[1,-4,0],[18,18,26])]},
  'chin length':{group:'face',less:'short chin',more:'long chin',face:L=>[both([0,L.menton[1]+2,L.chin[2]-12],[0,-9.5,.5],[30,19,34]),both([0,L.chin[1],L.chin[2]],[0,-3,0],[24,12,26])]},
  'chin forward':{group:'face',less:'chin set back',more:'strong chin',face:L=>[both([0,L.chin[1]-2,L.chin[2]],[0,0,8],[22,18,26]),both([30,L.chin[1]-4,L.chin[2]-26],[0,0,3.5],[20,18,26])]},
  'chin width':{group:'face',less:'pointed chin',more:'square chin',face:L=>[both([17,L.chin[1]-4,L.chin[2]-5],[5.5,-.6,1.6],[11,13,20])]},
  'cheekbones':{group:'face',less:'flat cheekbones',more:'high, broad cheekbones',face:L=>[both([57,-20,86],[4.4,1.6,3],[19,18,30]),both([42,-22,112],[1.2,.6,2.4],[13,10,18])]},
  'cheeks':{group:'face',less:'hollow cheeks',more:'full cheeks',face:L=>[both([48,L.mouth[1]+12,96],[6,-.6,4.4],[18,21,26])]},
  'brow ridge':{group:'face',less:'smooth brow',more:'heavy brow',scaleLess:.6,face:L=>[both([18,14,L.brow-2],[.2,-.7,3.3],[13,10.5,18]),both([33,18.5,L.brow-9],[.8,-.8,3],[14,11,18]),both([0,13,L.brow],[0,-.3,1.5],[11,12,16]),both([50,15,L.brow-30],[1.8,-.4,1.6],[13,11,18])]},
  'forehead height':{group:'face',less:'low forehead',more:'high forehead',face:L=>[(X,Y,Z,o)=>{o[1]+=11*ramp(22,L.top-8,Y);}]},
  'forehead slope':{group:'face',less:'upright forehead',more:'sloping forehead',face:L=>[(X,Y,Z,o)=>{o[2]-=10*ramp(24,L.top-22,Y)*ramp(20,95,Z);}]},
  'temples':{group:'face',less:'hollow temples',more:'full temples',face:L=>[both([64,27,80],[6,0,1.4],[18,22,25])]},
  'eye size':{group:'eyes',less:'small, narrow eyes',more:'large, open eyes',eye:{size:.045,lids:-.17}},
  'eye distance':{group:'eyes',less:'close together',more:'far apart',eye:{move:[3.2,0,0]},face:L=>[both([14,-2,L.bridge[2]-10],[1.4,0,0],[8,14,14])]},
  'eye tilt':{group:'eyes',less:'outer corners low',more:'outer corners high',eye:{turn:.115}},
  'eye depth':{group:'eyes',less:'prominent eyes',more:'deep eyes',eye:{move:[0,0,-4.2]}},
  'eyelids':{group:'eyes',less:'lids high',more:'heavy, low lids',eye:{lids:.24},face:L=>[both([38,9,L.eye[2]+10],[0,-2.2,1],[15,6,12])]},
  'nose length':{group:'nose',less:'short nose',more:'long nose',face:L=>[(X,Y,Z,o)=>{const w=ramp(8,L.tip[1],Y)*ramp(L.base[1]-14,L.base[1]+2,Y)*hill(X*X/324)*ramp(L.base[2]-24,L.base[2]-2,Z);o[1]-=7*w;o[2]+=1.6*w;}]},
  'nose width':{group:'nose',less:'narrow nostrils',more:'broad nostrils',scaleLess:.7,face:L=>[both([14,L.tip[1]-7,L.tip[2]-20],[4.6,0,-.4],[7,10,13])]},
  'nose bridge':{group:'nose',less:'low bridge',more:'high bridge',face:L=>[both([0,-4,L.bridge[2]],[0,0,5],[8.5,15,20])]},
  'nose hump':{group:'nose',less:'scooped',more:'aquiline',face:L=>[both([0,L.tip[1]*.48,(L.bridge[2]+L.tip[2])/2],[0,0,4],[6.5,8,14])]},
  'nose tip':{group:'nose',less:'drooping tip',more:'upturned tip',face:L=>[both([0,L.tip[1]-1,L.tip[2]-3],[0,4.6,1],[10,10,13]),both([0,L.base[1]+2,L.base[2]+3],[0,1.6,.6],[9,6,10])]},
  'nose round':{group:'nose',less:'fine tip',more:'round, broad tip',scaleLess:.45,face:L=>[both([6,L.tip[1]-1,L.tip[2]-6],[3,-.2,1],[6,7,9])]},
  'mouth width':{group:'mouth',less:'small mouth',more:'wide mouth',face:L=>[both([L.corner[0],L.mouth[1],L.corner[2]],[5.2,.2,-1.8],[13,11,18])]},
  'upper lip':{group:'mouth',less:'thin upper lip',more:'full upper lip',face:L=>[both([9,L.lipTop,L.lips[2]-1],[0,2,1.3],[11,5,14]),both([0,L.lipTop-4,L.lips[2]],[0,.8,1.9],[14,5,14])]},
  'lower lip':{group:'mouth',less:'thin lower lip',more:'full lower lip',face:L=>[both([0,L.lipLow,L.lips[2]-2],[0,-2.4,1.6],[17,5.5,15]),both([0,L.lipLow+5,L.lips[2]],[0,-.9,1.9],[16,5,14])]},
  'lip forward':{group:'mouth',less:'lips set back',more:'lips far forward',face:L=>[both([0,L.mouth[1],L.lips[2]-5],[0,0,5],[21,15,22])]},
  'mouth corners':{group:'mouth',less:'corners down',more:'corners up',face:L=>[both([L.corner[0],L.mouth[1],L.corner[2]],[.5,2.8,0],[10,8,16])]},
  'ear size':{group:'ears',less:'small ears',more:'large ears',ear:{size:.17}},
  'ears out':{group:'ears',less:'flat to the head',more:'standing out',ear:{out:6.5}},
  'neck length':{group:'body',less:'short neck',more:'long neck',limb:()=>({stretch:{Neck:[0,1,0,.20]}})},
  'neck width':{group:'body',less:'slender neck',more:'thick neck',body:B=>(p,w,o)=>{const a=B.at.Neck,e=B.at.Head,y=p[1],k=ramp(a[1]-.045,a[1]+.01,y)*ramp(e[1]+.02,e[1]-.045,y)*ramp(.115,.07,Math.abs(p[0]));if(!k)return;const z=(a[2]+e[2])/2-.012;o[0]+=.13*k*p[0];o[2]+=.11*k*ramp(.118,.088,p[2])*clamp(p[2]-z,-.07,.06);}},
  'shoulders':{group:'body',less:'narrow shoulders',more:'broad shoulders',limb:()=>({set:{UpperArm_L:[.020,0,0],UpperArm_R:[-.020,0,0]}}),body:B=>(p,w,o)=>{const a=B.at.UpperArm_L;o[0]+=(p[0]<0?-1:1)*.020*ramp(.045,a[0],Math.abs(p[0]))*ramp(a[1]-.24,a[1]-.05,p[1])*w.trunk;}},
  'chest':{group:'body',less:'slight rib cage',more:'deep, broad chest',body:B=>(p,w,o)=>{const y=p[1],a=B.at.Chest[1],e=B.at.Neck[1],k=ramp(a-.10,a+.04,y)*ramp(e+.01,e-.09,y)*w.trunk;if(!k)return;o[0]+=.065*k*p[0];o[2]+=.13*k*(p[2]+.01);}},
  'bust':{group:'body',less:'flat',more:'full',body:B=>(p,w,o)=>{const y=B.at.UpperArm_L[1]-.125,x=Math.abs(p[0])-.078,k=hill((x*x+(p[1]-y)*(p[1]-y))/.0036)*ramp(-.02,.05,p[2])*w.trunk;if(!k)return;o[2]+=.030*k;o[0]+=(p[0]<0?-1:1)*.005*k;o[1]-=.006*k;}},
  'waist':{group:'body',less:'narrow waist',more:'wide waist',body:B=>(p,w,o)=>{const k=band(p[1],B.at.Spine[1]+.025,.075)*w.trunk;if(!k)return;o[0]+=.15*k*p[0];o[2]+=.13*k*(p[2]+.005);}},
  'hips':{group:'body',less:'narrow hips',more:'wide hips',limb:()=>({set:{Thigh_L:[.010,0,0],Thigh_R:[-.010,0,0]}}),body:B=>(p,w,o)=>{const y=B.at.Hips[1],k=band(p[1],y-.05,.10);o[0]+=.114*p[0]*k*w.trunk+(p[0]<0?-1:1)*.008*band(p[1],y-.13,.09)*ramp(.05,.15,Math.abs(p[0]))*w.leg;o[2]+=.07*(p[2]+.005)*k*w.trunk;}},
  'arm length':{group:'body',less:'short arms',more:'long arms',limb:J=>({along:{UpperArm:['Forearm',.075],Forearm:['Hand',.075],ForearmTwist:['Hand',.075,'Forearm']}})},
  'leg length':{group:'body',less:'short legs',more:'long legs',limb:J=>({along:{Thigh:['Shin',.075],Shin:['Foot',.075]}})},
  'hand size':{group:'body',less:'small hands',more:'large hands',limb:()=>({grow:Object.fromEntries(['Hand_',...FINGERS].flatMap(f=>SIDES.map(s=>[f+s,[.11,.11,.11]])))})},
  'foot size':{group:'body',less:'small feet',more:'large feet',limb:()=>({grow:Object.fromEntries(['Foot_','Toe_'].flatMap(f=>SIDES.map(s=>[f+s,[.09,0,.09]])))})},
  'muscle':{group:'body',less:'little muscle',more:'strong muscle',scaleLess:.55,body:B=>(p,w,o)=>{
    // The belly of each muscle, not the whole limb: the joints stay slender.
    B.limb(p,w,o,'UpperArm','Forearm',(t,f,s)=>.0105*band(t,.50,.24)+.0075*band(t,.10,.20)*(s>0?1:.3));
    B.limb(p,w,o,'Forearm','Hand',(t)=>.0062*band(t,.24,.24));
    B.limb(p,w,o,'Thigh','Shin',(t,f)=>.0115*band(t,.48,.34)*(f>0?1:.75)+.004*band(t,.86,.12)*(f>0?1:0));
    B.limb(p,w,o,'Shin','Foot',(t,f)=>.0085*band(t,.24,.20)*(f<0?1:.2));
    if(!w.trunk)return;const a=B.at.UpperArm_L,n=B.at.Neck,x=Math.abs(p[0]),s=p[0]<0?-1:1,y=p[1];
    // Chest, the broad back muscle under the arm, and the slope from neck to shoulder.
    const pec=hill((x-.075)*(x-.075)/.0025+(y-a[1]+.075)*(y-a[1]+.075)/.0022)*ramp(0,.06,p[2]),lat=band(y,a[1]-.15,.10)*ramp(.07,.14,x)*ramp(.06,-.03,p[2]),trap=band(y,n[1]+.005,.05)*band(x,.055,.05)*ramp(.05,-.01,p[2]);
    o[2]+=w.trunk*(.011*pec-.004*lat-.004*trap);o[0]+=w.trunk*s*(.010*lat+.004*trap);o[1]+=w.trunk*.011*trap;
  },face:L=>[both([56,L.mouth[1]-2,60],[2.2,0,.6],[18,24,26])]},
  'weight':{group:'body',less:'thin',more:'heavy',
    body:B=>(p,w,o)=>{
      B.limb(p,w,o,'UpperArm','Forearm',t=>.012*band(t,.42,.34));B.limb(p,w,o,'Forearm','Hand',t=>.0062*band(t,.25,.32));
      B.limb(p,w,o,'Thigh','Shin',(t,f,s)=>.021*band(t,.12,.42)*(s>0?1:.42)+.004*band(t,.9,.2));B.limb(p,w,o,'Shin','Foot',t=>.008*band(t,.26,.30));
      if(!w.trunk)return;const y=p[1],h=B.at.Hips[1],sp=B.at.Spine[1],front=ramp(-.05,.07,p[2]),side=ramp(.05,.13,Math.abs(p[0]));
      const belly=band(y,sp-.035,.105),chest=band(y,B.at.Chest[1]+.03,.10),seat=band(y,h-.075,.075);
      B.out(p,o,w.trunk*(.046*belly*(.30+.70*front)+.016*chest*(.5+.5*front)+.012*band(y,h+.02,.07)*side));
      o[2]-=w.trunk*.020*seat*ramp(.02,-.06,p[2]);B.throat(p,w,o,.007*w.trunk);
    },
    bodyLess:B=>(p,w,o)=>{
      B.limb(p,w,o,'UpperArm','Forearm',t=>.0062*band(t,.42,.36));B.limb(p,w,o,'Forearm','Hand',t=>.0032*band(t,.25,.32));
      B.limb(p,w,o,'Thigh','Shin',(t,f,s)=>.0115*band(t,.18,.45)*(s>0?1:.7));B.limb(p,w,o,'Shin','Foot',t=>.005*band(t,.26,.30));
      if(!w.trunk)return;const y=p[1],h=B.at.Hips[1],front=ramp(-.05,.07,p[2]);
      B.out(p,o,w.trunk*(.015*band(y,B.at.Spine[1]-.03,.11)*(.4+.6*front)+.006*band(y,B.at.Chest[1]+.03,.10)));o[2]-=w.trunk*.012*band(y,h-.075,.07)*ramp(.02,-.06,p[2]);B.throat(p,w,o,.0045*w.trunk);
    },
    face:L=>[both([48,L.mouth[1]+10,94],[6.5,-1.5,4],[20,24,28]),both([54,L.mouth[1]-16,62],[7,-3,0],[20,24,30]),both([0,L.menton[1]-4,L.chin[2]-42],[0,-11,2],[34,17,28]),both([20,L.chin[1]-2,L.chin[2]-8],[2,-1.5,1.5],[16,14,20]),both([60,10,80],[2.4,0,.6],[18,30,28])],
    faceLess:L=>[both([49,L.mouth[1]+16,96],[5.4,.4,4.4],[15,17,22]),both([62,24,82],[3.4,0,1],[14,18,20]),both([0,L.menton[1]-10,L.chin[2]-44],[0,-4,1],[32,15,26]),both([46,L.mouth[1]-22,72],[3.4,-1.4,1],[20,12,26]),both([30,-17,L.eye[2]-2],[0,0,1.4],[12,5,10])]},
  'age':{group:'body',less:'young',more:'old',
    // Flesh sinks and gathers at the folds, the pads of the cheeks empty, the cartilage of nose
    // and ears goes on growing, and the lips lose their fullness.
    face:L=>[both([36,L.menton[1]+19,98],[2.6,-4.4,1.2],[12,11,18]),both([52,L.mouth[1]+14,92],[-3.4,-1,-2.6],[13,16,20]),both([62,24,82],[-3,0,-1],[14,18,20]),
      both([30,-15,L.eye[2]+4],[0,-.8,2.3],[9,4.5,10]),both([40,12,L.brow-9],[0,-3,.3],[15,7,14]),both([0,L.tip[1]-1,L.tip[2]-3],[0,-2.6,-.3],[10,9,13]),
      both([0,L.lipTop-2,L.lips[2]],[0,-.9,-1.7],[20,5,13]),both([0,L.lipLow+3,L.lips[2]],[0,1,-1.5],[19,5,13]),both([27,L.mouth[1]+15,L.lips[2]-18],[1.6,-1.8,2.3],[9,13,13]),both([0,L.menton[1]-16,L.chin[2]-58],[0,-3.5,2],[16,20,20]),
      line(L,[[15.5,L.tip[1]-4,L.tip[2]-24],[23,L.base[1]-3,L.lips[2]-16],[29.5,L.mouth[1]+7,L.lips[2]-22],[33,L.mouth[1]-7,L.lips[2]-30]],1.9,1.9),
      line(L,[[29,L.mouth[1]-5,L.lips[2]-22],[31,L.mouth[1]-17,L.lips[2]-25],[31,L.mouth[1]-27,L.lips[2]-29]],1.3,1.9),
      line(L,[[17,-10,L.eye[2]+5],[24,-19,L.eye[2]+5],[34,-23.5,L.eye[2]+1],[43,-22,L.eye[2]-7]],1.1,1.9),
      ...[[30,.45],[38.5,.72],[49,.76],[60.5,.55],[69,.3]].map(([y,d],i)=>line(L,[[0,y-1.6+i%2,0],[15,y+1.4,0],[30,y+1.8,0],[46-3*(i%2),y-2.4,0]],d,1.25,'forehead')),
      line(L,[[6,7,0],[7.5,17,0],[8,26,0]],.5,1.6,'forehead'),
      ...[[7,9,.36],[3.4,4.4,.48],[-.4,-.2,.52],[-4.4,-5.6,.46],[-8.2,-11.5,.34]].map(([a,b,d],i)=>line(L,[[47+i%2,a*.5,0],[54,a+.1*b,0],[61+2*(i%3),a+.5*b,0]],d,.85,'side')),
      (X,Y,Z,o)=>{const a=Math.abs(X),w=ramp(L.menton[1]-8,L.menton[1]-28,Y)*ramp(L.menton[1]-96,L.menton[1]-70,Y)*ramp(20,55,Z);if(!w)return;o[2]+=w*(1.7*hill((a-15)*(a-15)/30)-.5*hill(a*a/40));for(const y of [-38,-54])o[2]-=w*.55*hill((Y-L.menton[1]-y-.02*a*a)*(Y-L.menton[1]-y-.02*a*a)/4.5);}],
    faceLess:L=>[both([44,-34,104],[1.8,.6,2.8],[18,17,20]),both([27,L.mouth[1]+14,L.lips[2]-16],[0,0,1.2],[8,12,12]),both([0,L.tip[1]-1,L.tip[2]-3],[0,-1,1.4],[10,9,13]),both([0,L.lipTop-3,L.lips[2]],[0,-.7,-1],[16,5,13]),both([0,L.lipLow+4,L.lips[2]],[0,.8,-1.1],[16,5,13]),both([22,17,L.brow-3],[0,-1,1.8],[17,8,17]),both([56,L.mouth[1]-8,54],[1.8,0,0],[22,24,30])].map((q,i)=>i>1&&i<99?q:({...q,way:q.way.map(v=>-v)})),
    ear:{size:.10},body:B=>(p,w,o)=>{const n=B.at.Neck[1],k=ramp(B.at.Spine[1],n,p[1])*w.trunk;o[2]+=.010*k*k;},limb:()=>({set:{Neck:[0,0,.010],UpperArm_L:[0,-.002,.008],UpperArm_R:[0,-.002,.008]}}),only:1},
  'uneven':{group:'face',least:0,less:'',more:'left and right differ',one:true,face:L=>[one([0,L.tip[1]+4,L.tip[2]-8],[1.5,0,0],[14,20,24]),one([34,17,L.brow-6],[0,1.8,0],[20,9,24]),one([-34,17,L.brow-6],[0,-.9,0],[20,9,24]),one([L.corner[0],L.mouth[1],L.corner[2]],[.5,1.5,0],[13,10,22]),one([-L.corner[0],L.mouth[1],L.corner[2]],[.5,-1,0],[13,10,22]),
    one([-56,L.mouth[1]-10,56],[-2.2,-.5,0],[28,30,34]),one([0,L.chin[1],L.chin[2]],[-1.6,0,0],[24,20,26]),one([82,-8,44],[2.2,1.6,-1],[20,30,34]),one([-82,-8,44],[-.6,-1.2,.6],[20,30,34]),one([50,-24,92],[1.6,.6,1],[20,16,26])],eyeMove:[[.3,.7,0],[-.3,-.4,0]]}
};
function one(at,way,size){return {at,way,size,one:true};}
// A fold along a line of places: sharp in its middle, with soft lips beside it.
function line(L,path,deep,wide,where){return {path,deep,wide,where};}
const names=Object.keys(FORMS),known=name=>{const k=String(name).trim().toLowerCase().replace(/[_-]+/g,' ').replace(/\s+/g,' ');if(!Object.hasOwn(FORMS,k))throw Error('Unknown form "'+name+'". Try '+names.join(', '));return k;};
function amount(name,v){const k=known(name),least=FORMS[k].least??-1;if(!(typeof v==='number'&&v>=least&&v<=1))throw Error('The form "'+k+'" goes from '+least+' to 1');return k;}
// What a window needs to show a slider for each form.
const catalog=names.map(name=>({name,group:FORMS[name].group,least:FORMS[name].least??-1,less:FORMS[name].less,more:FORMS[name].more}));

// ---- A person ----
class Figure{
  // model: what read() gave. mirror: whether strokes are made on both sides, unless one says so itself.
  constructor(model,{mirror=true}={}){
    this.model=model;const {parts}=model;this.amounts={};this.cacheOf=new Map();
    this.bare=parts.map((p,i)=>i).filter(i=>/skin/i.test(parts[i].name)&&!parts[i].net);if(!this.bare.length)throw Error('This model has no part whose material is called skin');
    this.at={};model.joints.forEach(j=>{this.at[j.name]=j.at;});this.numberOf=new Map(model.joints.map((j,i)=>[j.name,i]));
    // All bare skin as one surface, and the whole body under the clothes as another.
    this.from=[];let n=0,m=0;for(const i of this.bare){this.from.push(n);n+=parts[i].p.length/3;m+=parts[i].t.length;}
    const p=new Float32Array(3*n),t=new Uint32Array(m);let a=0;this.bare.forEach((i,k)=>{p.set(parts[i].p,3*this.from[k]);for(const v of parts[i].t)t[a++]=v+this.from[k];});
    this.skin={p,t,n};this.clay=new S.Clay({p:p.slice(),t,base:p,mirror});
    const u=model.under;this.body=u?{p:u.p,t:u.t,n:u.p.length/3,j:u.j,w:u.w,reach:u.reach}:null;if(u)this.under=new S.Clay({p:u.p.slice(),t:u.t,base:u.p,mirror});
    this.eyes=['L','R'].filter(s=>this.at['Eye_'+s]).map(s=>({side:s,at:this.at['Eye_'+s],part:parts.findIndex(q=>q.name==='Eye_'+s)}));
    this.known=this.eyes.length===2&&parts[this.bare[0]].kind&&!!this.at.Head;this.riding=this.stale=false;this.eyeStep=this.eyes.map(()=>[0,0,0]);
  }
  get strokes(){return this.clay.strokes;}
  // ---- What the body knows about itself ----
  marks(){
    if(this.L)return this.L;if(!this.known)throw Error('This model does not know its own face. Build it with tools/film_person.py to use form');
    const part=this.model.parts[this.bare[0]],p=part.p,n=p.length/3,y0=(this.eyes[0].at[1]+this.eyes[1].at[1])/2,kind=(i,k)=>k<4?part.kind[0][4*i+k]:part.kind[1][4*i+k-4];
    // The line of the face in the middle, one place for each millimetre.
    const low=-190,prof=new Float32Array(330).fill(-999);let top=-999;
    for(let i=0;i<n;i++){if(Math.abs(p[3*i])>.0026)continue;const k=Math.round((p[3*i+1]-y0)*1000)-low;if(k>=0&&k<330)prof[k]=Math.max(prof[k],p[3*i+2]*1000);}
    for(let i=0;i<n;i++)top=Math.max(top,(p[3*i+1]-y0)*1000);for(let k=1;k<330;k++)if(prof[k]<-900)prof[k]=prof[k-1];
    const z=y=>prof[clamp(Math.round(y)-low,0,329)],peak=(a,b,s=1)=>{let best=a;for(let y=a;y<=b;y++)if(s*z(y)>s*z(best))best=y;return best;};
    let lipTop=-999,lipLow=999,corner=[0,0,0];for(let i=0;i<n;i++){const q=p[3*i+2]*1000,Y=(p[3*i+1]-y0)*1000;if(kind(i,0)<.6||kind(i,7)>.3||q<112||Y>-35)continue;if(Math.abs(p[3*i])<.007){if(Y>lipTop)lipTop=Y;if(Y<lipLow)lipLow=Y;}const x=Math.abs(p[3*i])*1000;if(x>corner[0])corner=[x,Y,q];}
    const tip=peak(-48,-18),base=peak(Math.round(lipTop)+1,tip-8,-1),mouth=corner[1],chin=peak(Math.round(lipLow)-34,Math.round(lipLow)-8);let menton=chin;while(menton>-170&&z(menton)>z(chin)-26)menton--;
    const bridge=peak(-6,12,-1),brow=peak(12,26);
    return this.L={y0,top,tip:[0,tip,z(tip)],base:[0,base,z(base)],mouth:[0,mouth,z(mouth)],corner,lipTop,lipLow,lips:[0,mouth,Math.max(z(lipTop-3),z(lipLow+4))],chin:[0,chin,z(chin)],menton:[0,menton,z(menton)],bridge:[0,bridge,z(bridge)],brow:z(brow),eye:[this.eyes[0].at[0]*1000,0,this.eyes[0].at[2]*1000]};
  }
  // Which points belong to the ears, with a soft edge, and where the ears begin.
  ears(){
    if(this.ear)return this.ear;const part=this.model.parts[this.bare[0]],L=this.marks(),n=part.p.length/3,c=this.clay,own=new Float32Array(c.n),out={};
    for(let i=0;i<n;i++){const x=Math.abs(part.p[3*i])*1000,Y=(part.p[3*i+1]-L.y0)*1000,Z=part.p[3*i+2]*1000;if(x>64&&Z<78&&Y<46&&Y>-62&&part.kind[0][4*i+1]>.84)own[c.of[i]]=1;}
    const ids=[];for(let v=0;v<c.n;v++)if(own[v]){ids.push(v);}const seen=new Set(ids);let edge=ids;for(let k=0;k<24;k++){const next=[];for(const v of edge)for(let j=c.vs[v];j<c.vs[v+1];j++)for(let q=0;q<3;q++){const u=c.T[c.vt[j]+q];if(!seen.has(u)){seen.add(u);next.push(u);}}edge=next;}
    const all=[...seen];for(let k=0;k<70;k++){const was=own.slice();for(const v of all){let s=0,m=0;for(let j=c.vs[v];j<c.vs[v+1];j++)for(let q=0;q<3;q++){s+=was[c.T[c.vt[j]+q]];m++;}own[v]=s/m;}}
    for(const s of [1,-1]){let y=0,z=0,x=0,m=0,far=0;for(const v of ids){const a=c.B[3*v]*s;if(a<=0)continue;y+=c.B[3*v+1];z+=c.B[3*v+2];m++;if(a>far)far=a;}for(const v of ids){const a=c.B[3*v]*s;if(a>0&&(!x||a<x))x=a;}out[s]={base:[s*(x+.35*(far-x)),y/Math.max(1,m),z/Math.max(1,m)+.008],far:far-x};}
    return this.ear={all,own,out};
  }
  // Shares of arms, legs and trunk for each point of a surface.
  share(set){
    if(set.groups)return set.groups;const kind=this.model.joints.map(j=>/^(UpperArm|Forearm|Hand|Index|Middle|Ring|Little|Thumb)/.test(j.name)?1:/^(Thigh|Shin|Foot|Toe)/.test(j.name)?2:/^(Head|Eye)/.test(j.name)?3:0);
    return set.groups={kind};
  }
  weights(set,i){
    if(set===this.skin){let k=this.from.length-1;while(this.from[k]>i)k--;const q=this.model.parts[this.bare[k]],o=(i-this.from[k])*q.reach;return [q.j,q.w,o,q.reach];}
    return [set.j,set.w,i*set.reach,set.reach];
  }
  // ---- One form as ways over a surface: {i: points, d: three numbers each} ----
  limbOf(f){
    // Each joint carries the ones after it. go: how far the joint moves, and how its own part grows.
    const {joints}=this.model,q=f.limb(),n=joints.length,go=new Float64Array(3*n),grow=Array.from({length:n},()=>null);
    joints.forEach((j,i)=>{const s=j.name.endsWith('_L')?'_L':j.name.endsWith('_R')?'_R':'',plain=j.name.replace(/_[LR]$/,'');
      if(q.stretch?.[plain]){const [x,y,z,k]=q.stretch[plain];grow[i]=(a,b,c)=>{const t=k*(a*x+b*y+c*z);return [t*x,t*y,t*z];};}
      if(q.grow?.[j.name]){const [x,y,z]=q.grow[j.name];grow[i]=(a,b,c)=>[a*x,b*y,c*z];}
      if(q.along?.[plain]){const [to,k,from]=q.along[plain],A=this.at[(from||plain)+s],B=this.at[to+s],l=len(B[0]-A[0],B[1]-A[1],B[2]-A[2]),x=(B[0]-A[0])/l,y=(B[1]-A[1])/l,z=(B[2]-A[2])/l;grow[i]=(a,b,c)=>{const t=k*(a*x+b*y+c*z);return [t*x,t*y,t*z];};}});
    for(let i=0;i<n;i++){const j=joints[i],u=j.up;if(u>=0){const A=joints[u].at,g=grow[u]?.(j.at[0]-A[0],j.at[1]-A[1],j.at[2]-A[2])||[0,0,0];for(let c=0;c<3;c++)go[3*i+c]=go[3*u+c]+g[c];}const own=q.set?.[j.name];if(own)for(let c=0;c<3;c++)go[3*i+c]+=own[c];}
    // Longer legs go down from the hips, so that nothing above them has to move. ground() says
    // where the feet are then.
    return {go,grow};
  }
  carry(limb,set,i,x,y,z,o){
    const [J,W,a,reach]=this.weights(set,i),{joints}=this.model;
    for(let k=a;k<a+reach;k++){const w=W[k];if(!(w>0))continue;const j=J[k],A=joints[j].at;o[0]+=w*limb.go[3*j];o[1]+=w*limb.go[3*j+1];o[2]+=w*limb.go[3*j+2];const g=limb.grow[j];if(g){const q=g(x-A[0],y-A[1],z-A[2]);o[0]+=w*q[0];o[1]+=w*q[1];o[2]+=w*q[2];}}
  }
  // The helpers that the body forms use.
  tools(){
    if(this.B)return this.B;const at=this.at,B={at};
    const axis={};const line=(a,b,s)=>axis[a+s]??=(()=>{const A=at[a+s],E=at[b+s],l=len(E[0]-A[0],E[1]-A[1],E[2]-A[2]);return {A,l,u:[(E[0]-A[0])/l,(E[1]-A[1])/l,(E[2]-A[2])/l],s:s==='_L'?1:-1};})();
    // Around a bone: how(t,f,s) gives the thickness to add at a part t of its length, in front or
    // behind (f) and on the outer or inner side (s).
    B.limb=(p,w,o,a,b,how)=>{const s=p[0]<0?'_R':'_L',k=w.of(a+s)+(a==='Forearm'?w.of('ForearmTwist'+s):0);if(!(k>.001)||!at[b+s])return;const q=line(a,b,s),x=p[0]-q.A[0],y=p[1]-q.A[1],z=p[2]-q.A[2],t=x*q.u[0]+y*q.u[1]+z*q.u[2],rx=x-t*q.u[0],ry=y-t*q.u[1],rz=z-t*q.u[2],l=len(rx,ry,rz)||1,d=k*how(t/q.l,rz/l,rx*q.s/l);o[0]+=d*rx/l;o[1]+=d*ry/l;o[2]+=d*rz/l;};
    // Out of the trunk, as from a cylinder that is wider than it is deep.
    B.out=(p,o,d)=>{const x=p[0]/.0225,z=(p[2]+.005)/.0121,l=Math.sqrt(x*x+z*z)||1;o[0]+=d*x/l;o[2]+=d*z/l;};
    B.throat=(p,w,o,d)=>{const a=at.Neck,e=at.Head,k=ramp(a[1]-.03,a[1]+.02,p[1])*ramp(e[1]+.03,e[1]-.03,p[1])*ramp(.11,.07,Math.abs(p[0]));if(!k)return;const z=p[2]-(a[2]+(e[2]-a[2])*clamp((p[1]-a[1])/(e[1]-a[1]),0,1)),l=Math.sqrt(p[0]*p[0]+z*z)||1;o[0]+=d*k*p[0]/l;o[2]+=d*k*z/l;};
    return this.B=B;
  }
  ways(name,less,set){
    const key=name+(less?'-':'+')+(set===this.skin?'s':'b');if(this.cacheOf.has(key))return this.cacheOf.get(key);
    const f=FORMS[name],out=new Float32Array(3*set.n),p=set.p,o=[0,0,0],sign=less?-1:1,flip=less&&(f.faceLess||f.bodyLess);
    if(f.limb&&!(less&&f.only)){const limb=this.limbOf(f);for(let i=0;i<set.n;i++){o[0]=o[1]=o[2]=0;this.carry(limb,set,i,p[3*i],p[3*i+1],p[3*i+2],o);out[3*i]+=sign*o[0];out[3*i+1]+=sign*o[1];out[3*i+2]+=sign*o[2];}}
    const body=less&&f.bodyLess?f.bodyLess:less&&f.only?null:f.body;
    if(body){
      const run=body(this.tools()),{kind}=this.share(set),number=this.numberOf,at=[0,0,0],k=less&&f.scaleLess||1;let J,W,a,reach;
      const w={trunk:0,leg:0,of:n=>{const j=number.get(n);let s=0;for(let q=a;q<a+reach;q++)if(J[q]===j)s+=W[q];return s;}};
      for(let i=0;i<set.n;i++){[J,W,a,reach]=this.weights(set,i);let t=0,l=0;for(let q=a;q<a+reach;q++){const c=kind[J[q]];if(c===0)t+=W[q];else if(c===2)l+=W[q];}w.trunk=t;w.leg=l;at[0]=p[3*i];at[1]=p[3*i+1];at[2]=p[3*i+2];o[0]=o[1]=o[2]=0;run(at,w,o);out[3*i]+=sign*k*o[0];out[3*i+1]+=sign*k*o[1];out[3*i+2]+=sign*k*o[2];}
    }
    const face=less&&f.faceLess?f.faceLess:f.face;if(face&&this.known)this.faceWays(face(this.marks()),set,out,sign*(less&&f.scaleLess||1),f);
    if(f.eye&&set===this.skin)this.eyeWays(f.eye,out,sign);
    if(f.eyeMove&&set===this.skin)this.eyes.forEach((e,k)=>this.eyeWays({move:f.eyeMove[k],own:k},out,sign));
    if(f.ear&&set===this.skin&&!(less&&f.only)){const {all,own,out:ear}=this.ears(),c=this.clay;for(const v of all){const s=c.B[3*v]<0?-1:1,b=ear[s].base,w=own[v]*sign,x=c.B[3*v]-b[0],y=c.B[3*v+1]-b[1],z=c.B[3*v+2]-b[2],g=f.ear.size||0;let a=g*x,d=g*y,e=g*z;if(f.ear.out)a+=s*f.ear.out/1000*clamp(.35-z/.03,0,1.3);for(let j=c.rs[v];j<c.rs[v+1];j++){const i=3*c.rl[j];if(i<out.length){out[i]+=w*a;out[i+1]+=w*d;out[i+2]+=w*e;}}}}
    let m=0;for(let i=0;i<set.n;i++)if(out[3*i]||out[3*i+1]||out[3*i+2])m++;const ids=new Int32Array(m),d=new Float32Array(3*m);m=0;for(let i=0;i<set.n;i++)if(out[3*i]||out[3*i+1]||out[3*i+2]){ids[m]=i;d.set(out.subarray(3*i,3*i+3),3*m++);}
    const r={i:ids,d};this.cacheOf.set(key,r);return r;
  }
  // The pulls of a face form at one place, in millimetres.
  pulls(list,L){
    const go=[];for(const q of list){if(typeof q==='function'){go.push(q);continue;}if(q.path){go.push(this.fold(q,L));continue;}const [a,b,c]=q.at,[dx,dy,dz]=q.way,[sx,sy,sz]=q.size.map(s=>1/(s*s)),mid=a===0;
      if(q.one)go.push((X,Y,Z,o)=>{const x=X-a,y=Y-b,z=Z-c,e=x*x*sx+y*y*sy+z*z*sz;if(e<4){const w=hill(e);o[0]+=w*dx;o[1]+=w*dy;o[2]+=w*dz;}});
      // On the middle line the two sides are one, and it moves neither left nor right.
      else if(mid)go.push((X,Y,Z,o)=>{const y=Y-b,z=Z-c,e=X*X*sx+y*y*sy+z*z*sz;if(e<4){const w=hill(e);o[1]+=w*dy;o[2]+=w*dz;}});
      else go.push((X,Y,Z,o)=>{const y=Y-b,z=Z-c,f=y*y*sy+z*z*sz;if(f>=4)return;const l=X-a,r=X+a,u=hill(l*l*sx+f),v=hill(r*r*sx+f);if(!(u+v>0))return;const w=(u*u+v*v)/(u+v);o[0]+=dx*(u-v);o[1]+=w*dy;o[2]+=w*dz;});}
    return (X,Y,Z,o)=>{for(const g of go)g(X,Y,Z,o);};
  }
  // How a fold lies in the skin: down in its line, and up a little on both sides.
  fold({path,deep,wide,where},L){
    const flat=!!where,salt=Math.round(path[0][1]*7+path.at(-1)[1]*13+path[0][0]);return (X,Y,Z,o)=>{const a=Math.abs(X);if(flat&&(where==='forehead'?Z<96:Z<70||Z>118))return;const free=where==='forehead'&&path[0][0]===0?1:0;if(flat)Y+=(chance(X*.11+40,salt)-.5)*(free?3.2:1.2);let best=1e9,end=0;
      for(let k=0;k+1<path.length;k++){const A=path[k],B=path[k+1],ux=B[0]-A[0],uy=B[1]-A[1],uz=flat?0:B[2]-A[2],l=ux*ux+uy*uy+uz*uz,t=clamp(((a-A[0])*ux+(Y-A[1])*uy+(flat?0:(Z-A[2])*uz))/l,0,1),x=a-A[0]-t*ux,y=Y-A[1]-t*uy,z=flat?0:(Z-A[2]-t*uz)*.35,d=x*x+y*y+z*z;if(d<best){best=d;end=(k+t)/(path.length-1);}}
      const q=best/(wide*wide);if(q>=16)return;const fade=ramp(0,.2,path[0][0]===0?1:end)*ramp(1,.72,end)*.85+.15*(end>0&&end<1?1:0),cut=hill(q*1.4),lip=(flat?.22:.34)*hill((Math.sqrt(q)-2)*(Math.sqrt(q)-2)/1.1),h=fade*deep*(lip-cut)*(free?clamp(1.9*chance(X*.075+90,salt+3)-.15,.3,1.3):.7+.5*chance((X+Y)*.12+70,salt+5)),x=X*.55,z=Math.max(20,Z-45),l=Math.sqrt(x*x+z*z);o[0]+=h*x/l;o[2]+=h*z/l;};
  }
  faceWays(list,set,out,sign,f){
    const L=this.marks(),run=this.pulls(list,L),p=set.p,o=[0,0,0],low=L.y0-.24;
    // The lids stay on the ball: near an eye the skin goes as one piece with it.
    const eyes=this.eyes.map(e=>{o[0]=o[1]=o[2]=0;run(e.at[0]*1000,(e.at[1]-L.y0)*1000,e.at[2]*1000,o);return {at:e.at,go:[...o]};});
    for(let i=0;i<set.n;i++){
      const x=p[3*i],y=p[3*i+1],z=p[3*i+2];if(y<low)continue;o[0]=o[1]=o[2]=0;run(x*1000,(y-L.y0)*1000,z*1000,o);
      for(const e of eyes){const a=x-e.at[0],b=y-e.at[1],c=z-e.at[2],r=Math.sqrt(a*a+b*b+c*c);if(r<.026){const g=ramp(.0146,.026,r);for(let k=0;k<3;k++)o[k]=e.go[k]+(o[k]-e.go[k])*g;}}
      const s=sign*.001;out[3*i]+=s*o[0];out[3*i+1]+=s*o[1];out[3*i+2]+=s*o[2];
    }
  }
  // Changes of the eyes themselves. Around the ball the lids go with them, further out the skin gives way.
  eyeWays(q,out,sign){
    const p=this.skin.p,L=this.marks();this.eyes.forEach((e,k)=>{if(q.own!==undefined&&q.own!==k)return;const s=e.at[0]<0?-1:1,m=q.move?[q.own===undefined?s*q.move[0]:q.move[0],q.move[1],q.move[2]]:[0,0,0],lids=q.lids?this.model.parts[this.bare[0]].shapes['blink_'+e.side+'_half']:null;
      for(let i=0;i<this.skin.n;i++){const x=p[3*i]-e.at[0],y=p[3*i+1]-e.at[1],z=p[3*i+2]-e.at[2],r=Math.sqrt(x*x+y*y+z*z);if(r<.036){const g=ramp(.036,.0150,r);let a=m[0]*.001,b=m[1]*.001,c=m[2]*.001;if(q.size){a+=q.size*x;b+=q.size*y;c+=q.size*z;}if(q.turn){a-=s*q.turn*y;b+=s*q.turn*x;}out[3*i]+=sign*g*a;out[3*i+1]+=sign*g*b;out[3*i+2]+=sign*g*c;}
        if(lids&&3*i<lids.length){const w=sign*q.lids;out[3*i]+=w*lids[3*i];out[3*i+1]+=w*lids[3*i+1];out[3*i+2]+=w*lids[3*i+2];}}});
  }
  // How far each eye goes and grows, and how far the lids are closed by all forms together.
  eyesOf(){
    return this.eyes.map((e,k)=>{const r={go:[0,0,0],size:0,turn:0,lids:0},s=e.at[0]<0?-1:1;
      for(const [name,v] of Object.entries(this.amounts)){if(!v)continue;const f=FORMS[name],less=v<0,a=Math.abs(v),sign=less?-1:1;
        if(f.eye){r.size+=v*(f.eye.size||0);r.turn+=s*v*(f.eye.turn||0);r.lids+=v*(f.eye.lids||0);if(f.eye.move){r.go[0]+=s*v*f.eye.move[0]*.001;r.go[1]+=v*f.eye.move[1]*.001;r.go[2]+=v*f.eye.move[2]*.001;}}
        if(f.eyeMove)for(let c=0;c<3;c++)r.go[c]+=v*f.eyeMove[k][c]*.001;
        const face=less&&f.faceLess?f.faceLess:f.face;if(face&&this.known){const o=[0,0,0],L=this.marks();this.pulls(face(L),L)(e.at[0]*1000,(e.at[1]-L.y0)*1000,e.at[2]*1000,o);for(let c=0;c<3;c++)r.go[c]+=sign*a*(less&&f.scaleLess||1)*o[c]*.001;}
        if(f.limb&&!(less&&f.only)){const g=this.limbOf(f),j=this.numberOf.get('Eye_'+e.side);for(let c=0;c<3;c++)r.go[c]+=v*g.go[3*j+c];}}
      return r;});
  }
  // The joints after all forms, in the order of the model.
  bones(){
    const n=this.model.joints.length,out=new Float32Array(3*n),sum=new Float64Array(3*n);
    for(const [name,v] of Object.entries(this.amounts)){const f=FORMS[name];if(!v||!f.limb||v<0&&f.only)continue;const g=this.limbOf(f);for(let i=0;i<3*n;i++)sum[i]+=v*g.go[i];}
    this.model.joints.forEach((j,i)=>{for(let c=0;c<3;c++)out[3*i+c]=j.at[c]+sum[3*i+c];});
    const eyes=this.eyesOf();this.eyes.forEach((e,k)=>{const i=this.numberOf.get('Eye_'+e.side),more=this.eyeStep[k];for(let c=0;c<3;c++)out[3*i+c]=e.at[c]+eyes[k].go[c]+more[c];});
    return out;
  }
  formed(set){
    const p=set.p.slice(),sum=this.sum?.length===p.length?this.sum.fill(0):this.sum=new Float64Array(p.length);
    for(const name of names){const v=this.amounts[name];if(!v)continue;const a=Math.abs(v),{i,d}=this.ways(name,v<0,set);for(let k=0;k<i.length;k++){const o=3*i[k];sum[o]+=a*d[3*k];sum[o+1]+=a*d[3*k+1];sum[o+2]+=a*d[3*k+2];}}
    for(let k=0;k<p.length;k++)p[k]+=sum[k];return p;
  }
  // ---- For the window ----
  // Sets one form. quick: the strokes ride along as they lie, for as long as a slider moves. Call
  // it once more without quick when the hand lets go. All of these give back what changed, as
  // settle() says.
  form(name,v,quick=false){return this.forms({...this.amounts,[amount(name,v)]:v},quick);}
  forms(all,quick=false){
    const next={};for(const [k,v] of Object.entries(all)){const name=amount(k,v);if(v)next[name]=v;}
    this.amounts=next;this.eyesNow=null;this.riding=quick&&this.strokes.length>0;
    const a=this.riding?this.clay.ride(this.formed(this.skin)):this.clay.reform(this.formed(this.skin));
    if(this.under){const b=this.formed(this.body);if(this.riding){this.under.ride(b);this.stale=true;}else this.stale=this.under.reform(b).count>0||this.stale;}
    return this.settle(a&&a.count<this.clay.raw?a:null);
  }
  // The strokes of a file, in their order. Those at the beginning that did not change stay.
  sculpt(strokes){const copy=()=>strokes.map(s=>({...s}));this.clay.replay(copy());this.under?.replay(copy());this.stale=true;return this.settle();}
  // One stroke of the hand, as in Clay: start, dab for each movement, finish. A place on the
  // clothes is taken to the body under them.
  start(brush){if(this.riding)this.forms(this.amounts);this.clay.start(brush);this.under?.start(brush);this.pick=null;}
  dab(place,normal=[0,0,0],move=null){
    const grab=this.clay.stroke?.brush==='grab';
    if(!grab||!this.pick){
      const gap=(c,v)=>len(c.P[3*v]-place[0],c.P[3*v+1]-place[1],c.P[3*v+2]-place[2]),lean=normal[0]||normal[1]||normal[2]?1e-4:0,find=c=>c.near(...place,...normal,lean),a=find(this.clay),far=gap(this.clay,a);let clay=this.clay;
      if(far>.002){const b=this.under&&find(this.under),other=this.under&&gap(this.under,b)<far,v=other?b:a;if(other)clay=this.under;place=[...clay.P.subarray(3*v,3*v+3)];normal=[...clay.N.subarray(3*v,3*v+3)];}
      this.pick=clay.note(place,normal);
    }
    const a=this.clay.dabAt(this.pick,move);if(this.under?.dabAt(this.pick,move).count)this.stale=true;return this.settle(a.net?null:a);
  }
  finish(){const s=this.clay.finish();this.under?.finish();return s;}
  undo(){const a=this.clay.undo();if(!a)return null;this.under?.undo();this.stale=true;return this.settle(a.net?null:a);}
  redo(){const a=this.clay.redo();if(!a)return null;this.under?.redo();this.stale=true;return this.settle(a.net?null:a);}
  // ---- Everything that goes with the skin ----
  // What stays the same for as long as the model is the same.
  ready(){
    if(this.R)return this.R;const R=this.R={};const {parts}=this.model,p=this.skin.p;
    // The skin around each eye, and the ring of it that says whether the whole eye was moved.
    R.zone=new Uint8Array(this.skin.n);R.eyes=this.eyes.map((e,k)=>{const near=[],ring=[],sector=[];let skip=0;for(let i=0;i<this.skin.n;i++){const a=p[3*i]-e.at[0],b=p[3*i+1]-e.at[1],c=p[3*i+2]-e.at[2],r=len(a,b,c);if(r>=.027)continue;R.zone[i]|=1<<k;if(r<.0176)near.push(i);else if(r>.0195&&c>0){const s=(a>0?1:0)+(b>0?2:0)+(Math.abs(a)>Math.abs(b)?4:0);if(skip++%5===0){ring.push(i);sector.push(s);}}}return {near:Int32Array.from(near),ring:Int32Array.from(ring),sector};});
    // Each point of a garment, and of what lies on the feet, hangs on the body next to it.
    if(this.body){const grid=new S.Grid(this.under.B,this.under.n,.012),u=this.under;
      R.tie=q=>{const m=q.length/3,ids=[],w=[],first=new Int32Array(m+1);for(let i=0;i<m;i++){const x=q[3*i],y=q[3*i+1],z=q[3*i+2],v=grid.near(x,y,z),at=ids.length;let all=0;const add=k=>{for(let j=at;j<ids.length;j++)if(ids[j]===k)return;const a=u.B[3*k]-x,b=u.B[3*k+1]-y,c=u.B[3*k+2]-z,s=1/(a*a+b*b+c*c+4e-6);ids.push(k);w.push(s);all+=s;};add(v);for(let j=u.vs[v];j<u.vs[v+1];j++)for(let c=0;c<3;c++)add(u.T[u.vt[j]+c]);for(let j=at;j<ids.length;j++)w[j]/=all;first[i+1]=ids.length;}return {first,ids:Int32Array.from(ids),w:Float32Array.from(w)};};
      R.nets=parts.map((q,i)=>q.net&&{part:i,...q.net,tie:R.tie(q.net.p)}).filter(Boolean);
      for(const n of R.nets){const pairs=new Set();for(let k=0;k<n.t.length;k+=3)for(let c=0;c<3;c++){const a=n.t[k+c],b=n.t[k+(c+1)%3];pairs.add(a<b?a*1e6+b:b*1e6+a);}n.pairs=Int32Array.from([...pairs].flatMap(k=>[Math.floor(k/1e6),k%1e6]));}
    }
    R.worn=parts.map((q,i)=>i).filter(i=>parts[i].skinned&&!parts[i].net&&!this.bare.includes(i)&&!this.eyes.some(e=>e.part===i));return R;
  }
  // How far the body under some points went, for clothes and for what lies on the body.
  drift(tie,m,pairs){
    const u=this.under,d=new Float32Array(3*m);for(let i=0;i<m;i++)for(let j=tie.first[i];j<tie.first[i+1];j++){const v=3*tie.ids[j],w=tie.w[j];d[3*i]+=w*(u.P[v]-u.B[v]);d[3*i+1]+=w*(u.P[v+1]-u.B[v+1]);d[3*i+2]+=w*(u.P[v+2]-u.B[v+2]);}
    // Cloth does not follow every small form.
    if(pairs)for(let k=0;k<3;k++){const s=new Float32Array(3*m),c=new Uint16Array(m);for(let j=0;j<pairs.length;j+=2){const a=pairs[j],b=pairs[j+1];c[a]++;c[b]++;for(let e=0;e<3;e++){s[3*a+e]+=d[3*b+e];s[3*b+e]+=d[3*a+e];}}for(let i=0;i<m;i++)if(c[i])for(let e=0;e<3;e++)d[3*i+e]=.5*d[3*i+e]+.5*s[3*i+e]/c[i];}
    return d;
  }
  // The flat pattern of a garment made to measure: where the body under it grew, the cloth is cut
  // larger by as much, along and across its threads.
  cut(net,now){
    const {p,t,flat}=net,out=flat.slice();
    for(let k=0;k<t.length;k+=3){
      const f=(q,a,b)=>[q[3*b]-q[3*a],q[3*b+1]-q[3*a+1],q[3*b+2]-q[3*a+2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
      const a0=f(p,t[k],t[k+1]),b0=f(p,t[k],t[k+2]),a1=f(now,t[k],t[k+1]),b1=f(now,t[k],t[k+2]),o=2*k,ux=flat[o+2]-flat[o],uy=flat[o+3]-flat[o+1],vx=flat[o+4]-flat[o],vy=flat[o+5]-flat[o+1],det=ux*vy-uy*vx;if(!(Math.abs(det)>1e-12))continue;
      // What the change in space does to the metric of the cloth, seen in the pattern's own axes.
      const inv=[vy/det,-uy/det,-vx/det,ux/det],metric=(a,b)=>{const E=dot(a,a),F=dot(a,b),G=dot(b,b),m=(i,j)=>{const p0=inv[i],p1=inv[i+1===1?2:i+1],q0=inv[j],q1=inv[j+1===1?2:j+1];return 0;};const A=[inv[0],inv[1]],B=[inv[2],inv[3]];
        // d(place)/d(x) = a*A0 + b*A1 with [x y] = [u v] s, so s = inverse.
        const sx=[inv[0],inv[1]],sy=[inv[2],inv[3]];return [sx[0]*sx[0]*E+2*sx[0]*sx[1]*F+sx[1]*sx[1]*G,sx[0]*sy[0]*E+(sx[0]*sy[1]+sx[1]*sy[0])*F+sx[1]*sy[1]*G,sy[0]*sy[0]*E+2*sy[0]*sy[1]*F+sy[1]*sy[1]*G];};
      const M0=metric(a0,b0),M1=metric(a1,b1),xx=clamp(Math.sqrt(M1[0]/Math.max(1e-9,M0[0])),.5,2),yy=clamp(Math.sqrt(M1[2]/Math.max(1e-9,M0[2])),.5,2),shear=clamp((M1[1]/Math.sqrt(M1[0]*M1[2])-M0[1]/Math.sqrt(M0[0]*M0[2]))*.5,-.3,.3);
      const put=(c,x,y)=>{out[o+2*c]=flat[o]+x*xx+y*yy*shear;out[o+2*c+1]=flat[o+1]+y*yy+x*xx*shear;};put(1,ux,uy);put(2,vx,vy);
    }
    return out;
  }
  // Brings eyes, lids, clothes and shoes to where the skin is now. a: what Clay says has changed in
  // the skin, or nothing for everything. Gives a list with one entry for each part of the model:
  //   {part, index, p, n}   index: points of that part, or null for all of them in their order
  //   {part, net: places of the net that the garment hangs on, flat: its pattern}
  // and bones, the joints at rest, when they moved.
  settle(a=null){
    const R=this.ready(),{parts}=this.model,c=this.clay,out=[],F0=c.F0;let near=a?0:3;
    if(a)for(let k=0;k<a.count;k++)if(a.index[k]<this.skin.n)near|=R.zone[a.index[k]];
    if(!a)a=c.everything();const p=a.p,n=a.n;let extra=null;
    // Lids slide over the ball. They neither lift off it nor go through it.
    if(near){
      const eyes=this.eyesNow??=this.eyesOf(),all=this.fixed??=this.eyes.map(()=>new Map());this.eyeStep=this.eyes.map((e,k)=>{
        if(!(near>>k&1))return this.eyeStep[k];const {ring,sector}=R.eyes[k],P=c.P,fixed=all[k];fixed.clear();
        const sum=Array.from({length:8},()=>[0,0,0,0]);for(let j=0;j<ring.length;j++){const v=3*c.of[ring[j]],s=sum[sector[j]];s[0]+=P[v]-F0[v];s[1]+=P[v+1]-F0[v+1];s[2]+=P[v+2]-F0[v+2];s[3]++;}
        // The eye goes along only as far as the skin all around it goes the same way.
        const step=[0,1,2].map(q=>{let lo=Infinity,hi=-Infinity;for(const s of sum)if(s[3]){const v=s[q]/s[3];if(v<lo)lo=v;if(v>hi)hi=v;}return lo>0?lo:hi<0?hi:0;}),at=e.at.map((v,q)=>v+eyes[k].go[q]);
        for(const i of R.eyes[k].near){const v=3*c.of[i];if(P[v]===F0[v]&&P[v+1]===F0[v+1]&&P[v+2]===F0[v+2]&&!step[0]&&!step[1]&&!step[2])continue;const r=len(F0[v]-at[0],F0[v+1]-at[1],F0[v+2]-at[2]),h=ramp(.0176,.0138,r);if(!(h>0))continue;const x=P[v]-at[0]-step[0],y=P[v+1]-at[1]-step[1],z=P[v+2]-at[2]-step[2],l=len(x,y,z)||1,f=(l+(r-l)*h)/l;fixed.set(c.of[i],[at[0]+step[0]+x*f,at[1]+step[1]+y*f,at[2]+step[2]+z*f]);}
        return step;});
      extra=eyes;
    }
    if(this.fixed?.some(m=>m.size))for(let k=0;k<a.count;k++){if(a.index[k]<this.skin.n&&!R.zone[a.index[k]])continue;const q=this.fixed[0].get(c.of[a.index[k]])||this.fixed[1]?.get(c.of[a.index[k]]);if(q){p[3*k]=q[0];p[3*k+1]=q[1];p[3*k+2]=q[2];}}
    // The joined skin, taken apart again. Points that a finer net brought belong to the part of their parents.
    const own=this.owners(),many=this.bare.map(()=>0);for(let k=0;k<a.count;k++)many[own.part[a.index[k]]]++;
    const part=this.bare.map((i,k)=>({part:i,index:new Int32Array(many[k]),p:new Float32Array(3*many[k]),n:new Float32Array(3*many[k])})),at=many.map(()=>0);
    for(let k=0;k<a.count;k++){const i=a.index[k],o=part[own.part[i]],q=at[own.part[i]]++;o.index[q]=own.number[i];for(let e=0;e<3;e++){o.p[3*q+e]=p[3*k+e];o.n[3*q+e]=n[3*k+e];}}
    for(const o of part)if(o.index.length)out.push(o);
    if(extra){const moved=JSON.stringify([extra,this.eyeStep]);if(moved!==this.eyesWere){this.eyesWere=moved;this.eyes.forEach((e,k)=>{if(e.part>=0)out.push({part:e.part,index:null,...this.ball(k,extra[k])});});}}
    let bones=null;
    if(this.under&&this.stale){this.stale=false;
      for(const net of R.nets){const d=this.drift(net.tie,net.p.length/3,net.pairs),now=net.p.slice();for(let k=0;k<now.length;k++)now[k]+=d[k];out.push({part:net.part,net:now,flat:this.cut(net,now)});}
      for(const i of R.worn)out.push({part:i,index:null,...this.worn(i)});
      out.push({under:this.under.places().subarray(0,3*this.body.n)});
    }
    const b=this.bones(),was=this.bonesWere||Float32Array.from(this.model.joints.flatMap(j=>j.at));if(b.some((v,k)=>v!==was[k]))bones=b;this.bonesWere=b;
    const r={parts:out,bones};if(c.raw!==this.netWas&&(c.raw!==this.skin.n||this.netWas)){r.net=true;}this.netWas=c.raw;return r;
  }
  ball(k,eye){const e=this.eyes[k],q=this.model.parts[e.part],s=this.eyeStep?.[k]||[0,0,0],p=q.p.slice();for(let i=0;i<p.length;i++){const c=i%3,d=q.p[i]-e.at[c];p[i]=q.p[i]+eye.go[c]+s[c]+eye.size*d;}return {p,n:q.n};}
  // Shoes and socks keep their own shape. They go with the bones, and grow with the foot.
  worn(i){
    const q=this.model.parts[i],set={p:q.p,n:q.p.length/3,j:q.j,w:q.w,reach:q.reach},d=new Float32Array(q.p.length),o=[0,0,0];
    for(const name of names){const v=this.amounts[name],f=FORMS[name];if(!v||!f.limb||v<0&&f.only)continue;const g=this.limbOf(f);for(let k=0;k<set.n;k++){o[0]=o[1]=o[2]=0;this.carry(g,set,k,q.p[3*k],q.p[3*k+1],q.p[3*k+2],o);for(let c=0;c<3;c++)d[3*k+c]+=v*o[c];}}
    if(!/sole|shoe|tab|lining|tongue|lace/i.test(q.name)&&this.under){const u=this.under,t=this.R['tie'+i]??=this.R.tie(q.p),b=this.drift(t,set.n);for(let k=0;k<d.length;k++)d[k]=b[k];}
    const p=q.p.slice();for(let k=0;k<p.length;k++)p[k]+=d[k];return {p,n:q.n};
  }
  // Which part each point of the joined skin belongs to, and its number there.
  owners(){
    const c=this.clay;if(this.own?.raw===c.raw)return this.own;const part=new Uint8Array(c.raw),number=new Int32Array(c.raw),count=this.bare.map((i,k)=>this.model.parts[i].p.length/3);
    this.bare.forEach((i,k)=>{for(let v=0;v<count[k];v++){part[this.from[k]+v]=k;number[this.from[k]+v]=v;}});
    for(let i=this.skin.n;i<c.raw;i++){const k=part[c.parents[2*(i-this.skin.n)]];part[i]=k;number[i]=count[k]++;}
    return this.own={raw:c.raw,part,number};
  }
  // The whole person as it is now, whatever was told before. This is what a renderer needs that has
  // just read a film in which the person has another shape.
  all(){this.stale=true;this.eyesWere=this.bonesWere=null;const r=this.settle();r.bones=this.bones();return r;}
  // ---- For the film ----
  // All that the renderer and the hair need, as one row of whole numbers and as arrays.
  finished(){
    const r=this.all(),{parts}=this.model,c=this.clay,own=this.owners(),p=new Map(),n=new Map();
    for(const q of r.parts)if(q.part!==undefined&&!q.net){if(!q.index){p.set(q.part,q.p);n.set(q.part,q.n);}else{const m=q.index.length,a=new Float32Array(3*m),b=new Float32Array(3*m);for(let k=0;k<m;k++)for(let e=0;e<3;e++){a[3*q.index[k]+e]=q.p[3*k+e];b[3*q.index[k]+e]=q.n[3*k+e];}p.set(q.part,a);n.set(q.part,b);}}
    // The model's own normals hold more than the net does. They turn by as much as the net turned.
    this.bare.forEach((i,k)=>{const old=parts[i].n,now=n.get(i);if(!old||c.raw!==this.skin.n)return;for(let v=0;v<old.length/3;v++){const w=3*c.of[this.from[k]+v],b=this.Nbase??=this.baseNormals();let x=now[3*v]+old[3*v]-b[w],y=now[3*v+1]+old[3*v+1]-b[w+1],z=now[3*v+2]+old[3*v+2]-b[w+2];const l=len(x,y,z)||1;now[3*v]=x/l;now[3*v+1]=y/l;now[3*v+2]=z/l;}});
    const added=this.bare.map(()=>[]),tri=c.raw===this.skin.n?null:this.bare.map(()=>[]);
    if(tri){for(let i=this.skin.n;i<c.raw;i++){const o=2*(i-this.skin.n);added[own.part[i]].push(own.number[c.parents[o]],own.number[c.parents[o+1]]);}for(let k=0;k<c.R.length;k++)tri[own.part[c.R[k]]].push(own.number[c.R[k]]);}
    const shapes=this.blinks(p,added,own);
    return {...r,p,n,added,tri,shapes,lids:this.edges(p),bones:this.bones(),ground:this.ground(),standing:this.model.standing===undefined?undefined:this.model.standing+this.lift()};
  }
  ground(){const b=this.bones(),feet=SIDES.map(s=>this.numberOf.get('Foot_'+s)).filter(i=>i!==undefined);return feet.length?feet.reduce((a,i)=>a+b[3*i+1]-this.model.joints[i].at[1],0)/feet.length:0;}
  lift(){const h=this.numberOf.get('Head');return (h===undefined?0:this.bones()[3*h+1]-this.model.joints[h].at[1])-this.ground();}
  baseNormals(){const keep=new S.Clay({p:this.skin.p,t:this.skin.t});return keep.N;}
  // The lids shut on the same line as before, whatever was done to them while they were open.
  blinks(p,added,own){
    const out=[];if(!this.eyes.length)return out;const eyes=this.eyesOf(),i0=this.bare[0],part=this.model.parts[i0],c=this.clay;
    Object.entries(part.shapes).forEach(([name,d],number)=>{
      const m=/^blink_([LR])(_half)?$/.exec(name);if(!m)return;const k=this.eyes.findIndex(e=>e.side===m[1]);if(k<0)return;const e=this.eyes[k],q=eyes[k],half=part.shapes['blink_'+m[1]+'_half'],now=d.slice(),rims=this.model.lids?.[m[1]]?.flatMap(r=>r.edge)||[],much=m[2]?.5:1;
      for(let i=0;i<d.length/3;i++){
        const o=3*i;if(!(d[o]||d[o+1]||d[o+2]))continue;const x=part.p[o]-e.at[0],y=part.p[o+1]-e.at[1],z=part.p[o+2]-e.at[2],g=ramp(.036,.0150,len(x,y,z)),dx=d[o],dy=d[o+1];
        now[o]+=g*(q.size*dx-q.turn*dy);now[o+1]+=g*(q.size*dy+q.turn*dx);now[o+2]+=g*q.size*d[o+2];
        if(half)for(let w=0;w<3;w++)now[o+w]-=q.lids*half[o+w];
        const v=3*c.of[i],S0=[0,1,2].map(w=>p.get(i0)[o+w]-c.F0[v+w]-this.eyeStep[k][w]);if(S0[0]||S0[1]||S0[2]){let r=1e9;for(const a of rims){const t=(a[0]-part.p[o])*(a[0]-part.p[o])+(a[1]-part.p[o+1])*(a[1]-part.p[o+1])+(a[2]-part.p[o+2])*(a[2]-part.p[o+2]);if(t<r)r=t;}const w=much*ramp(.008,.0012,Math.sqrt(r));for(let a=0;a<3;a++)now[o+a]-=w*S0[a];}
      }
      const all=added[0].length?[...now]:now;for(let j=0;j<added[0].length;j+=2)for(let w=0;w<3;w++)all.push(.5*(all[3*added[0][j]+w]+all[3*added[0][j+1]+w]));
      const ids=[];for(let i=0;i<all.length/3;i++)if(all[3*i]||all[3*i+1]||all[3*i+2])ids.push(i);const v=new Float32Array(3*ids.length);ids.forEach((i,j)=>{for(let w=0;w<3;w++)v[3*j+w]=all[3*i+w];});
      out.push({part:i0,number,index:Int32Array.from(ids),d:v});
    });
    return out;
  }
  // The edges of the lids, from which the lashes grow, go with the skin beside them.
  edges(p){
    const lids=this.model.lids;if(!lids)return lids;const q=this.model.parts[this.bare[0]].p,now=p.get(this.bare[0]),grid=this.lidGrid??=new S.Grid(q,q.length/3,.0015);
    return Object.fromEntries(Object.entries(lids).map(([s,two])=>[s,two.map(l=>({edge:l.edge.map(a=>{const v=3*grid.near(...a);return a.map((x,c)=>x+now[v+c]-q[v+c]);}),way:l.way}))]));
  }
  // What settle() or finished() gave, as the renderer reads it: a row of 32-bit words.
  //   1 part, added, [parents], triangles, [corners], count or -1, [points], places
  //   2 part, count, places of the net, numbers, pattern     3 count, places of the body below
  //   4 count, places of the joints      5 part, shape, count, [points], ways      0 end
  pack(r,skins=true){
    const bits=[],ints=(...v)=>bits.push(Int32Array.from(v)),raw=a=>bits.push(a instanceof Float32Array||a instanceof Int32Array?a:Int32Array.from(a));
    for(const q of r.parts){
      if(q.under){ints(3,q.under.length/3);raw(q.under);continue;}
      if(q.net){ints(2,q.part,q.net.length/3);raw(q.net);ints(q.flat.length);raw(q.flat);continue;}
      const k=this.bare.indexOf(q.part),added=r.added?.[k]||[],tri=r.tri?.[k];ints(1,q.part,added.length/2);if(added.length){raw(added);}
      ints(tri?tri.length:0);if(tri)raw(tri);
      if(r.p){const p=r.p.get(q.part);ints(-1);raw(p);}else if(!q.index){ints(-1);raw(q.p);}else{ints(q.index.length);raw(q.index);raw(q.p);}
    }
    if(r.bones){ints(4,r.bones.length/3);raw(r.bones);}
    for(const s of r.shapes||[]){ints(5,s.part,s.number,s.index.length);raw(s.index);raw(s.d);}
    ints(0);const size=bits.reduce((a,b)=>a+b.length,0),out=new Int32Array(size);let at=0;for(const b of bits){out.set(b instanceof Float32Array?new Int32Array(b.buffer,b.byteOffset,b.length):b,at);at+=b.length;}
    return out;
  }
}
// The same row as text, for a line of JSON.
function text(words){const b=new Uint8Array(words.buffer,words.byteOffset,words.byteLength);if(typeof Buffer!=='undefined')return Buffer.from(b.buffer,b.byteOffset,b.length).toString('base64');let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode.apply(null,b.subarray(i,i+32768));return btoa(s);}
return {Figure,read,forms:catalog,known,amount,text};
});

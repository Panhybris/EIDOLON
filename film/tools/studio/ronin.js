'use strict';
const T=require('three'),{Kit,mat,aim,matrix}=require('./kit');
const V=T.Vector3,up=new V(0,1,0),normal=new V(0,0,1);
const blend=t=>{t=Math.min(1,Math.max(0,t));return t*t*t*(10+t*(-15+6*t));};
const pulse=(t,a,b)=>t<0?blend(1+t/a):blend(1-t/b);

function fold(kit,paint,rows,count,wrinkles){
  const xyz=[],ix=[];
  for(const [j,[height,width,depth,crease]] of rows.entries()){
    for(let i=0;i<count;i++){
      const u=i*Math.PI*2/count,f=1+crease*Math.cos(wrinkles*u+.5*j);
      xyz.push(width*Math.cos(u)*f,height,depth*Math.sin(u)*f);
      if(j){
        const a=i+(j-1)*count,b=(i+1)%count+(j-1)*count;
        ix.push(a,a+count,b,b,a+count,b+count);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));geo.setIndex(ix);
  kit.part(paint,geo);
}
function dress(actor,select){
  const parts=[],D=actor.side,robe=mat(actor.robe,.82),trim=mat(actor.trim,.72);
  const pants=mat(D===1?'182031':'32212a',.91),silk=mat('14111c',.76);
  const brass=mat('bc8745',.34,.66),white=mat('dbc9a6',.79),skin=mat('915c41',.76);
  const steel=mat('d2dfeb',.18,.79,.42),edge=mat('fbf7f0',.18,.41,.42,.45);
  function add(name,fn){const set=new Kit();fn(set);parts.push(...set.finish((_,t)=>select(t).bones[name]));}
  add('torso',k=>{
    fold(k,robe,[[-.15,.167,.218,.065],[0,.126,.174,.02],[.13,.139,.176,.025],[.29,.17,.22,.04],[.423,.156,.232,.035],[.512,.103,.155,.018],[.544,.073,.085,.02]],36,9);
    k.loft(trim,[[-.051,.15,.198],[.004,.158,.2],[.083,.149,.196],[.103,.14,.181]],20);
    k.loft(silk,[[.012,.161,.204],[.035,.162,.204]],22);
    k.block(brass,.16,.021,0,.015,.039,.043);
    k.bar(skin,[0,.47,0],[.016,.624,0],.068,.064);
    for(const s of [-1,1]){
      k.block(white,.14,.416,s*.053,.031,.288,.057,.551*s,0,.27);
      k.block(trim,.145,.342,s*.042,.036,.375,.047,s*.493,0,.189);
      for(let j=0;j<3;j++)k.block(robe,.168-j*.005,.314-j*.06,s*.072,.01,.014,.112,0,-s*.4,.26);
    }
    // A lacquered scabbard hanging from the sash.
    k.bar(silk,[.155,.044,-.19],[-.762,-.184,-.213],.021,.016);
    k.bar(brass,[.114,.035,-.19],[.163,.044,-.19],.023);
    k.bar(brass,[-.74,-.18,-.213],[-.77,-.185,-.213],.019);
  });
  add('head',k=>{
    k.loft(skin,[[-.121,.056,.055,.029],[-.095,.079,.077,.023],[-.03,.099,.085,.003],[.056,.098,.084],[.114,.078,.073],[.147,.026,.031]],18);
    k.loft(silk,[[-.15,.068,.064],[-.102,.089,.083,.012],[-.036,.112,.09,.014],[.002,.114,.091,.012]],18);
    k.loft(silk,[[.039,.109,.094],[.123,.102,.091],[.161,.052,.051]],20);
    k.block(silk,.104,.024,0,.014,.012,.136);
    for(const s of [-1,1]){
      k.bar(trim,[.046,-.108,s*.071],[.047,.149,s*.149],.0035);
      k.block(skin,.109,.014,s*.038,.008,.006,.02);
      k.bar(silk,[-.049,.101,s*.069],[-.079,-.131,s*.079],.022,.008);
    }
    // Overlapping straw courses with a stitched dark rim.
    const straw=mat(D===1?'96713f':'574439',.83);
    k.bar(straw,[0,.066,0],[0,.263,0],.349,.042,40);
    k.bar(trim,[0,.06,0],[0,.069,0],.35,.35,40);
    k.bar(silk,[0,.053,0],[0,.063,0],.338,.348,40);
    k.bar(silk,[0,.256,0],[0,.278,0],.057,.042,20);
    for(let i=0;i<32;i++){
      const t=i*Math.PI/16;
      k.bar(D===1?trim:silk,[.344*Math.cos(t),.071,.344*Math.sin(t)],[.046*Math.cos(t),.262,.046*Math.sin(t)],.0019,.0017,4);
    }
  });
  for(const s of [-1,1]){
    add('trouser'+s,k=>{
      fold(k,pants,[[0,.133,.119,.02],[.17,.155,.142,.065],[.52,.184,.146,.11],[.88,.17,.138,.079],[1,.155,.126,.06]],40,10);
      fold(k,trim,[[.925,.169,.138,.074],[.937,.169,.138,.068]],40,10);
    });
    add('foot'+s,k=>{
      k.oval(silk,.038,.071,0,.143,.066,.059);
      k.block(trim,.037,.021,0,.263,.036,.119);
      k.block(pants,0,.106,0,.116,.14,.107);
      for(const b of [-1,1])k.bar(white,[.126,.115,0],[.055,.052,b*.061],.009);
    });
    add('sleeve'+s,k=>{
      fold(k,robe,[[-.06,.049,.048,.01],[.05,.109,.107,.04],[.42,.12,.105,.07],[.87,.134,.128,.09],[1.28,.157,.129,.072]],30,7);
      fold(k,trim,[[1.16,.155,.131,.062],[1.2,.155,.132,.065]],30,7);
    });
    add('wrist'+s,k=>{
      fold(k,robe,[[-.17,.128,.126,.038],[.2,.131,.121,.048],[.64,.123,.114,.07],[.72,.111,.094,.084]],26,7);
      fold(k,trim,[[.695,.119,.103,.073],[.734,.118,.098,.07]],26,7);
      k.bar(silk,[0,.31,0],[0,1,0],.07,.041);
      for(let j=0;j<5;j++)k.bar(pants,[0,.74+j*.047,0],[0,.753+j*.047,0],.055-j*.002,.055-j*.002);
    });
    add('hand'+s,k=>{
      k.oval(silk,0,0,0,.055,.059,.047);
      for(let j=-1;j<3;j++)k.bar(skin,[.034,j*.019,-.026],[.038,j*.019,.022],.008,.01,6);
    });
  }
  add('katana',k=>{
    k.bar(silk,[0,-.213,0],[0,.105,0],.02,.022);
    for(let i=0;i<13;i++)k.bar(trim,[0,-.19+i*.021,0],[0,-.185+i*.021,0],.021,.021,6);
    k.bar(brass,[0,-.215,0],[0,-.201,0],.023);
    k.bar(brass,[0,.087,0],[0,.104,0],.074,.074,24);
    k.bar(roofMetal(),[0,.104,0],[0,.117,0],.067,.067,20);
    k.bar(brass,[0,.112,0],[0,.146,0],.019);
    for(let i=0;i<13;i++){
      const a=i/13,h=.865/13,w=(1-.31*a)*(i===12?.71:1);
      const x=-.027*a*a;
      k.block(steel,x,.146+h*(i+.5),0,.031*w,h+.001,.007,0,0,.063*a);
      k.block(edge,x+.014*w,.146+h*(i+.5),0,.007*w,h+.001,.008,0,0,.063*a);
    }
    function roofMetal(){return mat('33303a',.29,.6);}
  });
  return parts;
}
function pose(actor,t,beats){
  const D=actor.side;
  let stride=0,anticipate=0,impact=0,recover=0,pitch=0,contact=0,attack=0,drop=0;
  let tilt=0;
  for(const b of beats){
    const u=t-b.time,lead=b.lead===D;
    if(Math.abs(u)<.85)tilt+=(lead?1:-1)*pulse(u,.42,.42)*(b.kind==='low'?-.115:.082);
    if(b.kind==='disarm'&&!lead)drop=blend((u-.04)/1.56);
    stride=Math.max(stride,pulse(u,1.51,1.35));
    if(u<-.88||u>.89)continue;
    anticipate+=pulse(u+.33,.52,.33)*(lead?1:.56);
    const enter=pulse(u,.41,.46);
    impact+=enter;attack+=lead?enter:0;
    recover+=pulse(u-.24,.24,.63)*(lead?.48:1);
    contact+=pulse(u,.21,.23);
    pitch+=b.kind==='low'?-.38*enter:b.kind==='high'?.33*enter:0;
  }
  const slow=Math.sin(t*1.41+D),walk=blend((t-3)/6),out=blend((t-50)/6.7);
  const fall=blend((t-51.2)/1.6)*drop;
  const distance=2.44-1.08*walk+.115*Math.sin(t*.878+D*.48);
  let d=distance+(1.025-distance)*stride+.087*anticipate-.109*attack+.127*recover;
  d+=(D===1?1.13:.25)*out;
  const x=-D*d;
  const h=.884+.016*slow*(1-drop)-.103*stride-.076*impact+.026*anticipate-.422*drop-.252*fall;
  const hip=new V(x,h,0);
  const lean=.066+.144*attack-.212*recover+.035*slow*(1-drop)+.49*drop+1.013*fall+.24*pulse(t-57.5,1.41,1.8)*(1-drop);
  const yaw=D>0?0:Math.PI,bones={},pins={};
  bones.torso=matrix(x,h,0,0,yaw,-lean);
  const face=new V(.027,.638,0).applyMatrix4(bones.torso);
  bones.head=matrix(...face.toArray(),0,yaw,-.084-.11*drop-.11*recover-.04*slow);
  pins.head=face;pins.hip=hip;
  const reach=.45+.103*attack-.094*anticipate-.16*drop;
  const handle=new V(x+D*reach,h+.209+.352*anticipate+.061*impact+.025*slow+pitch-.26*recover+tilt,-.073*D*anticipate);
  const angle=.336+.083*slow+1.62*anticipate-.96*recover+.59*impact-.63*drop;
  const dir=new V(D*Math.cos(angle),Math.sin(angle),.19*D*Math.sin(1.7*t)*(1-contact)).normalize();
  const point=new V(0,1.515+pitch,0);
  dir.lerp(point.clone().sub(handle).normalize(),contact).normalize();
  const blade=aim(handle,handle.clone().add(dir),normal);
  for(const s of [-1,1]){
    const fwd=s===1;
    // The rear shoe pushes, the lead shoe steps into the bind. When
    // withdrawing the lead foot settles before the rear one moves again.
    const phase=t*1.39+(s+1)*.25,step=Math.floor(phase),u=phase-step;
    const a=blend((step-(s+1)*.25-4.17)/8.34),b=blend((step+1-(s+1)*.25-4.17)/8.34);
    const travel=a+(b-a)*blend((u-.47)/.53);
    const moving=blend((t-2.7)/.4)*(1-blend((t-8.5)/.5));
    const forwardStep=-D*(2.44-1.08*travel)+D*s*.265;
    const planted=-D*(1.36+(D===1?1.13:.25)*out)+D*s*.265;
    const stable=planted+D*(fwd?.49:.082)*stride;
    const footX=(stable*(1-moving)+forwardStep*moving)-D*1.08*(1-walk)*(1-moving)-D*drop*(fwd?.51:.16);
    const lift=.093*Math.sin(Math.PI*blend((u-.47)/.53))*moving+(fwd?.045:.018)*Math.sin(Math.PI*stride);
    const ground=new V(footX,lift,.112*D*s);
    const thigh=new V(x,h+.014,.102*D*s);
    const hem=ground.clone().add(new V(-D*.19*drop,.122-.048*drop,0));
    bones['trouser'+s]=stretch(thigh,hem);
    bones['foot'+s]=matrix(...ground.toArray(),0,yaw-s*.16);
    const shoulder=new V(0,.421,s*.18).applyMatrix4(bones.torso);
    const grip=handle.clone().addScaledVector(dir,fwd?.018:-.129);
    if(drop)grip.lerp(new V(x+D*.307,.277,s*.217),drop);
    const elbow=shoulder.clone().lerp(grip,.48);
    const bend=Math.sqrt(Math.max(.004,.34**2-shoulder.distanceToSquared(grip)*.25));
    elbow.addScaledVector(new V(-.26*D,-1,.61*D*s).normalize(),bend);
    bones['sleeve'+s]=stretch(shoulder,elbow);
    bones['wrist'+s]=stretch(elbow,grip);
    bones['hand'+s]=aim(grip,grip.clone().add(dir));
    pins['grip'+s]=grip;
  }
  if(drop>0){
    const k=blend(Math.min(1,drop*2.6));
    const at=handle.clone().lerp(new V(.99,.074,.589),k);
    const shaft=dir.clone().lerp(new V(-.86,0,.61),k).normalize();
    bones.katana=aim(at,at.clone().add(shaft));
  }else bones.katana=blade;
  pins.tip=new V(-.027,1.012,0).applyMatrix4(bones.katana);
  pins.bind=handle.clone().addScaledVector(dir,point.clone().sub(handle).dot(dir));
  return {bones,pins};
}
function stretch(a,b){return aim(a,b,normal).scale(new V(1,a.distanceTo(b),1));}
function duel(scene,actors,beats){
  if(actors.length!==2||actors[0].side===actors[1].side)throw Error('Use two opposing swordsmen');
  if(scene.frames>24000)throw Error('Use at most 24000 frames for a duel');
  const parts=[],poses=[];
  for(const actor of actors){
    const frames=Array.from({length:scene.frames},(_,i)=>pose(actor,i/scene.fps,beats));
    const at=t=>frames[Math.min(frames.length-1,Math.round(t*scene.fps))];
    for(const key of Object.keys(frames[0].pins)){
      const name=actor.name+'.'+key;
      if(scene.tracks.has(name))throw Error('Duplicate pin '+name);
      scene.tracks.set(name,{name,sample:t=>at(t).pins[key]});
    }
    poses.push(frames);
    parts.push(...dress(actor,at));
    if(actor.splash)parts.push(...require('./splash')(actor,at));
  }
  scene.contacts=beats.map(b=>{
    const f=Math.round(b.time*scene.fps);
    const a=poses[0][f].pins.bind,c=poses[1][f].pins.bind;
    return {frame:f,kind:b.kind,attacker:actors.find(a=>a.side===b.lead).name,defender:actors.find(a=>a.side!==b.lead).name,
      gapMetres:a.distanceTo(c),position:a.clone().lerp(c,.5).toArray()};
  });
  return parts;
}
module.exports=duel;


'use strict';
const fs = require('node:fs');
const path = require('node:path');
const T = require('three');
const { RoundedBoxGeometry } = require('three/addons/geometries/RoundedBoxGeometry.js');
const E = require('../../../src/node');
const {pose,write} = require('./packet');
const space = require('./space');

function color(hex) {
  if (!/^#?[\da-f]{6}$/i.test(hex)) throw Error('Expected six hex digits, got ' + hex);
  return new T.Color('#'+hex.replace(/^#/,'')).toArray();
}
function range(x,min,max,what) {
  if (!Number.isFinite(x) || x<min || x>max) throw Error(what+' must be in '+min+'..'+max);
}
function key(track,values) {
  if (values[0]<0 || (track.length && track.at(-1)[0]>=values[0])) throw Error('Keys need increasing times starting at or after 0');
  track.push(values);
}
function compile(file,params=new Map(),options={}) {
  const film={studio:true,edits:[],params,used:new Set(),controls:new Map()};
  const earth=require('./ground'),lands=new earth.Lands(film.edits);film.ground=(x,z)=>lands.ask(x,z);
  // An editor gives the text it holds, asks for exact places, and may look at half a film.
  const game=E.run(options.text??fs.readFileSync(file,'utf8'),{folder:path.dirname(path.resolve(file)),film,seed:1,callSites:options.callSites,cache:options.cache,read:options.read});
  game.game.team?.stop();
  for (const k of params.keys()) if (!film.used.has(k)) throw Error('Unknown control '+k);
  const scene={sky:color('171a27'),exposure:1,bloom:0,spp:8,bounces:3,cameras:[],lights:[],objects:[],tracks:new Map(),guards:[],focus:[],curve:"linear"};
  const turning=require('./turn'),profile=new turning.Profile(),plates=require('./plate'),cutter=new plates.Cutter();
  const surfaces=require('./surfaces'),waves=[];
  let water,lit;
  const cache=new Map(),actors=new Map(),beats=[],pending=[],profiles=new Map();
  const swords=[],exchanges=[],fencers=[],clashes=[];
  function geometry(id,fn) {
    if (!cache.has(id)) cache.set(id,fn());
    return cache.get(id);
  }
  let declaration;
  let current,paint=[.65,.65,.65,.4,0,0,0],labelStart=0;
  function add(matrix,parts,shape) {
    const owner=current={matrix,keys:[],shape};
    // Keep source locations available to inspect() without changing serialized scenes.
    Object.defineProperties(owner,{declaration:{value:declaration},keySources:{value:[]}});
    for (let i=0;i<parts.length;i++) scene.objects.push({owner,child:i>0,paint,...parts[i]});
    lit={kind:1,object:scene.objects.at(-parts.length)};
  }
  // A body that is being built: its shapes, and then its bones. With the last bone it comes to life.
  let making=null;
  const wake=()=>{
    const m=making;if(!m||m.awake)return;if(!m.bones.length)throw Error('creature("'+m.name+'") has no bones. Write bone("Name", x,y,z, x,y,z) after its shapes');const own=scene.objects.slice(m.from);if(own.some(o=>o.owner.keys.length||o.owner.body))throw Error('The parts of a creature have no keys of their own. Move it with joint and key after its bones');
    let body;try{body=require('./creature').grow(m.name,own,m.bones,m.hold,m.molten,m.strokes);}catch(e){throw Error('In the creature "'+m.name+'": '+e.message);}const model=require('./glb').read(body.file),said=declaration;declaration=m.declaration;scene.objects.length=m.from;const was=paint;
    add(pose(...body.foot),body.parts);paint=was;declaration=said;m.awake=true;if(m.notes.length)current.changes=[...m.notes];const limits=m.limits;
    current.person={file:body.file,model,creature:m.name,foot:body.foot,bones:m.bones,height:body.height,objects:scene.objects.slice(m.from),clip:'',clipKeys:[],turns:new Map(),shapes:new Map(),look:[.35,0,0,.42,.35,1,0,0,.13,.07,.035,.0017,0,0,0,0],alive:0,limits};
    for(const o of current.person.objects)o.person=current.person;(scene.people??=[]).push(current.person);
  };
  const last=()=>{ if (!current) throw Error('Create an object first'); return current; };
  // Statements that change the object before them, such as its keys, are remembered with it.
  const OWN=new Set(['turn','key','body','velocity','spin','track','float','afloat','act','joint','plant','limit','face','skin','eyes','look','alive','groom','buoy','stand','unseen','tag','form','sculpt']);
  // And statements that change the light before them are remembered with that light.
  const GLOW=new Set(['kelvin','flicker','beam','lights']),
  note=(before,coat)=>{
    if(lit?.light&&(GLOW.has(declaration.kind)||declaration.kind==='fade'&&!declaration.values[2])){if(!lit.light.changes)Object.defineProperty(lit.light,'changes',{value:[]});lit.light.changes.push(declaration);}
    if(current&&current===before&&OWN.has(declaration.kind))(current.changes??=[]).push(declaration);
    // What shapes a land belongs to that land, whatever object was made in between.
    if(earth.STEPS.has(declaration.kind)||declaration.kind==='blades')(lands.list.at(-1).object.owner.changes??=[]).push(declaration);
    // A finish such as wood lies on the colour that was mixed before it.
    if(paint!==coat)Object.defineProperties(paint,{declaration:{value:['paint','linear'].includes(declaration.kind)?declaration:coat.declaration,configurable:true},finishFrom:{value:['paint','linear'].includes(declaration.kind)?undefined:declaration,configurable:true}});
  };
  // What shapes a person comes before the hair that grows on them, wherever it stands in the text.
  const order=film.edits.some(e=>e.kind==='form'||e.kind==='sculpt')?require('./shape').early(film.edits):film.edits;
  for (const edit of order) {
    const {kind,values:v,line,site}=edit;
    const before=current,coat=paint;
    declaration={kind,line,values:v,...(site&&{site})};
    try {
      if (v.some(n=>typeof n==='number'&&!Number.isFinite(n))) throw Error('Non-finite argument');
      if (kind!=='begin' && !scene.width) throw Error('Start with studio_begin');
      const [x,y,z,a,b,c,d]=v;
      if(current?.land&&['turn','key','body','stand','float','buoy','fur'].includes(kind))throw Error('A land stays where it is. Shape it with hill, ridge, brush and the other words for land');
      if(making&&!['end_creature','bone','melt','follow'].includes(kind)&&!(kind==='limit'&&!making.awake)){
        if(making.bones.length&&!making.awake){if(!OWN.has(kind))throw Error('The shapes of a creature stand before its bones. Write end_creature() before '+kind);wake();}
        else if(making.awake&&!OWN.has(kind))throw Error('Write end_creature() before '+kind);
      }
      switch(kind) {
        case 'begin':
          if (scene.width) throw Error('Duplicate studio_begin');
          range(x,2,8192,'Width'); range(y,2,8192,'Height');
          if (x%2||y%2) throw Error('Frame size must be even');
          range(z,1,240,'FPS'); range(a,1,1000000,'Frames');
          Object.assign(scene,{width:x,height:y,fps:z,frames:a});
          break;
        case 'sky':
          range(y,.001,100,'Exposure'); range(z,0,1,'Bloom');
          range(a,1,4096,'Samples'); range(b,1,32,'Bounces');
          Object.assign(scene,{sky:color(x),exposure:y,bloom:z,spp:a,bounces:b});
          break;
        case 'horizon':
          range(y,-360,360,'Horizon rotation');range(z,.0001,1000,'Horizon gain');
          scene.horizon={data:require('./horizon').load(x,path.dirname(path.resolve(file))),rotation:y/360,gain:z};break;
        case 'day':{
          // The sun is a lamp far away with the sun's true size in the sky.
          range(x,-18,90,'Sun height');range(y,-360,360,'Heading');range(z,0,.6,'Haze');range(a,.0001,1000,'Strength');
          if(x<1){lit=require('./lights').dusk(v,scene);break;}
          if(scene.lights.length>=1024)throw Error('Use up to 1024 lights');
          const sky=require('./heavens').day(x,y,z),far=4000;
          scene.horizon={data:sky.data,rotation:0,gain:a};scene.haze=z;
          scene.lights.push([...sky.toward.map(n=>n*far),far*Math.tan(.2666*Math.PI/180),...sky.sun.map(n=>n*a*far*far)]);
          // Marks the lamp as the sun, so that the camera sees its disc.
          scene.lights.at(-1).axes=[0,0,0,0,0,-1];
          lit={kind:0,light:scene.lights.at(-1)};break;
        }
        case 'land':{
          const one=lands.read(edit);
          // The drawn body is made after the last statement, when the land is complete.
          add(pose(x,y,z),[{mesh:null}]);one.object=scene.objects.at(-1);current.land=one;break;
        }
        case 'hill':case 'ridge':case 'level':case 'rough':case 'terrace':case 'erode':case 'brush':case 'cover':lands.read(edit);break;
        case 'blades':{
          const one=lands.list.at(-1);
          if(!one||one.blades)throw Error('Use blades once, after a land');
          range(x,1,2000000,'Count');range(y,.01,5,'Height');range(z,1,1000,'Reach');
          one.blades={count:x,height:y,reach:z,from:declaration};break;
        }
        case 'stand':
          range(x,-1000,1000,'Sink');
          if(!lands.list.length)throw Error('Use stand after a land');
          if(last().stand||current.buoy||current.deform||current.water)throw Error('Use stand once, on an object that keeps its shape');
          current.stand={sink:x,from:declaration};if(current.cell)current.cell.wall.stand=current.stand;break;
        // Light and darkness that came later live in a file of their own.
        case 'spot':case 'kelvin':case 'flicker':case 'candle':case 'night':case 'flag':case 'unseen':case 'darkness':case 'fog':case 'tag':case 'lights':
          lit=require('./lights').word(kind,v,{scene,lit,last,add,declaration,color})??lit;break;
        case 'section':profile.point(x,y);break;
        case 'arc':profile.arc(...v);break;
        case 'lathe':add(pose(x,y,z),[{mesh:profile.turn(a)}]);break;
        case 'outline':cutter.point(x,y,z);break;
        case 'plate':add(pose(x,y,z),[{mesh:cutter.cut(a,b)}]);break;
        case 'machined':paint=plates.machined(paint,x,y,z);break;
        case 'cove':add(pose(0,0,0),[{mesh:turning.cove(...v)}]);break;
        case 'facet':
          add(pose(0,0,0),[{mesh:geometry((paint.finish===7?'sheet':'facet')+v.join(','),()=>surfaces.facet(v,paint.finish===7))}]);break;
        case 'wave':
          range(x,0,1000,'Amplitude');range(y,.0001,1e5,'Wavelength');
          if(waves.length>=32)throw Error('Use up to 32 wave components per sea');
          waves.push(v);break;
        case 'sea':
          range(a,.001,1e5,'Width');range(b,.001,1e5,'Depth');range(c,2,512,'Sea divisions');
          add(pose(x,y,z),[{mesh:surfaces.sea(waves,a,b,c)}]);
          current.ocean={center:[x,y,z],width:a,depth:b,components:waves.splice(0)};break;
        case 'tide':{
          range(x,.001,1e5,'Water depth');range(y,.001,100,'Gravity');
          const o=last();
          if(!o.ocean?.components.length||o.keys.length||o.turned||o.water)throw Error('Use tide once on a stationary sea with wave components');
          water=o.water=surfaces.disperse(o.ocean,x,y);break;
        }
        case 'buoy':
          range(x,.001,1e4,'Hull length');range(y,.001,1e4,'Beam');range(z,.015,5,'Response time');
          if(!water||last().body||current.ocean||current.buoy)throw Error('Use buoy on an unbound object after a sea with tide');
          current.buoy={water,length:x,beam:y,response:z};break;
        case 'area':
          if(scene.lights.length>=1024)throw Error('Use up to 1024 lights');
          scene.lights.push(turning.panel(...v));lit={kind:0,light:scene.lights.at(-1)};break;
        case 'linear':
          for(const n of v.slice(0,6))range(n,0,1,'Linear surface');
          range(v[6],0,1e4,'Emission');
          paint=v.slice();break;
        case 'glaze':
          range(x,0,1,'Glaze roughness');range(y,1,3,'Base IOR');range(z,1,3,'Coat IOR');
          paint=Object.assign([...paint],{finish:5+x,baseIor:y,coatIor:z});break;
        case 'glass':
          range(x,1,3,'Index of refraction');range(y,.001,100,'Tint distance');
          paint=Object.assign([...paint],{finish:13,baseIor:x,coatIor:y});break;
        case 'iridescence':
          range(x,0,2000,'Coating thickness in nm');range(y,1,3,'Film index of refraction');
          paint=Object.assign([...paint],{finish:14,baseIor:y,coatIor:x});break;
        case 'dispersion':
          range(x,10,200,'Abbe number');
          if(paint.finish!==13)throw Error('Use studio_dispersion after studio_glass');
          paint=Object.assign([...paint],{finish:13,baseIor:paint.baseIor,coatIor:paint.coatIor});paint[5]=x;break;
        case 'surface':{
          // Metals measured in a laboratory keep the roughness and coat of the paint.
          const {metals,metalPaint}=require('./optics'),metal=Object.keys(metals).indexOf(x);
          if(metal>=0){
            paint=Object.assign([...metalPaint(x).f0,paint[3],1,paint[5],paint[6]],{finish:16,baseIor:1+metal/10,coatIor:1.5});break;
          }
          // 5..6 is the continuous glaze range in the existing EFX1 format.
          const names=['plain','wool','skin','steel','leather',null,null,'paper','basalt','water','ceramic','wood','pigment',null,null,'plaster'];
          if(!profiles.has(x))profiles.set(x,require('./stock').load(x,path.dirname(path.resolve(file))));
          const stock=profiles.get(x),id=names.indexOf(stock?.kind??x);
          if(id<0)throw Error('Unknown surface '+x+'. Try '+names.filter(Boolean).join(', ')+', timber, '+Object.keys(metals).join(', ')+' or a .eidmat file.');
          paint=Object.assign([...paint],{finish:id,stock});break;
        }
        case 'grade':
          range(x,.6,1.8,'Contrast');range(y,0,2,'Saturation');range(z,-1,1,'Warmth');
          range(a,0,1,'Vignette');range(b,0,1,'Grain');
          scene.grade={contrast:x,saturation:y,warmth:z,vignette:a,grain:b};break;
        case 'style':{
          // A drawn look for the whole film: one finish, one word.
          const looks=['anime','cartoon','comic','manga','pencil','watercolour','oil','pixel','cutout','charcoal','cel'];
          if(!looks.includes(x))throw Error('Unknown style '+x+'. Try '+looks.join(', '));
          range(y,0,2,'Strength');range(z,0,3.9,'Line');range(a,.25,3.9,'Stroke');range(b,0,48,'Frames a line keeps still');
          scene.style={style:x,'style-much':y,line:z,stroke:a,boil:b};break;
        }
        case 'detail':
          range(x,0,2,'Detail');
          scene.detail={detail:x};break;
        case 'starburst':
          range(x,0,3,'Starburst strength');range(y,-360,360,'Aperture rotation');
          scene.diffraction={starburst:x,rotation:y};break;
        case 'fade':{
          range(x,0,scene.frames/scene.fps,'Time');range(y,0,1e4,'Level');
          const wide={sky:2,rain:3,exposure:4}[z];
          if(z&&!wide)throw Error('Fade the latest light or object, or "sky", "rain" or "exposure"');
          if(!z&&lit?.kind===6)range(y,0,100,'Level of fog or darkness');
          if(!z&&(!lit||lit.kind===1&&!(lit.object.paint[6]>0)))throw Error('Fade needs a light or a glowing object');
          const target=z?{kind:wide}:lit;
          scene.fades??=[];
          let track=scene.fades.find(f=>(f.kind===5?1:f.kind)===target.kind&&f.object===target.object&&f.light===target.light);
          if(!track)scene.fades.push(track={...target,keys:[]});
          if(target.object?.vanish)track.kind=5;
          key(track.keys,[x,y]);break;
        }
        case 'beam':
          if(lit?.kind!==0||lit.light.axes)throw Error('Use beam right after a lamp');
          range(x,-3600,3600,'Heading');range(y,-3600,3600,'Turning speed');range(z,-89,89,'Pitch');range(a,.2,80,'Beam width');
          (scene.beams??=[]).push({light:lit.light,heading:x,rate:y,pitch:z,width:a});break;
        case 'breeze':
          range(x,0,40,'Wind speed');range(y,-360,360,'Heading');range(z,0,1,'Gusts');
          scene.breeze=[x*Math.sin(y*Math.PI/180),0,x*Math.cos(y*Math.PI/180),z];break;
        case 'mist':scene.mist=color(x);break;
        case 'rain':range(x,0,1,'Rain');scene.rain=x;break;
        case 'clouds':
          range(x,.02,.95,'Cover');range(y,200,5000,'Base');range(z,0,50,'Wind');range(a,-360,360,'Heading');
          if(scene.haze===undefined)throw Error('Use clouds after studio_day');
          scene.clouds={cover:x,base:y,wind:z,heading:a,seed:v[4]};break;
        case 'cloth':{
          range(a,.05,100,'Width');range(b,.05,100,'Height');range(c,1,80,'Subdivisions X');range(d,1,80,'Subdivisions Z');
          range(v[7],.001,100,'Density');range(v[8],1,1e7,'Stiffness');range(v[9],0,1e5,'Bending');
          range(v[10],-60,60,'Wind X');range(v[11],-60,60,'Wind Z');
          if(!['free','top','corners','left'].includes(v[12]))throw Error('Pin must be free, top, corners, or left');
          const sim=require('./soft').createCloth({x,y,z,width:a,height:b,nx:c,nz:d,density:v[7],stiffness:v[8],bend:v[9],windX:v[10],windZ:v[11],pin:v[12]});
          add(pose(0,0,0),[{mesh:sim.mesh}]);current.deform=sim;break;
        }
        case 'soft':{
          range(a,.02,50,'Radius');range(b,2,6,'Detail');range(c,1,50000,'Density');
          range(d,100,1e9,'Young modulus');range(v[7],0,.48,'Poisson ratio');range(v[8],0,20,'Damping');
          const sim=require('./soft').createSoftBody({x,y,z,radius:a,detail:b,density:c,youngs:d,poisson:v[7],damping:v[8]});
          add(pose(0,0,0),[{mesh:sim.mesh}]);current.deform=sim;break;
        }
        case 'creature':{
          if(making)throw Error('The creature "'+making.name+'" is not finished. Write end_creature() after its bones');
          if(!['soft','stiff'].includes(y))throw Error('A creature is soft, like an animal, or stiff, like a machine');
          making={name:x,hold:y,from:scene.objects.length,bones:[],notes:[],strokes:[],limits:new Map(),declaration};break;
        }
        case 'bone':{
          if(!making||making.awake)throw Error(making?'Write all bones before the first joint or key':'Use bone after creature and its shapes');
          const v7=v[7]||'';if(!/^[\p{L}\p{N} _.-]{1,60}$/u.test(x)||/ tip$/.test(x))throw Error('A bone needs a name of letters and numbers');if(making.bones.some(q=>q.name===x))throw Error('There are two bones called '+x);
          if(v7&&!making.bones.some(q=>q.name===v7))throw Error('There is no bone "'+v7+'" above this line');const a_=[y,z,a],b_=[b,c,d];if(Math.hypot(...a_.map((q,k)=>q-b_[k]))<1e-4)throw Error('The bone '+x+' has no length');
          making.bones.push({name:x,a:a_,b:b_,up:v7});making.notes.push(declaration);break;
        }
        case 'follow':{
          if(!making||making.awake)throw Error('Use follow inside a creature, after its bones and before its movement');if(!making.bones.some(q=>q.name===x))throw Error('There is no bone "'+x+'" above this line');if(making.hold==='stiff')throw Error('The pieces of a stiff creature each follow one bone');
          range(z,1e-4,100,'The radius');range(a,-1,1,'The amount');making.strokes.push({bone:x,points:require('./creature').places(y),radius:z,amount:a});making.notes.push(declaration);break;
        }
        case 'limit':{
          // How far a joint turns away from rest, in degrees. The film keeps to it, and so does the hand in Panstudio.
          const who=making&&!making.awake?null:last().person,list=making&&!making.awake?making.bones.map(q=>q.name):who?.model.joints;if(!list)throw Error('Use limit for a bone of a creature, or after actor');if(!list.includes(x))throw Error('There is no bone "'+x+'"');range(y,0,180,'The limit');
          if(who)(who.limits??=new Map()).set(x,y);else{making.limits.set(x,y);making.notes.push(declaration);}break;
        }
        case 'melt':{
          if(!making||making.bones.length)throw Error('Use melt inside a creature, after its shapes and before its bones');if(making.molten)throw Error('A creature is melted once');if(making.hold==='stiff')throw Error('A stiff creature keeps its pieces apart');
          range(x,0,10,'The width');if(y)range(y,1e-4,10,'The net');making.molten={round:x,fine:y};making.notes.push(declaration);break;
        }
        case 'end_creature':if(!making)throw Error('end_creature needs a creature before it');wake();making=null;break;
        case 'actor':{
          // A person from a .glb model, feet on the given spot.
          if(!/^[a-zA-Z0-9_-]+\.glb$/.test(x))throw Error('Keep a named .glb model beside the film');
          range(b,.01,100,'Height');
          const model=require('./glb').read(path.join(path.dirname(path.resolve(file)),x));
          const from=scene.objects.length,speck=geometry('speck',()=>new T.BoxGeometry(.001,.001,.001));
          add(pose(y,z,a,0,c,0),model.parts.map(()=>({mesh:speck})));
          current.person={file:model.file,model,height:b,objects:scene.objects.slice(from),clip:'',clipKeys:[],turns:new Map(),shapes:new Map(),
            look:[.35,0,0,.42,.35,1,0,0,.13,.07,.035,.0017,0,0,0,0]};
          for(const o of current.person.objects)o.person=current.person;
          // A model that knows how to stand does so until the film says otherwise.
          if(model.clips.includes('stand'))Object.assign(current.person,{clip:'stand',stands:true,clipKeys:[[0,0],[scene.frames/scene.fps+1,scene.frames/scene.fps+1]]});
          (scene.people??=[]).push(current.person);break;
        }
        case 'look':case 'alive':{
          const who=last().person;
          if(!who)throw Error('Use '+kind+' after studio_actor');
          if(kind==='alive'){range(x,0,2,'Life');who.alive=x;break;}
          for(const n of [y,z,a])range(n,-1e5,1e5,'Place');range(b,.2,4,'Hurry');
          const looks=who.looks??=[];
          if(x<0||looks.length&&looks.at(-1).second>=x)throw Error('Looks need increasing times starting at or after 0');
          looks.push({second:x,x:y,y:z,z:a,hurry:b});break;
        }
        case 'plant':{
          // A foot or a hand that stays where it stands, from one moment to another.
          const who=last().person;if(!who)throw Error('Use plant after actor');
          if(!who.model.joints.includes(x))throw Error(`This model has no joint "${x}". It has ${who.model.joints.join(', ')}`);
          range(y,0,1e5,'The beginning');range(z,0,1e5,'The end');if(z<=y)throw Error('plant needs an end after its beginning');
          const own=(who.plants??=[]).filter(q=>q.name===x);if(own.some(q=>y<q.until&&z>q.from))throw Error(x+' is planted twice at the same time');who.plants.push({name:x,from:y,until:z});break;
        }
        case 'act':case 'joint':case 'face':case 'skin':case 'eyes':{
          const who=last().person;
          if(!who)throw Error('Use '+kind+' after studio_actor');
          const named=(list,word)=>{if(!list.includes(x))throw Error(`This model has no ${word} "${x}". It has ${list.join(', ')||'none'}`);};
          const track=(map,keys)=>{if(!map.has(x))map.set(x,[]);key(map.get(x),keys);};
          if(kind==='act'){named(who.model.clips,'clip');range(z,0,20,'Speed');who.clip=x;who.stands=x==='stand';who.clipKeys=[[0,y],[scene.frames/scene.fps+1,y+z*(scene.frames/scene.fps+1)]];}
          else if(kind==='joint'){named(who.model.joints,'joint');for(const n of [z,a,b])range(n,-360,360,'Turn');track(who.turns,[y,z,a,b]);}
          else if(kind==='face'){named(who.model.shapes,'face shape');range(z,-2,2,'Weight');track(who.shapes,[y,z]);}
          else if(kind==='eyes'){range(y,1,9,'Pupil in millimetres');who.look.splice(8,4,...color(x),(who.model.extras?.look?.stylise?-1:1)*y*.0005);}
          else{range(x,0,2,'Melanin');range(y,-1,2,'Blood');range(z,0,1,'Oil');range(a,0,1,'Freckles');range(b,.1,4,'Depth');
            who.look.splice(0,3,x,y,a);who.look.splice(4,2,z,b);}
          break;
        }
        case 'groom':{
          // Hair, brows, lashes, beard and down on the latest person.
          const who=last().person,grow=require('./groom');
          if(!who||who.groomed)throw Error('Use groom once after studio_actor');
          if(x!=='none'&&!grow.cuts.includes(x))throw Error('Unknown haircut '+x+'. Try none, '+grow.cuts.join(', '));
          range(y,0,1,'Melanin');range(z,0,1,'Red');range(a,0,60,'Beard in millimetres');range(b,.2,3,'Length');range(c,0,3,'Mess');
          who.groomed=true;
          if((who.forms||who.strokes)&&!options.bald)require('./shape').finish(who);
          // Shaved hair still shows under the skin.
          who.look[6]=x==='none'&&!a?0:Math.min(1,.15+.85*y)*(a>0?1:.45);
          // An editor that shows no hair leaves out the growing, which takes seconds. The number of things stays the same.
          const grown=f=>options.bald?{count:0,per:2,points:new Float32Array(0)}:f();
          const wear=(strands,dark,red,look)=>{
            if(strands)scene.objects.push({owner:current,child:true,person:who,paint,mesh:geometry('speck',()=>new T.BoxGeometry(.001,.001,.001)),strands:{...strands,pigment:grow.pigment(Math.min(1,dark),red),...look}});
          };
          if(x!=='none'){
            // How the hair shines and how unlike its wisps are belongs to the person, like its colour.
            const own=who.model.extras?.look?.hair||{},look={};
            for(const [k,least,most] of [['along',.05,1],['around',.05,1],['vary',0,2],['tips',0,.9]])if(own[k]!==undefined){range(own[k],least,most,'Hair, '+k);look[k]=own[k];}
            if(look.vary!==undefined||look.tips)look.wisp=12;
            wear(grown(()=>grow.head(who.model,{cut:x,length:b,mess:c,seed:v[6]||7})),y,z,look);
            // Dyed hair: a person's description may name the colour that the whole head of hair has.
            const dyed=own.colour;
            if(dyed)scene.objects[scene.objects.length-1].strands.pigment=require('./strands').colored(dyed);
          }
          // A person's own description may give the brows another colour than the hair.
          const own=who.model.extras?.look?.brows||{};
          wear(grown(()=>grow.brows(who.model,{thick:own.thick||1,soft:own.soft||0,long:own.long||1,fine:own.fine||1})),own.melanin??y*1.1+.06,own.red??z);
          wear(grown(()=>grow.lashes(who.model,who.model.extras?.look?.lashes||{})),Math.max(.8,y),0);
          if(a>0)wear(grown(()=>grow.beard(who.model,{millimetres:a})),y*.95+.05,Math.min(1,z+.12));
          wear(grown(()=>grow.down(who.model,{much:who.model.extras?.look?.down??1})),.10,.05,{along:.25,around:.35});
          break;
        }
        case 'form':{
          // One proportion of the latest person. Bone, fat and muscle move as they do in people.
          const who=last().person;
          if(!who)throw Error('Use form after studio_actor');
          const {known,amount}=require('./form'),name=known(x);amount(name,y);
          if(!who.model.parts.some(p=>p.attributes._REGION0!==undefined))throw Error('This model does not know its own face. Build it with tools/film_person.py');
          (who.forms??={})[name]=y;break;
        }
        case 'sculpt':{
          // Strokes of the hand, from a file beside the film, on the latest person or solid thing.
          const shape=require('./shape'),o=last(),list=shape.strokes(x,path.dirname(path.resolve(file)));
          if(o.person){if(o.person.strokes)throw Error('Use sculpt once for each person');o.person.strokes=list;break;}
          const on=scene.objects.filter(q=>q.owner===o&&!q.strands);
          if(on.length!==1||!on[0].mesh.attributes?.position||on[0].mesh.splats||o.water||o.deform||o.cell)throw Error('Use sculpt after a person or one solid thing, such as a ball, a box or a lathe');
          if(o.body||o.buoy)throw Error('Use sculpt on a thing that does not fall or float');
          if(o.sculpted)throw Error('Use sculpt once for each thing');
          if(scene.objects.some(q=>q.owner===o&&q.strands))throw Error('Use sculpt before fur, so that it grows on the new shape');
          o.sculpted=true;o.shape=null;Object.defineProperty(o,'unshaped',{value:on[0].mesh});on[0].mesh=shape.solid(on[0].mesh,list);break;
        }
        case 'pigment':
          range(x,0,1,'Melanin');range(y,0,1,'Red');
          paint=Object.assign([...paint],{pigment:require('./strands').pigment(x,y)});break;
        case 'fur':{
          // Strands on the latest object. They move with it.
          const strands=require('./strands'),on=scene.objects.filter(o=>o.owner===last()&&!o.strands);
          if(!on.length||current.deform||current.body)throw Error('Grow fur on an object that keeps its shape');
          range(x,1,4000000,'Strands');range(y,.0001,100,'Length');range(z,.001,100,'Width in millimetres');
          range(a,0,3,'Lean');range(b,0,2,'Mess');
          const colour=paint.pigment??strands.colored(paint.slice(0,3));
          scene.objects.push({owner:current,child:true,paint,mesh:geometry('speck',()=>new T.BoxGeometry(.001,.001,.001)),
            strands:{...strands.fur(on[0].mesh,{count:x,length:y,width:z,lean:a,mess:b,seed:c}),pigment:colour}});
          break;
        }
        case 'dust':range(x,0,20,'Dust');scene.dust=x;break;
        case 'chop':
          range(x,0,2,'Sharpness');range(y,0,1,'Foam');
          if(!water)throw Error('Use chop after a sea with tide');
          water.chop=x;water.foam=y;break;
        case 'wake':
          range(x,2,200,'Wake span');range(y,16,256,'Wake resolution');
          range(z,.05,10,'Wake depth');range(a,0,5,'Wake damping');
          if(!water)throw Error('Use wake after a sea with tide');
          water.wakeSpec={span:x,n:Math.round(y),depth:z,damping:a};break;
        case 'masonry':{
          range(a,.01,1000,'Width');range(b,.01,1000,'Height');range(c,.01,100,'Depth');range(d,.01,100,'Brick length');range(v[7],.01,100,'Brick height');
          const {STUFF,masonry}=require('./breaking'),stuff=STUFF[v[8]];
          if(!stuff)throw Error('Expected '+Object.keys(STUFF).join(', '));
          const wall=masonry([x,y,z],[a,b,c],d,v[7],stuff,v[8]==='brick'?STUFF.mortar:stuff);
          if(wall.cells.length>1200)throw Error('Use up to 1200 bricks per wall');
          (scene.walls??=[]).push(wall);wall.paint=paint;wall.floor=y;
          wall.cells.forEach((cell,i)=>{
            const gap=v[8]==='brick'?.008:.0006,dims=cell.size.map(n=>n-gap);
            add(new T.Matrix4().setPosition(...cell.at),[{mesh:geometry('brick'+dims.map(n=>n.toFixed(4)),()=>new (require('three/addons/geometries/RoundedBoxGeometry.js').RoundedBoxGeometry)(...dims,2,.003))}]);
            current.cell={wall,i,gap};
            if(v[8]==='brick')scene.objects.at(-1).paint=require('./mortar').fired(paint,i);
          });
          if(v[8]==='brick')require('./mortar').lay(scene,wall,.008);
          break;
        }
        case 'spray':
          range(x,0,4,'Amount');range(y,-60,60,'Wind');range(z,-60,60,'Wind');
          if(water?.chop===undefined||scene.spray)throw Error('Use spray once, after chop');
          scene.spray={water,amount:x,wind:[y,0,z]};break;
        case 'afloat':
          range(x,-10,1000,'Clearance');
          if(!water)throw Error('Use afloat after a sea with tide');
          scene.afloat={water,clearance:x};break;
        case 'splat':{
          if(!/^[a-zA-Z0-9_-]+\.ply$/.test(x))throw Error('Keep a named .ply file of splats beside the film');
          range(v[7],.0001,1e4,'Scale');
          const file_=path.join(path.dirname(path.resolve(file)),x);
          add(pose(y,z,a,b,c,d,v[7]),[{mesh:geometry('splat'+x,()=>{const s=require('./splat');return s.build(s.read(file_));})}]);break;
        }
        case 'crag':
          range(a,.001,1000,'Radius');
          add(pose(x,y,z),[{mesh:geometry('crag'+[a,b],()=>require('./weather').crag(a,b))}]);break;
        case 'bolt':
          range(d,.0001,100,'Width');
          add(pose(0,0,0),[{mesh:require('./weather').bolt([x,y,z],[a,b,c],d,v[7]),vanish:true}]);break;
        case 'sound':
          if(!require('./score').kinds.includes(x))throw Error('Expected '+require('./score').kinds.join(', '));
          range(y,-600,600,'Time');range(z,.01,600,'Length');range(a,0,12000,'Pitch');range(b,0,4,'Gain');range(c,-1,1,'Pan');
          (scene.sounds??=[]).push(v);break;
        case 'atmosphere':
          range(x,0,1,'Haze');range(y,0,1,'Wear');
          scene.atmosphere={haze:x,wear:y};break;
        case 'lamp':
          range(a,0,1e4,'Light radius');
          if (scene.lights.length>=1024 || Math.min(b,c,d)<0) throw Error('Use up to 1024 nonnegative lights');
          scene.lights.push(v);lit={kind:0,light:v}; break;
        case 'knock':
          range(x,0,scene.frames/scene.fps,'Time');range(b,20,6000,'Contact frequency');
          range(c,.001,2,'Decay');range(d,0,1,'Gain');
          (scene.knocks??=[]).push(v);break;
        case 'lens': {
          const [focal,focus,fStop,gate]=v.slice(7);
          range(focal,1,3000,'Focal length in mm'); range(fStop,.5,128,'F number');
          range(gate,1,100,'Sensor height in mm');
          range(focus,focal/1000+.0001,1e5,'Focus in metres');
          if (Math.hypot(y-c,a-d)<.00001) throw Error('Camera cannot look straight up or down');
          const fov=360/Math.PI*Math.atan(gate/(2*focal));
          range(fov,1,170,'Vertical field of view');
          key(scene.cameras,[...v.slice(0,7),fov,focus,focal/(2000*fStop)]);
          break;
        }
        case 'camera':
          range(v[7],1,170,'Vertical field of view'); range(v[8],.001,1e5,'Focus'); range(v[9],0,1e3,'Aperture');
          if (Math.hypot(y-c,a-d)<.00001) throw Error('Camera cannot look straight up or down');
          key(scene.cameras,v); break;
        case 'paint':
          for (const n of [y,z,a]) range(n,0,1,'Surface coefficient');
          range(b,0,1e4,'Emission');
          paint=[...color(x),y,z,a,b]; break;
        case 'box': {
          const dims=[a,b,c];
          range(Math.min(...dims),.0001,1e5,'Box size'); range(d,0,Math.min(...dims)/2,'Bevel');
          const mesh=geometry('box'+[...dims,d],()=>d?new RoundedBoxGeometry(...dims,1,d):new T.BoxGeometry(...dims));
          add(pose(x,y,z),[{mesh}],{dims,bevel:d}); break;
        }
        case 'ball': case 'meteor': case 'globe': case 'ring': case 'plasma': {
          range(a,.0001,1e5,'Radius');
          if (kind==='ring'||kind==='plasma') range(b,.00001,a,'Thickness');
          // A transmitted ray crosses two silhouettes. Resolve the clear
          // body separately, including when a same-size plain sphere exists.
          const optical=kind==='ball'&&(paint.finish===13||paint.finish===14);
          const parts=geometry(kind+[a,b,c,optical],()=> {
            if (kind==='globe') return space.globe(a,b);
            if (kind==='plasma') return [{mesh:space.plasma(a,b,c)}];
            const mesh=kind==='ball'?new T.SphereGeometry(a,optical?160:64,optical?96:32):
              kind==='meteor'?space.meteor(a,b):new T.TorusGeometry(a,b,10,160);
            return [{mesh}];
          });
          add(pose(x,y,z),parts,kind==='ball'?{radius:a}:null); break;
        }
        case 'fracture':
          range(a,.01,1000,'Radius');range(c,0,scene.frames/scene.fps,'Time of impact');
          range(d,.01,1000,'Ejection speed');range(v[7],6,64,'Fragments');
          add(pose(x,y,z),require('./fracture').fracture(a,b,c,d,v[7]));break;
        case 'nave':
          add(pose(0,0,0),require('./nave')(x));break;
        case 'fencer':
          if(!/^[a-zA-Z][a-zA-Z_0-9]*$/.test(x)||fencers.some(a=>a.name===x)||fencers.length>=2)throw Error('Use two unique fencer names');
          range(y,0,(scene.frames-1)/scene.fps,'Entrance');range(z,-180,180,'Bearing');color(a);color(b);
          if(fencers.length?y<=0:y!==0)throw Error('First entrance at zero, second later');
          fencers.push({index:fencers.length,name:x,enter:y,yaw:z*Math.PI/180,coat:a.replace(/^#/,''),lining:b.replace(/^#/,'')});break;
        case 'clash': {
          const fighter=fencers.find(f=>f.name===x);
          if(!fighter||Math.abs(a)!==1||!['parry','thrust','sweep','finish','open','sever'].includes(y))throw Error('Specify fencer, move and side 1 or -1');
          range(z,Math.ceil(fighter.enter*scene.fps),scene.frames-1,'Contact frame');
          if(clashes.length&&clashes.at(-1).time+.7>z/scene.fps)throw Error('Allow 0.7 seconds between actions');
          if(clashes.some(c=>c.actor===x&&['finish','sever'].includes(c.kind)))throw Error('Fencer already down');
          if(fencers.some(other=>other.enter>fighter.enter&&other.enter<=z/scene.fps))throw Error('Contact after the next entrance');
          if(y==='open'&&clashes.some(c=>c.actor===x&&c.kind==='open'))throw Error('One opening per fencer');
          clashes.push({actor:x,kind:y,time:z/scene.fps,side:a});break;
        }
        case 'shore':
          add(pose(0,0,0),require('./shore')(x));break;
        case 'ronin':
          if(!/^[a-zA-Z][a-zA-Z_0-9]*$/.test(x)||swords.some(a=>a.name===x)||Math.abs(y)!==1||swords.length>=2)throw Error('Use two unique names and facing 1 or -1');
          color(z);color(a);swords.push({name:x,side:y,robe:z.replace(/^#/,''),trim:a.replace(/^#/,'')});break;
        case 'splash': {
          const person=swords.find(p=>p.name===x);
          if(!person||person.splash)throw Error('Choose a declared swordsman without an existing splash');
          range(y,0,scene.frames-1,'Splash frame');color(z);range(a,0,1,'Amount');
          if(a>0)person.splash={time:y/scene.fps,colour:z.replace(/^#/,''),amount:a,seed:b};
          break;
        }
        case 'exchange':
          if(Math.abs(x)!==1||!['bind','high','low','disarm'].includes(y))throw Error('Use side 1 or -1 and bind, high, low or disarm');
          range(z,0,scene.frames-1,'Contact frame');
          if(exchanges.length&&(exchanges.at(-1).time+1>z/scene.fps||exchanges.at(-1).kind==='disarm'))throw Error('Allow one second between strikes and end with disarm');
          exchanges.push({lead:x,kind:y,time:z/scene.fps});break;
        case 'rooftop':
          range(y,0,30000,'Raindrops');
          add(pose(0,0,0),require('./rooftop')(x,y,scene.frames/scene.fps));break;
        case 'fighter':
          if(!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(x)||actors.has(x)||actors.size>=12) throw Error('Use up to twelve distinct fighter names');
          if(Math.abs(a)!==1)throw Error('Facing must be 1 or -1');
          color(b);color(c);
          actors.set(x,{name:x,x:y,z,dir:a,base:b.replace(/^#/,''),trim:c.replace(/^#/,'')});
          current=null;break;
        case 'strike': {
          const source=actors.get(x),target=actors.get(y);
          if(!source || !target || source.dir===target.dir || (target.x-source.x)*source.dir<=0) throw Error('Declare two opposing fighters first');
          range(a,0,scene.frames-1,'Contact frame');
          if(!require('./stunt').names.includes(z))throw Error('Expected jab, cross, body or kick');
          const involved=[source,target];
          if(beats.some(b=>(involved.includes(b.source)||involved.includes(b.target)) && Math.abs(a-b.frame)<scene.fps*.79))throw Error('Overlapping strike or recovery');
          beats.push({source,target,kind:z,frame:a});break;
        }
        case 'stars':
          range(x,1,1e5,'Dome radius');range(y,1,100000,'Star count');
          add(pose(0,0,0),space.stars(x,y,z)); break;
        case 'rig':
          if(scene.rig)throw Error('Use one camera rig');
          if(!['locked','shoulder','impact'].includes(x))throw Error('Expected locked, shoulder or impact');
          range(y,0,2,'Rig strength');
          scene.rig={mode:x,amount:y,seed:z};break;
        case 'curve':
          if(!['linear','smooth'].includes(x)) throw Error('Expected linear or smooth');
          scene.curve=x; break;
        case 'track':
          if (!x || scene.tracks.has(x)) throw Error('Expected a unique track name');
          scene.tracks.set(x,{name:x,owner:last(),point:new T.Vector3(y,z,a)}); break;
        case 'focus': case 'guard': {
          const track=scene.tracks.get(x)??{name:x};
          if(!scene.tracks.has(x))pending.push(track);
          range(y,0,scene.frames-1,'First frame'); range(z,y+1,scene.frames,'Exclusive end');
          if (kind==='guard') {
            range(a,0,.49,'Frame margin'); range(b,0,1e6,'Maximum step in pixels');
            scene.guards.push({track,first:y,end:z,margin:a,step:b,line});
          } else {
            if(scene.focus.some(f=>y<f.end&&z>f.first)) throw Error('Overlapping focus intervals');
            scene.focus.push({track,first:y,end:z});
          }
          break;
        }
        case 'turn':
          if(last().water)throw Error('A tidal sea must stay level');
          current.turned=true;
          last().matrix.multiply(pose(0,0,0,x,y,z));break;
        case 'key':
          if(last().water)throw Error('Tide controls the water motion');
          if (last().body) throw Error('Cannot keyframe a simulated body');
          range(v[7],.0001,1e4,'Scale'); key(current.keys,v);current.keySources.push(declaration);break;
        case 'body':
          if(last().buoy)throw Error('Use either a buoy or a rigid body');
          if (!last().shape || current.keys.length || current.body) throw Error('Use body once on an unkeyed box or ball');
          range(x,0,1e5,'Density');range(y,0,10,'Friction');range(z,0,1,'Restitution');
          current.body=v;break;
        case 'float':
          if(!last().body?.[0]||current.float)throw Error('Use float once on a dynamic body');
          if(!water)throw Error('Use float after a sea with tide');
          range(x,0,10,'Drag');current.float={water,drag:x};break;
        case 'velocity': case 'spin':
          if (kind==='velocity' && current?.deform?.setVelocity) { current.deform.setVelocity(x,y,z); break; }
          if (!last().body?.[0]) throw Error('Velocity needs a dynamic body');
          current[kind]=v;break;
        case 'lettering': {
          const labels=require('./lettering')(scene.objects.slice(labelStart),x,color(y),z,a,b,c,options.font);
          scene.objects.push(...labels);labelStart=scene.objects.length;break;
        }
        case 'bike': case 'boulevard':
          add(kind==='bike'?pose(x,y,z,0,0,a):pose(0,0,0),require('./street')[kind](...v));break;
        default: throw Error('Unexpected operation '+kind);
      }
      if(options.callSites){note(before,coat);if(scene.lights.length>(scene.lightFrom?.length??0))(scene.lightFrom??=[])[scene.lights.length-1]=declaration;if(kind==='camera'||kind==='lens')(scene.cameraFrom??=[]).push(declaration);}
    } catch (e) { throw Object.assign(Error(file+':'+line+' studio_'+kind+' — '+e.message),{site,plain:e.message,code:e.code,path:e.path}); }
  }
  try{earth.finish(scene,lands,T,pose);}catch(e){const on=e.edit;throw on?Object.assign(Error(file+':'+on.line+' studio_'+on.kind+' — '+e.message),{site:on.site,plain:e.message}):e;}
  require('./lights').settle(scene);
  if(!options.bald)for(const who of scene.people??[])if(who.forms||who.strokes)require('./shape').finish(who);
  if(profile.points.length)throw Error('Finish the profile with studio_lathe');
  if(cutter.loops.size)throw Error('Finish the outline with studio_plate');
  if(waves.length)throw Error('Finish the wave components with studio_sea');
  const oceans=scene.objects.filter(o=>!o.child&&o.owner.water);
  if(oceans.length>64||oceans.reduce((sum,o)=>sum+o.mesh.attributes.position.count*o.owner.water.waves.length,0)>12000000)
    throw Error('Reduce the divisions or wave count of the water grids');
  if (options.fps!==undefined) {
    range(options.fps,1,240,'Delivery fps');
    const ratio=options.fps/scene.fps;
    if(!Number.isInteger(ratio)||scene.frames*ratio>1000000) throw Error('Use an integer multiple of source FPS within the frame limit');
    scene.sourceFps=scene.fps;
    scene.frames*=ratio;scene.fps=options.fps;
    for(const beat of beats) beat.frame*=ratio;
    for(const g of [...scene.guards,...scene.focus]) {
      g.first*=ratio;g.end*=ratio;
      if(g.step)g.step/=ratio;
    }
  }
  if(fencers.length){
    if(actors.size||swords.length)throw Error('Use a separate scene for the first-person duel');
    add(pose(0,0,0),require('./melee')(scene,fencers,clashes));
  }
  if(swords.length||exchanges.length){
    if(actors.size)throw Error('Use a separate scene for unarmed training');
    add(pose(0,0,0),require('./ronin')(scene,swords,exchanges));
  }
  if (actors.size) {
    if(scene.frames*actors.size>500000) throw Error('Too many rig poses');
    const parts=require('./stunt').assemble(scene,actors,beats.sort((a,b)=>a.frame-b.frame));
    add(pose(0,0,0),parts);
  }
  for(const name of pending){
    const resolved=scene.tracks.get(name.name);
    if(!resolved)throw Error('Declare studio_track first for '+name.name);
    for(const entry of [...scene.focus,...scene.guards]) if(entry.track===name)entry.track=resolved;
  }
  if (!options.draft&&(!scene.width || !scene.objects.length || !scene.cameras.length)) throw Error('A film requires dimensions, a camera and geometry');
  if (scene.objects.length>100000 || scene.frames*scene.objects.length>100000000) throw Error('Animation exceeds packet limits');
  if (options.spp!=null) {
    range(options.spp,1,4096,'Samples');
    if (!Number.isInteger(options.spp)) throw Error('Expected an integer sample count');
    scene.spp=options.spp;
  }
  scene.controls=Array.from(film.controls.values(),c=>({...c,value:c.type==='num'?Number(params.get(c.name)??c.default):params.get(c.name)??c.default}));
  if(making)throw Error('The creature "'+making.name+'" is not finished. Write end_creature() after its bones');
  return scene;
}

async function bake(scene,output,review) {
  if(scene.spray)require('./spray').join(scene);
  const bodies=scene.objects.filter(o=>!o.child && o.owner.body);
  const walls=scene.walls??[],forces=require('./forces'),steps=bodies.length||walls.length?forces.steps(scene.fps):Math.ceil(180/scene.fps);
  const afloat=[];
  let world,wakeCtx=null;
  try {
    if (bodies.length||walls.length) {
      const R=require('@dimforge/rapier3d-compat');
      await R.init();
      world=forces.world(R,scene.fps);
      const seaObj=scene.objects.find(o=>!o.child&&o.owner.water?.wakeSpec);
      if(seaObj){
        const w0=seaObj.owner.water,ws=w0.wakeSpec;
        const sim=require('./wake').createWake({cx:w0.centre[0],cz:w0.centre[2],...ws});
        wakeCtx={sim,water:w0,seaObj,bodies:[],etaFrames:new Float32Array(scene.frames*sim.N*sim.N)};
      }
      for (const {owner:o} of bodies) {
        const [density,friction,restitution]=o.body;
        const rb=forces.body(R,density);
        const p=new T.Vector3(), q=new T.Quaternion();
        o.matrix.decompose(p,q,new T.Vector3());
        rb.setTranslation(p.x,p.y,p.z).setRotation(q);
        if (o.velocity) rb.setLinvel(...o.velocity);
        if (o.spin) rb.setAngvel(new T.Vector3(...o.spin));
        o.rb=world.createRigidBody(rb);
        const col=o.shape.radius?R.ColliderDesc.ball(o.shape.radius):R.ColliderDesc.cuboid(...o.shape.dims.map(n=>n/2));
        world.createCollider(col.setDensity(density).setFriction(friction).setRestitution(restitution),o.rb);
        if(o.float){
          const fWater=wakeCtx&&o.float.water===wakeCtx.water?wakeCtx.sim.wrapWater(o.float.water):o.float.water;
          const wetFn=require('./floating').floater(o.rb,bodies.find(b=>b.owner===o).mesh,fWater,o.float);
          afloat.push(wetFn);
          if(wakeCtx&&o.float.water===wakeCtx.water){
            wakeCtx.bodies.push({owner:o,rb:o.rb,shape:o.shape,wetFn,wetState:{wetness:0},track:new Float32Array(scene.frames)});
          }
        }
      }
    }
    const R=world&&require('@dimforge/rapier3d-compat');
    if(world)require('./ground').solid(R,world,scene);
    for(const w of walls)w.standing=new (require('./breaking').Standing)(R,world,w);
    return write(output,scene,world,steps,review,afloat,wakeCtx);
  } finally { world?.free(); }
}
// Read the same key track as the packet writer without advancing dynamics.
function inspect(scene,index,seconds) {
  const part=scene.objects[index];
  if(!part||!Number.isFinite(seconds)||seconds<0||seconds>scene.frames/scene.fps)throw Error('Choose an object and time inside this film');
  const a=part.owner;
  if(a.body||a.buoy||a.cell||a.line||a.deform||a.water||!a.declaration)
    throw Error('This object needs a simulated or procedural pose. Inspect static or keyed geometry.');
  const base=a.keys.length?pose(...require('./ground').carry(a,require('./packet').sample(a.keys,seconds,scene.curve))):a.matrix.clone();
  const local=typeof part.local==='function'?part.local(base,seconds):part.local;
  return {index,seconds,declaration:a.declaration,keys:a.keySources||[],matrix:(local?base.multiply(local):base).elements,paint:[...part.paint]};
}
module.exports={compile,bake,inspect};

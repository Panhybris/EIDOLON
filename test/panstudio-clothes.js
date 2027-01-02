'use strict';
// Clothes and bowls in the window of Panstudio, seen from inside: up into a shirt from below, down
// into its neck, and into an open bowl. Cloth is a sheet, so a view that draws only the front of a triangle shows a hole there,
// and one looks through the person. The film light draws both sides, so the quick view must as well.
// Seen from outside nothing may change, and no shadow may fall on the thing itself that was not there.
// A place inside the bowl that sees the whole lamp has no shadow on it: once it had stripes. A ball
// before the lamp does throw one.
// People need film/people/woman.glb or example.glb.
//   node test/panstudio-clothes.js [--pictures FOLDER]
const assert=require('node:assert'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {open}=require('../tools/panstudio/server'),W=require('./window'),root=path.join(__dirname,'..'),shots=process.argv.includes('--pictures')&&path.resolve(process.argv[process.argv.indexOf('--pictures')+1]);
const names=['woman','example'].filter(n=>fs.existsSync(path.join(root,'film/people',n+'.glb')));
if(!W.found()){console.log('Skipped: no Edge or Chrome was found');process.exit(0);}
(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-pan-clothes-'));let bad=null,s,w,inner=0,missed=0,outside=0,stripes=1;
  for(const n of names){const from=path.join(root,'film/people',n+'.glb'),to=path.join(dir,n+'.glb');try{fs.linkSync(from,to);}catch{fs.copyFileSync(from,to);}
    fs.writeFileSync(path.join(dir,n+'.eid'),`film "${n}" 1s at 24 size 960x960 {\n  sky(#8c96a2, exposure:1.4)\n  lens(0, 0,1.0,3, 0,0.9,0, 40)\n  area(-1.5,2.6,1.8, 0,0.9,0, 1.6,1.2, 46,42,37)\n  actor("${n}.glb", 0,0,0, 1.68, 0)\n}\n`);}
  fs.writeFileSync(path.join(dir,'bowl.eid'),`film "bowl" 1s at 24 size 960x960 {\n  sky(#8c96a2, exposure:1.4)\n  lens(0, 0,1.0,3, 0,0.9,0, 40)\n  area(-1.5,2.6,1.8, 0,0.4,0, 1.6,1.2, 46,42,37)\n  paint(#c65a33, 0.5)\n  section(0,0)  section(0.25,0.02)  section(0.5,0.3)  section(0.6,0.7)\n  lathe(0,0,0, 64)\n  ball(-0.42,1.02,0.5, 0.14)\n}\n`);
  const LOOK={person:[['from below',[.25,.35,.45],[0,1.02,0]],['into the sleeve',[.36,.72,.16],[.25,1.19,-.01]],['into the neck',[.03,1.72,.62],[0,1.36,-.03]],['outside',[0,1.1,2.6],[0,.95,0]]],bowl:[['from above',[.9,1.6,1.1],[0,.3,0]],['outside',[0,.25,2.6],[0,.35,0]]]};
  try{
    s=await open(dir,{port:0});w=await W.open(s.url);
    for(const n of ['bowl',...names]){
      await w.until(()=>!!PAN.data&&!PAN.busy,'the first film',30000);await w.run(f=>PAN.file===f||PAN.openFile(f),n+'.eid');
      await w.until(f=>PAN.file===f+'.eid'&&!PAN.busy&&(f==='bowl'?PAN.view.meshes.length>0:[...PAN.view.bodies?.values()||[]].some(o=>o.userData.key.endsWith(f+'.glb')&&o.userData.skin)),'the person',30000,n).catch(async e=>{throw Error(e.message+' '+await w.run(()=>JSON.stringify({file:PAN.file,busy:PAN.busy,bodies:[...PAN.view.bodies?.values()||[]].map(o=>[o.userData.key,!!o.userData.skin]),say:document.getElementById('say').textContent,trouble:document.getElementById('trouble').textContent})));});
      for(const [view,eye,to] of LOOK[n]||LOOK.person){
        const r=await w.run((eye,to,picture)=>{
          const V=PAN.view,o=[...V.bodies?.values()||[]].find(o=>o.parent),parts=(o?o.userData.skin.parts:V.meshes).filter(m=>m.material?.isMeshStandardMaterial),c=document.createElement('canvas'),g=c.getContext('2d',{willReadFrequently:true});PAN.setView('free');V.free.position.set(...eye);V.orbit.target.set(...to);V.orbit.update();
          // As the window draws it, with only the fronts, and with both sides of every sheet.
          const was=parts.map(p=>p.material.side),draw=side=>{parts.forEach((p,i)=>{p.material.side=side??was[i];p.material.needsUpdate=true;});V.paint();c.width=V.canvas.width;c.height=V.canvas.height;g.drawImage(V.canvas,0,0);return g.getImageData(0,0,c.width,c.height).data;};
          const far=(a,b)=>{let n=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>12)n++;return n;};
          const both=draw(2),front=draw(0),now=draw();return {inside:far(both,front),missed:far(both,now),image:picture&&V.canvas.toDataURL('image/png')};
        },eye,to,!!shots);
        if(shots){fs.mkdirSync(shots,{recursive:true});fs.writeFileSync(path.join(shots,n+' '+view+'.png'),Buffer.from(r.image.split(',')[1],'base64'));}
        console.log(`${n}, ${view}: the inner side of something covers ${r.inside} dots, and ${r.missed} of them are holes`);missed+=r.missed;if(view==='outside')outside=Math.max(outside,r.inside);else{inner+=r.inside;assert(n!=='bowl'||r.inside>300,'this view does not show the inside of the bowl');}
      }
    }
    await w.run(()=>PAN.openFile('bowl.eid'));await w.until(()=>PAN.file==='bowl.eid'&&!PAN.busy&&!PAN.view.bodies?.size&&PAN.view.meshes.length>0,'the bowl again',30000);
    const lit=await w.run(async()=>{
      const T=await import('three'),V=PAN.view,parts=V.meshes.filter(m=>m.geometry?.attributes.position&&m.visible),lamp=V.lit.children.find(l=>l.castShadow),c=document.createElement('canvas'),g=c.getContext('2d',{willReadFrequently:true}),ray=new T.Raycaster();
      PAN.setView('free');V.free.position.set(.9,1.6,1.1);V.orbit.target.set(0,.3,0);V.orbit.update();
      const draw=on=>{parts.forEach(p=>p.receiveShadow=on);V.paint();c.width=V.canvas.width;c.height=V.canvas.height;g.drawImage(V.canvas,0,0);return g.getImageData(0,0,c.width,c.height).data;},plain=draw(false),now=draw(true);let places=0,dark=0,shaded=0,hidden=0;
      for(let y=6;y<c.height;y+=12)for(let x=6;x<c.width;x+=12){
        ray.near=0;ray.setFromCamera(new T.Vector2((x+.5)/c.width*2-1,1-(y+.5)/c.height*2),V.free);const hit=ray.intersectObjects(parts,false)[0];if(!hit)continue;const from=hit.point.clone().addScaledVector(ray.ray.direction,-.004),i=4*(y*c.width+x),less=plain[i]+plain[i+1]+plain[i+2]-now[i]-now[i+1]-now[i+2]>8;
        // The whole lamp and a good deal around it, so that no soft edge counts.
        let open=0;for(const [a,b] of [[0,0],[1,0],[-1,0],[0,1],[0,-1],[.15,0],[-.15,0],[0,.15],[0,-.15]]){const to=lamp.position.clone().add(new T.Vector3(a*.9,b*.9,a*.5)).sub(from).normalize();ray.set(from,to);if(!ray.intersectObjects(parts,false).length)open++;}
        if(open===9){places++;if(less)dark++;}else if(less){shaded++;if(!open)hidden++;}
      }
      return {places,dark,shaded,hidden};
    });
    console.log(`bowl under the lamp: ${lit.dark} of ${lit.places} places that see the whole lamp are darker than without shadows, and ${lit.shaded} others lie in shadow`);assert(lit.places>200&&lit.shaded>15,'this view would not notice a wrong or a missing shadow');stripes=lit.dark/lit.places;
    assert(stripes<.01,`${(100*stripes).toFixed(0)}% of the lit places inside the bowl have a shadow that is not there`);
    assert.equal(missed,0,`one looks through the clothes at ${missed} dots of the picture`);assert(outside<150,`seen from outside ${outside} dots change, which are shadows, or parts that were built inside out`);assert.deepEqual(w.errors,[]);
  }catch(e){bad=e;console.error(e.message||e);}
  await w?.close();s?.close();setTimeout(()=>{
    // Windows may still hold the folder for a moment. That says nothing about the clothes.
    try{fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100});}catch{}
    if(!bad)console.log('Clothes in Panstudio passed.');process.exit(bad?1:0);},500);
})();

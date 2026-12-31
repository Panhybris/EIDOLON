'use strict';
// The look of brickwork: mortar in the joints, and bricks that differ a little.
const T=require('three');
const chance=(i,k)=>{let h=Math.imul(i+1,0x9e3779b1)^Math.imul(k+7,0x85ebca6b);h=Math.imul(h^h>>>15,0x2c1b3c6d);h=Math.imul(h^h>>>12,0x297a2d39);return ((h^h>>>15)>>>0)/2**32;};
// Bricks from one kiln are lighter and darker, some burnt nearly brown.
function fired(paint,i){
  const bell=chance(i,1)+chance(i,2)+chance(i,3)-1.5,burnt=chance(i,4)<.12?.72:1,warm=(chance(i,5)-.5)*.16,p=[...paint],light=Math.exp(.32*bell)*burnt;
  for(const k of Object.keys(paint))if(isNaN(k))p[k]=paint[k];
  p[0]=Math.min(.95,p[0]*light);p[1]=Math.min(.95,p[1]*light*(1+warm));p[2]=Math.min(.95,p[2]*light*(1+1.6*warm));return p;
}
// One slab of mortar for each joint, a little behind the face of the wall.
// When a joint opens, the slab stays on one of its two bricks.
function lay(scene,wall,gap){
  const base=[...new T.Color('#aaa396').toArray(),.92,0,0,0],plaster=scene.objects.at(-1).paint,boxes=new Map(),byCell=new Map();
  for(const o of scene.objects)if(!o.child&&o.owner.cell?.wall===wall)byCell.set(o.owner.cell.i,o);
  if(plaster.finish)base.finish=plaster.finish;
  wall.mortar=new Map();const extra=new Map();
  wall.bonds.forEach((b,e)=>{
    const i=chance(e,11)<.5?b.a:b.b,cell=wall.cells[i],up=b.normal[1]>.5,wide=2*b.wide[up?5:4],size=up?[wide,gap,cell.size[2]-.004]:[gap,cell.size[1]-gap,cell.size[2]-.004];
    const id=size.map(v=>v.toFixed(4)).join();if(!boxes.has(id))boxes.set(id,new T.BoxGeometry(...size));
    const at=b.at.map((v,k)=>v-cell.at[k]),paint=base.map((v,k)=>k<3?v*(.9+.2*chance(e,12)):v);if(base.finish)paint.finish=base.finish;
    if(!wall.mortar.has(i))wall.mortar.set(i,[]);wall.mortar.get(i).push({box:size,at,paint});
    if(!extra.has(i))extra.set(i,[]);extra.get(i).push({owner:byCell.get(i).owner,child:true,paint,mesh:boxes.get(id),local:new T.Matrix4().setPosition(...at)});
  });
  scene.objects=scene.objects.flatMap(o=>!o.child&&o.owner.cell?.wall===wall&&extra.has(o.owner.cell.i)?[o,...extra.get(o.owner.cell.i)]:[o]);
}
module.exports={fired,lay};

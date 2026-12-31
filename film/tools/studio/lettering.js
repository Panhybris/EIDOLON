'use strict';
const fs = require('node:fs');
const path = require('node:path');
const T = require('three');
const {triangles} = require('./space');

// Clip an outline triangulation to every block in its initial world pose.
// The resulting ink rides the original rigid body, including in rotations.
function edge(poly,axis,k,sign) {
  const out=[];
  let a=poly.at(-1);
  for (const b of poly) {
    const ia=(a[axis]-k)*sign>=0, ib=(b[axis]-k)*sign>=0;
    if (ia!==ib) {
      const t=(k-a[axis])/(b[axis]-a[axis]);
      out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);
    }
    if (ib) out.push(b);
    a=b;
  }
  return out;
}
module.exports=function lettering(blocks,text,color,x,y,width,height,fontFile) {
  if (!text.trim() || text.length>128 || width<=0 || height<=0) throw Error('Use 1..128 characters with positive size');
  const fontPath=fontFile || [path.join(process.env.WINDIR||'C:/Windows','Fonts','arialbd.ttf'),
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf','/System/Library/Fonts/Supplemental/Arial Bold.ttf'].find(f=>fs.existsSync(f));
  if (!fontPath) throw Error('Choose a local font with --font');
  const font=require('opentype.js').loadSync(fontPath);
  const outline=font.getPath(text,0,0,128);
  const {x1,x2,y1,y2}=outline.getBoundingBox();
  const X=u=>x+width*((u-x1)/(x2-x1)-.5);
  const Y=v=>y-height*((v-y1)/(y2-y1)-.5);
  const s=new T.ShapePath();
  for (const c of outline.commands) {
    if (c.type==='M') s.moveTo(X(c.x),Y(c.y));
    if (c.type==='L') s.lineTo(X(c.x),Y(c.y));
    if (c.type==='Q') s.quadraticCurveTo(X(c.x1),Y(c.y1),X(c.x),Y(c.y));
    if (c.type==='C') s.bezierCurveTo(X(c.x1),Y(c.y1),X(c.x2),Y(c.y2),X(c.x),Y(c.y));
    if (c.type==='Z') s.currentPath.closePath();
  }
  const geo=new T.ShapeGeometry(s.toShapes(),8).toNonIndexed(), p=geo.attributes.position;
  const labels=[];
  // Only ink front faces in the same plane as the most recent block.
  const face=o=>o.matrix.elements[14]+o.shape.dims[2]/2;
  const anchor=blocks.findLast(o=>!o.child && o.owner.shape?.dims);
  if (!anchor) throw Error('Lettering needs at least one previous box');
  for(const {owner,child} of blocks) {
    if (child || !owner.shape?.dims || Math.abs(face(owner)-face(anchor.owner))>1e-5) continue;
    const [w,h,d]=owner.shape.dims;
    const bx=owner.matrix.elements[12], by=owner.matrix.elements[13];
    const l=w/2-owner.shape.bevel, t=h/2-owner.shape.bevel;
    if (Math.abs(bx-x)>width/2+l || Math.abs(by-y)>height/2+t) continue;
    const points=[];
    for (let i=0;i<p.count;i+=3) {
      let poly=[i,i+1,i+2].map(j=>[p.getX(j)-bx,p.getY(j)-by]);
      poly=edge(edge(edge(edge(poly,0,-l,1),0,l,-1),1,-t,1),1,t,-1);
      for (let j=2;j<poly.length;j++) {
        const a=poly[0], b=poly[j-1], c=poly[j];
        if (Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))<1e-10) continue;
        for (const v of [a,b,c]) points.push(v[0],v[1],d/2+.00035);
      }
    }
    if (points.length) labels.push({owner,child:true,mesh:triangles(points),paint:[...color,.43,.01,.07,0]});
  }
  if (!labels.length) throw Error('Lettering missed all block faces');
  return labels;
};

'use strict';
// Flat parts cut from sheet: gears, bridges, dials, springs. The outline lies
// in the part's own X and Z, in metres, and the sheet is thick along Y.
// Loop 0 is the outside. Every other loop is a hole.
const T=require('three');

class Cutter {
  loops=new Map();
  point(x,z,loop){
    if(!Number.isInteger(loop)||loop<0||loop>255)throw Error('Use loop 0 for the outside and 1 to 255 for holes');
    if(Math.max(Math.abs(x),Math.abs(z))>1e5)throw Error('Outline point too far away');
    if(!this.loops.has(loop))this.loops.set(loop,[]);
    const line=this.loops.get(loop),last=line.at(-1);
    if(line.length>=16384)throw Error('Too many outline points');
    // Work with -Z, so that counterclockwise means seen from above.
    if(!last||Math.hypot(last.x-x,last.y+z)>1e-9)line.push(new T.Vector2(x,-z));
  }
  cut(thickness,bevel){
    if(!(thickness>0&&thickness<=1e5))throw Error('Thickness must be above 0');
    if(!(bevel>=0&&bevel<thickness/2))throw Error('Bevel must be below half the thickness');
    if(!this.loops.has(0))throw Error('Draw the outside with studio_outline first');
    const loops=[...this.loops].sort((a,b)=>a[0]-b[0]).map(([id,line])=>{
      if(line.length>2&&line[0].distanceTo(line.at(-1))<1e-9)line.pop();
      if(line.length<3)throw Error('An outline needs three points');
      const area=T.ShapeUtils.area(line);
      if(Math.abs(area)<1e-16)throw Error('Outline '+id+' has no area');
      return (area>0)===(id===0)?line:line.reverse();
    });
    this.loops=new Map();
    const xyz=[],normals=[],index=[],h=thickness/2;
    const put=(p,y,n)=>{xyz.push(p.x,y,-p.y);normals.push(n[0],n[1],n[2]);return xyz.length/3-1;};
    const inner=[];
    for(const line of loops){
      const n=line.length,side=line.map((p,i)=>{
        const q=line[(i+1)%n],l=p.distanceTo(q);return new T.Vector2((q.y-p.y)/l,-(q.x-p.x)/l);
      });
      // A wall bends smoothly up to 38 degrees. Beyond that it is a corner.
      const soft=side.map((b,i)=>side[(i+n-1)%n].dot(b)>.788);
      const mean=side.map((b,i)=>side[(i+n-1)%n].clone().add(b).normalize());
      const inset=line.map((p,i)=>{
        const a=side[(i+n-1)%n],b=side[i],k=Math.max(.3,1+a.dot(b));
        return new T.Vector2(p.x-(a.x+b.x)*bevel/k,p.y-(a.y+b.y)*bevel/k);
      });
      inner.push(inset);
      const strip=(low,y0,high,y1,tilt)=>{
        const c=Math.sqrt(1-tilt*tilt);
        for(let i=0;i<n;i++){
          const j=(i+1)%n,na=soft[i]?mean[i]:side[i],nb=soft[j]?mean[j]:side[i];
          const A=[na.x*c,tilt,-na.y*c],B=[nb.x*c,tilt,-nb.y*c];
          const a=put(low[i],y0,A),b=put(low[j],y0,B),d=put(high[j],y1,B),e=put(high[i],y1,A);
          index.push(a,b,d,a,d,e);
        }
      };
      strip(line,-h+bevel,line,h-bevel,0);
      if(bevel>0){strip(line,h-bevel,inset,h,Math.SQRT1_2);strip(inset,-h,line,-h+bevel,-Math.SQRT1_2);}
    }
    const flat=inner.flat(),faces=T.ShapeUtils.triangulateShape(inner[0],inner.slice(1));
    if(!faces.length)throw Error('The outline crosses itself');
    const top=xyz.length/3;for(const p of flat)put(p,h,[0,1,0]);
    const low=xyz.length/3;for(const p of flat)put(p,-h,[0,-1,0]);
    for(const [a,b,c] of faces){index.push(top+a,top+b,top+c,low+a,low+c,low+b);}
    const m=new T.BufferGeometry();
    m.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    m.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    m.setIndex(index);return m;
  }
}
// Marks left by the tool. The pitch and the steepness travel in the two spare
// numbers of a material, which the file keeps between 1 and 3.
const TOOLS={turned:18,brushed:19,spotted:20};
function machined(paint,tool,pitch,steep){
  const finish=TOOLS[tool];
  if(!finish)throw Error('Unknown tool '+tool+'. Try '+Object.keys(TOOLS).join(', '));
  if(!(pitch>=1e-5&&pitch<=.1))throw Error('Groove pitch must be in 0.00001..0.1 m');
  if(!(steep>=0&&steep<=.5))throw Error('Groove slope must be in 0..0.5');
  if(!(paint[4]>0))throw Error('Machine a metal. Set metalness above 0 or choose a metal with studio_surface');
  return Object.assign([...paint],{finish,baseIor:1+Math.log10(pitch/1e-5)/2,coatIor:1+steep});
}
module.exports={Cutter,machined};

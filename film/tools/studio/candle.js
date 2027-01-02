'use strict';
// A small candle: wax with a hollow top and a few drips, a bent wick, a flame.
// Its foot stands at 0. The flame is not a thing. The renderer draws it as a
// small cloud of glowing soot, and a lamp in its middle lights what is around.
const T=require('three');
const {random}=require('./space');
const RADIUS=.021,TALL=.105,WICK=.0085,FLAME=.033;
function wax(seed){
  const next=random(seed),around=96,rings=[],drips=Array.from({length:7},()=>({at:next()*2*Math.PI,wide:.10+.12*next(),long:.15+.6*next(),thick:.0006+.0013*next()}));
  // Profile from the middle of the hollow over the rim down to the foot.
  const line=[[0,-.0046],[.3,-.0043],[.55,-.0034],[.74,-.0017],[.86,-.0003],[.93,.0002],[.985,-.0004],[1,-.0020]];
  for(let i=1;i<=34;i++)line.push([1,-.002-(TALL-.0035)*i/34]);
  line.push([.97,-TALL],[0,-TALL]);
  const points=[],index=[];
  for(const [q,y] of line)for(let a=0;a<=around;a++){
    const t=2*Math.PI*a/around,down=-y/TALL;let r=RADIUS*q,h=TALL+y;
    if(q>.8)for(const d of drips){
      let off=Math.abs(t-d.at);off=Math.min(off,2*Math.PI-off)/d.wide;
      if(off<2.2){const body=Math.exp(-off*off*1.6),end=down<d.long?1:Math.exp(-(((down-d.long)/.035)**2));r+=d.thick*body*end*(.55+.45*Math.min(1,down/Math.max(.05,d.long)))*(1+.5*Math.exp(-(((down-d.long)/.05)**2)));}
    }
    h+=q>.5&&q<1.01&&y>-.003?.0009*(Math.sin(2*t+seed)+.5*Math.sin(5*t+2.1*seed))*Math.min(1,(q-.5)*2.5):0;
    points.push(r*Math.cos(t),h,r*Math.sin(t));
  }
  for(let j=0;j<line.length-1;j++)for(let a=0;a<around;a++){const p=j*(around+1)+a,q=p+around+1;index.push(p,p+1,q,p+1,q+1,q);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setIndex(index);g.computeVertexNormals();
  // The seam must not show.
  const n=g.attributes.normal;for(let j=0;j<line.length;j++){const p=j*(around+1),q=p+around,v=[0,1,2].map(k=>n.array[3*p+k]+n.array[3*q+k]),l=Math.hypot(...v)||1;for(let k=0;k<3;k++)n.array[3*p+k]=n.array[3*q+k]=v[k]/l;}
  return g;
}
function wick(seed){
  const turn=seed*2.4,way=new T.CatmullRomCurve3([0,.35,.7,1].map(u=>new T.Vector3(.0021*u*u*Math.cos(turn),TALL-.0048+(WICK+.0042)*u*(1-.12*u),.0021*u*u*Math.sin(turn))));
  return new T.TubeGeometry(way,14,.00062,8,false);
}
module.exports={wax,wick,RADIUS,TALL,WICK,FLAME};

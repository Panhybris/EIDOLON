'use strict';
const T=require('three'),{Kit,mat,matrix}=require('./kit'),{random}=require('./space');
const {Vector3:V}=T;
module.exports=function shore(seed){
  const k=new Kit(),r=random(seed),parts=[];
  const timber=mat('381b18',.61),char=mat('15161e',.6),roof=mat('19212d',.45,.23);
  const wood=mat('8d170c',.48),copper=mat('d69045',.34,.73),light=mat('ffaf58',.75,0,0,5);
  const rock=mat('394353',.72),water=mat('223240',.2,.3,.76);
  // A soft sky behind a stack of sawtooth ridges. Their colours recede towards
  // the horizon. Construct a solid horizon even from the low bank of the bridge.
  const hot=new T.Color('#ffa35e'),cold=new T.Color('#253d5d');
  for(let i=0;i<34;i++){
    const u=i/33,c=hot.clone().lerp(cold,Math.pow(u,.57)).getHexString();
    k.block(mat(c,1,0,0,1.34),0,-1.47+i*.69,-42,230,.692,.1);
  }
  k.block(mat('303d5b',1,0,0,1.36),0,42,-42,240,40,.1);
  k.oval(mat('ffdcb0',.7,0,0,5.1),.05,4.89,-39,1.93,1.93,.19);
  const clouds=[mat('e09965',1,0,0,.92),mat('e5946d',1,0,0,.86),mat('ae7877',1,0,0,.72)];
  for(let i=0;i<34;i++){
    const z=-38+i*.035,x=(r()-.5)*53,y=3+r()*8;
    const c=clouds[Math.min(2,Math.floor((y-3)/2.8))];
    for(let n=0;n<6;n++)k.block(c,x+r()*4,y+r()*.29,z+.003*n,.36+4*r(),r()*.096+.004,.001,0,0,.006);
  }
  for(let i=0;i<3;i++){
    const sky=mat(['ba7967','785568','43475e'][i],1,0,0,.68);
    const pts=[],ix=[];
    for(let n=0;n<200;n++){
      const x=(n-100)*.53,z=-35+i*6;
      const h=1.1-.6*i+.66*Math.cos(5.2*i+x*.48)+1.4*Math.abs(Math.sin(.239*x+i*.41))+r()*.46;
      pts.push(x,-5,z,x,h,z);
      if(n){const j=2*n;ix.push(j-2,j,j+1,j-2,j+1,j-1);}
    }
    const mesh=new T.BufferGeometry();mesh.setAttribute('position',new T.Float32BufferAttribute(pts,3));mesh.setIndex(ix);k.part(sky,mesh);
  }
  k.block(water,0,-.52,0,150,.1,100);
  const planks=['584642','493834','514248','564441','4d3e40'].map((h,i)=>mat(h,.22+i*.035,.07,.45));
  for(let j=-13;j<=13;j++){
    k.block(planks[Math.floor(r()*5)],j*.335,-.062,0,.332,.124,4.84);
    for(const z of [-2.18,2.18])k.block(char,j*.335,.001,z,.025,.002,.025);
  }
  // Slim wet joints and irregular specular patches on cedar.
  const glaze=mat('47404a',.121,.21,.94);
  for(let j=0;j<210;j++){
    const d=.03+r()**3*.25,x=(r()-.5)*8.4,z=(r()-.5)*4.7;
    k.block(glaze,x,.001,z,d*.21,.001,.04+r()*.46,0,0,.028*(r()-.5));
  }
  for(const z of [-2.32,2.32]){
    k.block(timber,0,.035,z,9,.07,.13);
    for(let j=-4;j<=4;j+=2){
      k.block(timber,j,-.32,z,.17,1.14,.17);
      k.block(copper,j,.21,z,.18,.036,.18);
      k.bar(roof,[j,.25,z],[j,.31,z],.17,.063,4);
    }
  }
  for(const sign of [-1,1]){
    for(const z of [-1.88,1.88]){
      const x=sign*3.59;
      k.bar(rock,[x,.04,z],[x,.22,z],.33,.16,6);
      k.bar(rock,[x,.22,z],[x,.76,z],.111,.087,6);
      k.bar(rock,[x,.73,z],[x,.88,z],.13,.31,6);
      k.block(light,x,1.077,z,.302,.39,.302);
      for(const b of [-1,1])for(const a of [-1,1])k.block(char,x+b*.154,1.07,z+a*.154,.027,.41,.027);
      k.block(char,x,1.08,z,.343,.014,.343);
      k.bar(roof,[x,1.29,z],[x,1.54,z],.493,.062,4);
      k.bar(copper,[x,1.53,z],[x,1.655,z],.065,.01,8);
    }
    const x=sign*3.07,z=-8.2;
    k.bar(wood,[x,-.55,z],[x*.927,5.63,z],.271,.205,16);
    k.bar(char,[x,-.5,z],[x*.985,.63,z],.293,.277,12);
    k.bar(copper,[x*.987,.55,z],[x*.987,.61,z],.286,.286,14);
    for(let j=0;j<21;j++){
      const xx=sign*(4.4+r()*8),zz=-3.6-r()*9,h=2+r()*8;
      const sway=1.98*(r()-.5);
      k.bar(char,[xx,-.53,zz],[xx+sway,h,zz],.059+r()*.038,.036,7);
      for(let b=0;b<6;b++){
        const y=h*(.4+r()*.6);
        const root=xx+sway*(y+.53)/(h+.53),end=root+1.4*(r()-.5);
        k.bar(char,[root,y,zz],[end,y+.23,zz+.15],.024,.002,4);
        for(let l=0;l<3;l++)k.block(roof,end+.084*l,y+.19-l*.072,zz+.14,.035,.28,.009,0,l*.2,.36*l-.33);
      }
    }
  }
  k.block(wood,0,4.44,-8.2,7.97,.245,.21);
  k.block(wood,0,5.39,-8.2,8.52,.38,.42);
  k.block(char,0,4.89,-7.95,.58,.98,.088);
  for(let j=-9;j<=9;j++)k.block(roof,j*.484,5.64+.42*(j/9)**4,-8.2,.504,.212,.72,0,0,j**3*.00048);
  for(let j=-12;j<=12;j++){
    const x=.22*j,y=3.63+.59*(j/12)**2;
    k.bar(timber,[x,y,-8.2],[x+.23,3.63+.59*((j+1)/12)**2,-8.2],.038);
    if(!(j%4))k.block(mat('e3c9a0',.83),x,y-.158,-8.2,.089,.294,.012,0,0,.17);
  }
  // Broken ridgelines with receding cedar crowns and low islands.
  for(let layer=0;layer<3;layer++){
    const trees=mat(['514451','353542','1b2230'][layer],1,0,0,.63);
    const pts=[],ix=[];
    for(const dir of [-1,1]){
      const root=layer*1.52+.6;
      for(let j=0;j<69;j++){
        const x=dir*(root+22*r()),z=-22+5*layer+r()*2;
        const h=.11+Math.min(1,(Math.abs(x)-root)*.4)*(.55+1.52*r()+Math.sin(x*.55)*.34);
        const base=pts.length/3,lean=r()*.077-.04;
        for(let u=0;u<19;u++){
          const v=u/18,w=(.06+.23*r())*h*(1-v);
          pts.push(x+lean*h*v-w,(h+.5)*v-.55,z,x+lean*h*v+w*(.51+r()),(h+.5)*v-.55,z);
          const n=base+u*2;if(u)ix.push(n-2,n,n+1,n-2,n+1,n-1);
        }
      }
      k.block(trees,dir*(13.9+root),-.511,-20+5*layer,28,.477,2);
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));geo.setIndex(ix);k.part(trees,geo);
  }
  const swell=mat('4e5660',.31,.17,.4);
  for(let i=0;i<265;i++)k.block(swell,18*r()-9,-.466,-2-8*r(),.05+.82*r(),.009,.029);
  const weed=mat('32282c',.76);
  for(const d of [-1,1])for(let i=0;i<93;i++){
    const x=d*(3+3*r()),z=-3-r()*1.5;
    k.bar(weed,[x,-.46,z],[x+r()*.42,.09+r()*.72,z],.015,.002,4);
  }
  // One moving field of windblown maple leaves per depth band.
  const red=mat('b5350b',.62),gold=mat('ef7e16',.64);
  for(let j=0;j<26;j++){
    const leaf=new Kit();
    for(let s=-1;s<2;s++)leaf.block(j%3?red:gold,s*.009,0,0,.012,.046,.001,0,0,-s*.55);
    const z=r()*4.6-2.6,v=.44+r()*.68,q=13*r(),phase=r()*5;
    parts.push(...leaf.finish((_,t)=>{
      const u=(v*t+q)%13;
      return matrix(u-6.5,2.86-.202*u+.19*Math.sin(1.7*t+phase),z+.29*Math.cos(t+phase),t*3+phase,t*3.2,t*1.6);
    }));
  }
  return [...k.finish(),...parts];
};


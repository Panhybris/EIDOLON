'use strict';
const T=require('three'),{Kit,mat,matrix}=require('./kit'),{random}=require('./space');
const V=T.Vector3,pi=Math.PI;
function geometry(positions,indices) {
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setIndex(indices);return geo;
}
function nave(seed) {
  const r=random(seed),parts=[],k=new Kit();
  const bone=mat('867e75',.75),stone=mat('453f39',.79),shade=mat('252329',.76),light=mat('686464',.74);
  const gold=mat('d7953d',.29,.77),metal=mat('241a18',.45,.65),chalk=mat('ccba9c',.68);
  const glass=mat('273450',.57,0,0,.7),honey=mat('f4b066',.71,0,0,1.7);
  const fragments=['273450','345379','263742','5f8dab','5584a3','373e5b','587594','853734','7b602e','b8d3e2'].map((h,i)=>mat(h,.61,0,0,i===9?1.84:.76));
  const lead=mat('14151a',.74);
  const red=mat('641321',.88,0,0,0,1),edge=mat('d39b51',.51,.3);
  const frame=(x,z,a)=>matrix(x,0,z,0,a);
  const group=(s,transform)=>{for(const part of s.finish())k.part(part.paint,part.mesh,transform);};
  // Damp slate. A fine dark grout bed fills every recessed joint.
  k.block(shade,0,-.116,0,23,.19,23);
  const floor=['514c47','494446','403d3a','574f47','484344'].map((h,i)=>mat(h,.168+i*.035,.085,.67));
  for(let i=-9;i<=9;i++)for(let j=-9;j<=9;j++){
    k.block(floor[Math.floor(r()*5)],i*.823,-.039-r()*.002,j*.823,.818,.08,.818);
  }
  for(const z of [-3.03,-2.94,2.94,3.03])k.block(gold,0,.002,z,13,.002,.013);
  for(const rad of [2.77,2.805,2.964,3.01]){
    k.part(gold,new T.TorusGeometry(rad,.007,4,128),matrix(0,.002,0,pi/2));
  }
  for(let i=0;i<60;i++){
    const a=pi*i/30;
    k.block(gold,2.89*Math.sin(a),.002,2.89*Math.cos(a),.033,.001,.108,0,a+.36);
  }
  // Section profiles around the nave. The centre of each bay faces the altar.
  const bay=6.85,w=2*bay*Math.tan(pi/8);
  const arch=(kit,x,y,z,width,height,thick,p)=>{
    for(const side of [-1,1]){
      const a=new V(x+side*width,y,z);
      for(let j=1;j<=11;j++){
        const u=j/11;
        const b=new V(x+side*width*(1-u*u),y+height*u,z);
        kit.bar(p,a.toArray(),b.toArray(),thick,thick,6);a.copy(b);
      }
    }
  };
  function standard(x){
    const pts=[],ix=[];
    for(let i=0;i<=26;i++){
      const u=i/26,shift=.074*Math.sin(u*19+.23)+.022*Math.cos(51*u);
      const h=1.19+.45*Math.abs(2*u-1);
      pts.push(x+(u-.5)*.81,h,.292+shift,x+(u-.5)*.81,5.63,.285+shift*.38);
      if(i){const a=i*2;ix.push(a-2,a,a+1,a-2,a+1,a-1);}
    }
    return geometry(pts,ix);
  }
  for(let b=0;b<8;b++){
    const a=b*pi/4+.194;
    const s=new Kit(),tx=frame(-bay*Math.sin(a),-bay*Math.cos(a),a);
    s.block(stone,0,5,-.51,w+.21,10,.34);
    s.block(shade,0,.41,.002,w,.82,.39);
    for(const y of [.15,.63,.79,5.71,5.89,6.37,8.29])s.block(y===.79?bone:light,0,y,.09,w,.077,.31);
    for(let j=-1;j<=1;j++){
      const x=j*1.024;
      s.block(glass,x,2.87,-.27,.867,4.27,.041);
      // Individual diamond quarries and inset came in the glass.
      for(let row=0;row<23;row++)for(let col=-2;col<3;col++){
        const odd=row%2,dx=col*.171+.086*odd;
        if(Math.abs(dx)>.35)continue;
        const y=.876+row*.181,xx=x+dx;
        const q=r(),select=col===0&&row%4<2?7:Math.floor(q*q*7);
        const tone=(b===0||b===2)&&Math.abs(xx)>.8&&r()<.185?9:row%7===1?8:select;
        s.part(fragments[tone],geometry([xx-.0805,y,-.235,xx,y-.166,-.235,xx+.0805,y,-.235,xx,y+.166,-.235],[0,1,2,2,3,0]));
      }
      for(let i=0;i<10;i++){
        const span=.867*(1-(i/10)**2);
        s.block(glass,x,5.05+i*.086,-.27,span,.09,.04);
      }
      arch(s,x,4.95,-.083,.473,1.027,.073,bone);
      for(const d of [-1,1])s.bar(bone,[x+d*.475,.82,-.061],[x+d*.475,4.96,-.061],.078,.078,8);
      for(let i=0;i<=4;i++)s.block(shade,x+(i-2)*.204,2.924,-.218,.014,4.22,.034);
      for(let i=0;i<12;i++){
        const y=.99+i*.33;
        s.block(i%3===0?metal:shade,x,y,-.211,.907,i%3===0?.033:.011,.021);
        if(i%3===0)s.block(honey,x,y+.161,-.225,.17,.184,.016,0,0,pi*.25);
      }
      for(let tier=0;tier<3;tier++){
        const yy=1.62+tier*1.181;
        s.part(lead,new T.TorusGeometry(.354,.014,4,36),matrix(x,yy,-.184));
        for(let l=0;l<6;l++){
          const a=Math.PI*l/3;
          s.part(lead,new T.TorusGeometry(.112,.009,3,14),matrix(x+.225*Math.sin(a),yy+.225*Math.cos(a),-.182));
        }
      }
      s.part(shade,new T.TorusGeometry(.343,.029,5,24),matrix(x,4.9,-.146));
      for(let d=0;d<4;d++){
        const u=d*pi/2;
        s.part(shade,new T.TorusGeometry(.144,.019,4,14),matrix(x+.178*Math.sin(u),4.9+.178*Math.cos(u),-.134));
      }
    }
    for(const side of [-1,1]){
      const x=side*2.013;
      s.part(red,standard(x));
      s.block(gold,x,5.71,.264,1.063,.043,.047);
      for(const u of [-1,1])s.block(edge,x+u*.36,3.608,.379,.014,4.003,.009);
      s.block(edge,x,3.41,.386,.033,1.78,.008);
      s.block(edge,x,3.81,.386,.52,.034,.008);
      s.block(edge,x,3.81,.387,.18,.18,.012,0,0,pi/4);
      s.part(gold,new T.TorusGeometry(.19,.012,4,22),matrix(x,3.81,.395));
      for(let i=0;i<12;i++)s.block(shade,x,.78+.39*i,.066,.991,.011,.036);
    }
    s.bar(stone,[-w/2,0,.23],[-w/2,6.41,.23],.425,.342,14);
    for(let n=0;n<7;n++){
      const u=2*pi*n/7,x=-w/2+.349*Math.cos(u),z=.23+.349*Math.sin(u);
      s.bar(light,[x,.4,z],[x,6.046,z],.081,.066,7);
    }
    for(const [y,h,r1,r2,p] of [[0,.21,.76,.76,shade],[.21,.26,.704,.462,stone],[.46,.11,.52,.47,bone],[.6,.044,.46,.46,gold],[5.73,.11,.478,.504,bone],[5.84,.32,.49,.79,stone],[6.16,.19,.841,.861,bone]])
      s.bar(p,[-w/2,y,.23],[-w/2,y+h,.23],r1,r2,12);
    arch(s,0,6.21,.24,w*.5,3.21,.225,light);
    arch(s,0,6.21,.438,w*.457,2.92,.1,bone);
    for(let i=0;i<17;i++)s.bar(shade,[-w*.5,.414+i*.32,.23],[-w*.5,.42+i*.32,.23],.413-.0039*i,.411-.0039*i,12);
    for(const d of [-1,1]) {
      for(let j=0;j<14;j++){
        s.block(shade,d*1.573,.966+.33*j,.02,.094,.008,.105);
        s.block(shade,d*2.466,.966+.33*j,.02,.09,.009,.084);
      }
    }
    group(s,tx);
  }
  for(let index=0;index<8;index++){
    const angle=(index+.5)*pi/4;
    let a=new V(7*Math.sin(angle),6.3,7*Math.cos(angle));
    for(let n=1;n<=10;n++){
      const u=n*pi/20;
      const b=new V(7*Math.cos(u)*Math.sin(angle),6.31+5.33*Math.sin(u),7*Math.cos(u)*Math.cos(angle));
      k.bar(bone,a.toArray(),b.toArray(),.151,.151,8);a=b;
    }
  }
  k.block(stone,0,12.4,0,22,.55,22);
  const ash=mat('7f3720',.72),ember=mat('ff5709',.3,0,0,2.9),flame=mat('ffb342',.5,0,0,7.5);
  const wax=mat('d1b995',.68),wick=mat('ffb03f',.49,0,0,11);
  for(let i=0;i<32;i++){
    const a=pi*(i+.22)/16;
    const x=5.54*Math.sin(a),z=5.54*Math.cos(a),h=.44+r()*.61;
    k.bar(metal,[x,0,z],[x,h,z],.05,.026);
    k.bar(gold,[x,.04,z],[x,.13,z],.17,.064);
    k.bar(gold,[x,h-.055,z],[x,h,z],.064,.213);
    for(let j=0;j<5;j++){
      const xx=x+.125*Math.sin(j*pi*.4),zz=z+.125*Math.cos(j*pi*.4),top=h+.097+r()*.31;
      k.bar(wax,[xx,h,zz],[xx,top,zz],.031,.028,8);
      k.bar(wick,[xx,top,zz],[xx+.012*r(),top+.083,zz],.016,.0005,6);
    }
  }
  for(const [x,z] of [[-2.42,-3.92],[2.43,-3.92],[-4.04,2.47],[4.04,2.47]]){
    k.bar(shade,[x,0,z],[x,.29,z],.467,.285);
    k.bar(metal,[x,.24,z],[x,1.008,z],.123,.091);
    k.bar(metal,[x,.91,z],[x,1.21,z],.117,.343,14);
    k.bar(gold,[x,1.165,z],[x,1.195,z],.345,.351,14);
    for(let j=0;j<7;j++){
      const a=j*pi*2/7;
      k.bar(metal,[x+.157*Math.sin(a),1,z+.157*Math.cos(a)],[x+.357*Math.sin(a),1.335,z+.357*Math.cos(a)],.024,.018);
      k.block(ash,x+.127*Math.sin(a),1.219,z+.127*Math.cos(a),.095,.071,.252,.32,a);
    }
    for(let j=0;j<3;j++){
      const fire=new Kit(),phase=r()*5;
      for(let n=0;n<19;n++){
        const q=n*.331+phase,dx=Math.sin(q)*(.043+j*.064),dz=Math.cos(q)*(.043+j*.064);
        const h=(.19+.44*r())*(1-j*.157),rad=.024+r()*.049;
        let a=[dx,0,dz];
        for(let l=1;l<=7;l++){
          const u=l/7,off=.072*u*Math.sin(10*u+q);
          const b=[dx*(1-.5*u)+off,h*u,dz*(1-.46*u)+.033*Math.cos(u*6+phase)];
          fire.bar(l<4&&j!==2?flame:ember,a,b,rad*(1.15-u),rad*(1.01-u),5);
          a=b;
        }
      }
      parts.push(...fire.finish((_,t)=>matrix(x,1.215,z,.092*Math.sin(t*9+phase),t*1.2+phase,.127*Math.sin(t*5+phase)).scale(new V(1,.79+.21*Math.cos(19*t+phase),1))));
    }
  }
  // Airborne dust illuminated at the windows, no flat overlays.
  for(let j=0;j<5;j++){
    const air=new Kit(),p=mat('ffda94',.91,0,0,2.1);
    for(let n=0;n<83;n++){
      const sz=.0018+.0037*r();
      air.block(p,9*r()-4.5,.4+r()*4,8*r()-5,sz,sz,sz);
    }
    parts.push(...air.finish((_,t)=>matrix(.23*Math.sin(.53*t+j),.194*Math.cos(.716*t+j),.28*Math.sin(t*.25+j))));
  }
  return [...k.finish(),...parts];
}
module.exports=nave;


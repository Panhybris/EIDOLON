'use strict';
const T=require('three'),{Kit,mat,matrix}=require('./kit'),{random}=require('./space');
const V=T.Vector3,tau=2*Math.PI;
const grain=new T.SphereGeometry(1,19,12);
function oval(k,p,x,y,z,a,b,c,rot=0){
  k.part(p,grain,matrix(x,y,z,0,0,rot).scale(new V(a,b,c)));
}
// Tailor the surface through elliptical sections. The positive Z side faces the lens.
function sections(k,p,rows,sides=32,folds=0,arc=[0,tau],shape){
  const pos=[],ix=[];
  // Smooth the silhouette, leaving very narrow seam rings intact.
  if(rows.length>=5){
    const src=rows;rows=[];
    for(let i=0;i<src.length-1;i++){
      rows.push(src[i]);
      const row=n=>src[Math.min(src.length-1,Math.max(0,i+n))];
      rows.push([0,1,2,3].map(d=>{
        const f=n=>row(n)[d]||0;
        return d===0?(f(0)+f(1))*.5:(9*f(0)+9*f(1)-f(-1)-f(2))/16;
      }));
    }
    rows.push(src.at(-1));
  }
  for(const [j,[y,w,d,z=0]] of rows.entries())for(let i=0;i<=sides;i++){
    const t=arc[0]+(arc[1]-arc[0])*i/sides;
    const wr=1+folds*(.47*Math.sin(13*t+.35*j)+.32*Math.cos(t*9-j*.12)+.19*Math.sin(t*7+j*.52));
    let x=w*Math.sin(t)*wr,f=z+d*Math.cos(t)*wr;
    if(shape)f+=shape(x,y,t);
    pos.push(x,y,f);
    if(i&&j){
      const h=j*(sides+1)+i,a=h-sides-2;
      ix.push(a,a+1,h,a,h,h-1);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setIndex(ix);
  k.part(p,geo);
}
const hide=mat('372017',.56,0,0,0,4),leather=mat('231917',.48,0,0,0,4),seam=mat('96613c',.66),
  brass=mat('c7914d',.29,.8),gilt=mat('e4ac52',.24,.81),steel=mat('a9bdcc',.205,.87,.39,0,3),
  bright=mat('e2ecf6',.158,.86,.32,.28),black=mat('100e10',.65);
function blade(k,hero=false){
  const spine=mat('4e5967',.25,.78),length=hero?.96:.92;
  // Four steel bevels, an inset fuller and a tapered point.
  const xyz=[],ix=[],rows=[[.115,.031],[.195,.03],[length*.83,.021],[length,.014],[length+.086,.00015]];
  for(let i=0;i<rows.length;i++){
    const [y,w]=rows[i],h=w*.315;
    xyz.push(-w,y,0,-w*.49,y,h,w*.49,y,h,w,y,0,w*.49,y,-h,-w*.49,y,-h);
    if(i)for(let j=0;j<6;j++){
      const a=(i-1)*6+j,b=(i-1)*6+(j+1)%6;ix.push(a,b,b+6,a,b+6,a+6);
    }
  }
  for(let j=0;j<6;j++){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    const indices=[];for(let i=0;i<rows.length-1;i++)indices.push(...ix.slice(i*36+j*6,i*36+j*6+6));
    geo.setIndex(indices);k.part(j===1||j===4?steel:bright,geo);
  }
  for(const d of [-1,1]){
    k.block(spine,0,.492,d*.0088,.009,.637,.0025);
    k.bar(gilt,[0,.111,0],[d*.167,.101,0],.021,.014,8);
    k.bar(brass,[d*.167,.101,0],[d*.216,.073,0],.014,.018,8);
    oval(k,gilt,d*.214,.073,0,.024,.021,.022);
    oval(k,brass,0,.115,d*.009,.046,.039,.018);
    oval(k,mat('740e1d',.26,.15,.82),0,.115,d*.024,.016,.018,.01);
  }
  k.bar(leather,[0,-.139,0],[0,.099,0],.023,.024);
  for(let n=0;n<16;n++)k.bar(hide,[0,-.125+n*.014,0],[0,-.118+n*.014,0],.024,.024,8);
  k.bar(gilt,[0,-.166,0],[0,-.121,0],.031,.026,10);
  oval(k,brass,0,-.18,0,.049,.043,.039);
}
function face(k,coat,lining,elder){
  const flesh=mat( elder?'ad7658':'bd8969',.62,0,0,0,2),rose=mat('8d4e3e',.69),eye=mat('968979',.31),
    iris=mat(elder?'475949':'462914',.29),hair=mat(elder?'503a2d':'271816',.74);
  const rows=[[-.141,.017,.024,.055],[-.127,.052,.059,.046],[-.094,.079,.081,.029],[-.058,.09,.094,.018],[-.024,.096,.105,.009],[.002,.097,.109,.002],[.02,.096,.103,.001],[.037,.094,.107,.002],[.055,.093,.11,.004],[.081,.089,.104],[.105,.074,.09],[.127,.053,.057],[.138,.007,.01]];
  sections(k,flesh,rows,72,0,[0,tau],(x,y,t)=>{
    if(Math.cos(t)<0)return 0;
    const u=Math.abs(x),notch=(x,y)=>Math.exp(-x*x-y*y);
    return -.018*notch((u-.04)/.029,(y-.011)/.019)+.009*notch((u-.04)/.039,(y-.038)/.014)
      +.008*notch((u-.053)/.021,(y+.029)/.024)+.008*notch(u/.042,(y+.108)/.021);
  });
  sections(k,flesh,[[-.055,.012,.007,.112],[-.044,.018,.02,.119],[-.029,.014,.017,.116],[.021,.009,.011,.106],[.042,.016,.004,.107]],15);
  for(const d of [-1,1]){
    oval(k,flesh,.013*d,-.046,.117,.012,.009,.012);
    oval(k,hair,.011*d,-.051,.126,.005,.0027,.003);
    oval(k,rose,.093*d,-.025,-.004,.017,.038,.018);
    const x=.035*d;
    oval(k,rose,x,.008,.088,.022,.009,.008);
    oval(k,eye,x,.01,.095,.016,.0052,.007);
    oval(k,iris,x,.01,.102,.0059,.0052,.002);
    oval(k,black,x,.01,.104,.0035,.0044,.0013);
    oval(k,bright,x-.002,.012,.105,.00108,.00108,.0011);
    for(let j=0;j<9;j++){
      const point=(j,h)=>[d*(.019+.0036*j),.009+h*Math.sin(Math.PI*j/9)+.00013*j,.103-.0035*Math.abs(j-4)*.42];
      k.bar(flesh,point(j,-.006),point(j+1,-.006),.0014,.0017,6);
      k.bar(hair,point(j,.004),point(j+1,.004),.0014,.0014,6);
    }
    for(let i=0;i<5;i++){
      const q=i*.0018;
      k.bar(hair,[d*.014,.024+q,.112],[d*.051,.032+q,.1],.0023,.0033,5);
      k.bar(hair,[d*.051,.032+q,.1],[d*.074,.026+q*.5,.076],.0032,.0007,5);
    }
    k.bar(rose,[d*.025,-.002,.097],[d*.055,.002,.091],.0011,.0013,5);
  }
  if(elder){
    sections(k,hair,[[-.182,.016,.025,.049],[-.164,.049,.046,.045],[-.134,.075,.069,.032],[-.086,.092,.091,.022],[-.063,.091,.095,.013]],36,.054);
    oval(k,black,0,-.083,.116,.033,.003,.006);
    for(const d of [-1,1])oval(k,hair,.024*d,-.07,.116,.032,.011,.011,-.18*d);
    const rand=random(743);
    for(let i=0;i<61;i++){
      const x=rand()*.106-.053,z=.118-5*x*x;
      k.bar(i%5===0?seam:hair,[x,-.093,z],[x*.65,-.148-rand()*.034,z-.047],.0035,.0009,4);
    }
  }else{
    sections(k,lining,[[-.206,.128,.129,.019],[-.135,.098,.127,.013],[-.084,.097,.121,.011],[-.057,.092,.116,.014],[-.043,.088,.106,.017]],40,.038);
    for(let i=0;i<4;i++)oval(k,coat,0,-.141+i*.021,.094,.105,.012,.046,.15-.055*i);
  }
  // Heavy wool cowl framing the face, set back from the brow and cheekbones.
  const hood=[[-.236,.161,.132,-.029],[-.148,.146,.136,-.022],[-.05,.132,.153,-.018],[.063,.137,.17,-.017],[.127,.115,.151,-.011],[.171,.082,.108,-.011],[.193,.009,.009]];
  sections(k,coat,hood,48,.067,[.795,tau-.795]);
  sections(k,coat,[[.046,.117,.17,.002],[.11,.124,.165,-.002],[.165,.089,.116,-.021],[.19,.041,.046,-.017],[.197,.002,.003]],40,.034);
  for(const d of [-1,1])for(let i=1;i<hood.length-2;i++){
    const p=([y,w,h,z])=>[d*.707*w,y,z+h*.724];
    k.bar(lining,p(hood[i-1]),p(hood[i]),.011,.009);
  }
  sections(k,hair,[[.075,.096,.117],[.118,.086,.093],[.135,.058,.068]],24,.061);
  const fray=random(elder?818:32);
  for(let i=0;i<88;i++){
    const x=.155*fray()-.0775;
    k.bar(hair,[x,.098,.118-6*x*x],[x-.014,.041+.035*fray(),.124-5*x*x],.0041,.00052,4);
  }
  for(let i=0;i<42;i++){
    const u=-1+i/21,z=.169*Math.sqrt(1-u*u)+.002;
    k.bar(i%3?lining:hide,[u*.117,.047,z],[(u+.036)*.117,.05,z-.003*u],.0025,.0022,6);
  }
}
function glove(k,d,closed){
  oval(k,hide,0,0,0,.057,.071,.051);
  for(let i=0;i<4;i++){
    const y=.046-.031*i;
    oval(k,leather,.007*d,y,.032,.052,.017,.029,d*.034);
    k.bar(hide,[.021*d,y,.053],[-.031*d,y,.043],.012,.013,8);
    if(!closed)oval(k,hide,.011*d,y+.014,-.063,.016,.014,.072,d*.38);
  }
  oval(k,hide,-.034*d,.017,.039,.019,.052,.025,d*.65);
  oval(k,leather,-.037*d,.004,.05,.023,.022,.021);
}
function arm(k,coat,lower,player){
  if(lower){
    sections(k,coat,[[-.12,.071,.069],[.12,.076,.067],[.33,.092,.074],[.48,.078,.073],[.69,.062,.061],[1,.048,.045]],22,.09);
    sections(k,leather,[[.38,.074,.076],[.42,.082,.083],[.53,.076,.071],[.84,.064,.061],[1,.056,.052]],20,.07);
    for(let i=0;i<6;i++)k.bar(i%3?hide:seam,[0,.46+.086*i,0],[0,.482+.086*i,0],.081-.004*i,.08-.004*i,14);
    k.bar(player?brass:hide,[0,.913,0],[0,.95,0],.063,.062,16);
  }else{
    sections(k,coat,[[-.129,.057,.044],[0,.099,.094],[.19,.111,.092],[.56,.084,.085],[.72,.092,.078],[.83,.08,.08],[.94,.087,.085],[1.13,.076,.073]],24,.088);
    for(let i=0;i<3;i++)k.bar(i===1?seam:leather,[0,.21+.046*i,0],[0,.25+.046*i,0],.105,.105,18);
  }
}
module.exports=function dress(actor,sample){
  const parts=[];
  const piece=(name,fn)=>{const k=new Kit();fn(k);parts.push(...k.finish((_,t)=>sample(t)[name]));};
  if(!actor){
    piece('weapon',k=>blade(k,true));
    piece('grip',k=>glove(k,1,true));
    piece('arm',k=>arm(k,mat('423331',.78),true,true));
    return parts;
  }
  const coat=mat(actor.coat,.84,0,0,0,1),lining=mat(actor.lining,.7,0,0,0,1),cloth=mat('28262a',.91,0,0,0,1);
  const elder=actor.index===1;
  piece('head',k=>face(k,coat,lining,elder));
  piece('body',k=>{
    sections(k,coat,[[-.249,.243,.16],[-.196,.237,.166],[-.047,.182,.139],[.032,.176,.144],[.112,.178,.134],[.248,.205,.152],[.36,.231,.161],[.433,.247,.155],[.503,.169,.108],[.536,.087,.08]],48,.052);
    k.bar(lining,[0,.46,0],[0,.538,0],.115,.085);
    for(const d of [-1,1]){
      k.block(lining,.065*d,.421,.139,.028,.204,.022,0,0,-.59*d);
      k.block(leather,.158*d,.429,.113,.048,.176,.037,0,d*.53,-.42*d);
      for(let j=0;j<4;j++)oval(k,brass,.066*d,.159+.056*j,.151,.006,.006,.006);
    }
    k.block(hide,0,.281,.164,.063,.487,.024,.016,0,0,.66);
    k.block(brass,-.084,.379,.181,.079,.034,.023,0,0,.66);
    for(const d of [-1,1])for(let n=0;n<21;n++){
      const p=y=>[.14-.76*y+.021*d,.094+y,.178+.015*y];
      k.bar(seam,p(n*.017),p(n*.017+.008),.0017,.0015,4);
    }
    k.block(leather,0,.199,.158,.021,.231,.015);
    sections(k,hide,[[-.003,.202,.16],[.029,.206,.161],[.078,.202,.156],[.096,.195,.156]],32);
    for(const d of [-1,1]){
      k.block(brass,d*.047,.047,.169,.009,.086,.009);
      k.block(brass,0,.047+.04*d,.169,.098,.008,.009);
      for(let j=0;j<4;j++)oval(k,seam,d*(.07+j*.024),.048,.153-.009*j,.005,.005,.005);
    }
    k.block(brass,.027,.049,.168,.069,.007,.013);
    k.bar(leather,[.179,.042,-.056],[.278,-.528,-.251],.032,.028);
    k.bar(brass,[.278,-.528,-.251],[.282,-.558,-.26],.03,.026);
    sections(k,lining,[[.432,.263,.165],[.483,.236,.153],[.512,.194,.143],[.543,.169,.134]],32,.076);
  });
  for(const d of [-1,1]){
    piece('upper'+d,k=>arm(k,coat,false));
    piece('fore'+d,k=>arm(k,coat,true));
    piece('hand'+d,k=>glove(k,d,d<0));
    piece('thigh'+d,k=>sections(k,cloth,[[-.05,.094,.091],[.14,.122,.115],[.55,.105,.104],[1.12,.077,.085]],21,.088));
    piece('shin'+d,k=>{
      sections(k,leather,[[-.14,.086,.097],[.095,.092,.092],[.52,.083,.086],[1.12,.068,.074]],19,.074);
      for(const y of [.12,.22,.85])k.bar(hide,[0,y,0],[0,y+.045,0],.094-y*.023,.094-y*.023,13);
    });
    piece('shoe'+d,k=>{
      oval(k,hide,0,.082,.052,.078,.081,.155);
      k.block(leather,0,.026,.049,.15,.048,.299);
      oval(k,leather,0,.131,-.011,.07,.092,.087);
    });
  }
  piece('weapon',k=>blade(k));
  return parts;
};


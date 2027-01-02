// Cloth, leather and rubber on people. Everything is drawn from the place in the
// flat pattern, so threads, seams and stitches move and fold with the garment.
// Surface: colour and roughness. Finish y says what it is: 1 jersey, 2 denim,
// 3 sock, 4 leather, 5 rubber, 6 plain weave, 7 thick wool.
struct Weft { vec2 slope; vec3 colour; };
// A row of stitches beside a line: height and colour. off: metres from the row.
float stitch(float off,float along,float wide,float step_,inout vec2 lean,vec2 across,vec2 run){
  float t=fract(along/step_)-.5,x=off/wide;
  float in_=(1.-smoothstep(.75,1.,abs(x)))*(1.-smoothstep(.36,.44,abs(t)));
  lean+=in_*(across*(1.5*x)+run*(1.1*sign(t)*smoothstep(.16,.40,abs(t))));
  return in_;
}
void clothSurface(Inst obj,Vtx a,Vtx b,Vtx c,uvec3 i,vec2 uv,mat3 m,vec3 d,int bounce,inout Surface s){
  U32Buf tab=U32Buf(obj.att);
  vec3 w=vec3(1.-uv.x-uv.y,uv),q=vec3(0),r[3];vec4 z0=vec4(0),z1=vec4(0);vec2 far[3];
  for(int k=0;k<3;k++){
    uint at=tab.d[15]+i[k]*5u;
    r[k]=vec3(uintBitsToFloat(tab.d[at]),uintBitsToFloat(tab.d[at+1u]),uintBitsToFloat(tab.d[at+2u]));
    vec4 one=unpackUnorm4x8(tab.d[at+3u]);
    q+=w[k]*r[k];z0+=w[k]*one;z1+=w[k]*unpackUnorm4x8(tab.d[at+4u]);far[k]=one.xy*.06;
  }
  // Behind the point stands how used it is, 0 to 1.
  int kind=int(obj.finish.y+.5);float wear=clamp((obj.finish.y-float(kind))/.45,0.,1.);
  vec3 colour=obj.surface.rgb;
  s.coat=0.;s.law=CLEAR;s.f0=vec3(.04);s.alpha=max(.0025,sq(obj.surface.a));
  // Which way the threads run now.
  vec3 e1=m*(b.p-a.p),e2=m*(c.p-a.p);
  vec2 u1=r[1].xy-r[0].xy,u2=r[2].xy-r[0].xy;
  float det=u1.x*u2.y-u1.y*u2.x;
  bool flat_=(kind<=3||kind==7)&&abs(det)>1e-14;
  vec3 T=vec3(0),B=vec3(0);
  if(flat_){T=(e1*u2.y-e2*u1.y)/det;B=(e2*u1.x-e1*u2.x)/det;}
  vec2 slope=vec2(0);
  float slow=softNoise(vec3(q.xy*31.,1.),61u),grainy=softNoise(vec3(q.xy*190.,2.),62u);
  // How far the nearest hem and seam are, and which way they lie.
  float hem=z0.x*.06,seam=z0.y*.06;
  vec2 upHem=vec2(0,1),upSeam=vec2(1,0);
  if(flat_)for(int k=0;k<2;k++){
    float f1=far[1][k]-far[0][k],f2=far[2][k]-far[0][k];
    vec2 g=vec2(f1*u2.y-f2*u1.y,f2*u1.x-f1*u2.x)/det;
    float l=length(g);if(l>.2){if(k==0)upHem=g/l;else upSeam=g/l;}
  }
  vec2 runHem=vec2(-upHem.y,upHem.x),runSeam=vec2(-upSeam.y,upSeam.x);
  if(kind==1||kind==3){
    bool rib=kind==3||z0.w>.5;
    // Columns of stitches, each a small V.
    float wale=rib?.00105:.00072,course=rib?.0009:.00056;
    float x=q.x/wale,cx=fract(x)-.5,y=q.y/course+1.15*abs(cx)*2.,cy=fract(y)-.5;
    colour*=1.+.035*(slow-.5)+.05*(grainy-.5)+.05*(r01(hash(uint(int(floor(x)))*7919u))-.5);
    if(bounce==0){
      float leg=4.*abs(cx)-1.;
      slope.x+=.50*sign(cx)*leg;slope.y+=.42*2.*cy;
      colour*=mix(.62,1.06,1.-smoothstep(.35,1.05,max(abs(leg),1.9*abs(cy))));
    }
    if(rib){float p=q.x/(kind==3?.0031:.0027)*TAU;slope.x+=.85*sin(p);colour*=.80+.24*smoothstep(-.9,.5,cos(p));}
    s.fabric=.42;
    if(kind==1&&z0.w<.5){
      // Two rows of stitches hold the hem, and the cloth puckers between them.
      vec2 lean=vec2(0);float along=dot(q.xy,runHem),t=0.;
      for(int k=0;k<2;k++)t=max(t,stitch(hem-(.0150+.0034*float(k)),along+.0011*float(k),.00042,.0027,lean,upHem,runHem));
      slope+=lean;colour=mix(colour,colour*1.10,t);
      float draw_=exp(-sq((hem-.0167)/.0042));
      slope+=runHem*(.16*draw_*sin(along*TAU/.0054+2.*slow))+upHem*(.22*draw_*sign(hem-.0167)*smoothstep(0.,.003,abs(hem-.0167)));
      // A seam lies in a shallow groove.
      slope-=upSeam*(.55*exp(-sq(seam/.0013)));colour*=1.-.30*exp(-sq(seam/.0005));
      slope+=runSeam*(.10*exp(-sq(seam/.004))*sin(dot(q.xy,runSeam)*TAU/.0047));
    }
  }else if(kind==2){
    // Twill: blue threads run down, each over three white ones, one step further
    // in every row. Wear takes the blue off where the cloth is rubbed.
    float X=q.x*2700.,Y=q.y*1750.;
    ivec2 n=ivec2(floor(vec2(X,Y)));vec2 f=fract(vec2(X,Y))-.5;
    int turn=(n.x+n.y)&3;
    float thread=r01(hash(uint(n.x)*92821u)),slub=softNoise(vec3(q.x*2700.,q.y*95.,3.),63u);
    float streak=softNoise(vec3(q.x*900.,q.y*26.,4.),67u),crease=softNoise(vec3(q.x*16.+3.*q.y,q.y*150.,5.),68u);
    float rubbed=z0.z*(.46+.30*slow+.34*streak+.16*smoothstep(.60,.90,crease)*slow)+.55*exp(-seam/.0035)*(.3+grainy)+.75*exp(-hem/.0022)*(.3+grainy)+.34*exp(-sq((hem-.0125)/.003))*(.2+grainy);
    rubbed=clamp(rubbed,0.,1.);
    // Blue denim fades to light blue, black denim to grey, and its seams are sewn in its own colour.
    float blue=smoothstep(.15,.45,1.-colour.r/max(1e-5,colour.b));
    vec3 pale=mix(vec3(.060,.058,.060)+1.2*colour,vec3(.235,.315,.43),blue);
    vec3 warp=mix(colour,pale,.82*rubbed)*(.72+.28*thread+.45*(slub-.5)+.16*(grainy-.5)+.30*(streak-.5));
    vec3 weft=mix(vec3(.030,.029,.030)+1.5*colour,vec3(.50,.49,.45),blue)*(.55+.25*rubbed);
    bool white=turn==0;
    if(bounce==0){
      colour=white?weft*(1.-.5*abs(f.x)):warp*(1.-.45*sq(2.*f.x));
      if(white)slope.y+=.75*2.*f.y;
      else{float t=(float(turn)-.5+(f.x+f.y)*.5)/3.;slope.x+=.62*2.*f.x;slope.y+=.38*(2.*t-1.);}
    }else colour=mix(warp,weft,.16);
    s.fabric=.16;
    vec2 lean=vec2(0);float t=0.,along=dot(q.xy,runHem);
    t=max(t,stitch(hem-.0118,along,.00062,.0034,lean,upHem,runHem));
    float run=dot(q.xy,runSeam);
    for(int k=0;k<2;k++)t=max(t,stitch(seam-(.0016+.0058*float(k)),run+.0013*float(k),.00060,.0034,lean,upSeam,runSeam));
    if(z0.w>.5)t=max(t,stitch(hem-.0022,along,.00060,.0034,lean,upHem,runHem));
    slope=mix(slope,lean,t);colour=mix(colour,mix(vec3(.045,.042,.040),vec3(.44,.215,.075),blue)*(.8+.4*grainy),t);
    // Seams and hems of denim rope and pucker.
    float near_=exp(-sq(seam/.007)),low=exp(-sq((hem-.006)/.006));
    slope+=runSeam*(.20*near_*sin(run*TAU/.0092+5.*slow))-upSeam*(.45*exp(-sq(seam/.0011)));
    slope+=(runHem*.9+upHem*.5)*(.24*low*sin((along+.7*hem)*TAU/.0105+4.*slow));
    colour*=1.-.35*exp(-sq(seam/.00045));
  }else if(kind==4){
    // Smooth leather: fine grain, and a stitched line.
    vec2 cell=bounce==0?nearestTwo(q*vec3(1)/.00125,64u):vec2(.5,.8);
    float line=(z1.x-.5)*.02,skin=exp(-(cell.y-cell.x)*6.);
    colour*=(1.-.10*skin)*(.965+.07*softNoise(q*55.,65u));
    s.alpha=sq(mix(obj.surface.a,.62,.35*skin));
    if(wear>0.){
      // Where leather is rubbed it loses its dark finish: softly on what looks up, more along every
      // edge, in creases and fine scratches. Polish stays there, so it does not get dull like cloth.
      float broad=.5*softNoise(q*vec3(13.,11.,16.),81u)+.3*softNoise(q*41.,85u)+.2*softNoise(q*120.,86u);
      float crease=softNoise(vec3(q.x*55.+q.z*30.,q.y*230.,q.z*45.),83u),scratch=softNoise(vec3(q.x*1500.+q.y*300.,q.y*150.,q.z*170.),84u),grain=softNoise(q*520.,82u);
      float up=clamp(.35+.65*s.n.y,0.,1.),edge_=exp(-sq(line/.0026));
      float bare=wear*clamp(.85*smoothstep(.30,.75,broad)*up+.55*edge_*(.5+broad)+.45*smoothstep(.66,.88,crease)*broad+.55*smoothstep(.80,.95,scratch)*(.3+up),0.,1.);
      colour=mix(colour*(.80+.40*broad),colour*1.9+vec3(.030,.023,.018),.62*bare)*(.90+.20*grain);
      s.alpha=sq(mix(obj.surface.a*.86,obj.surface.a*1.2,bare));
    }
    if(abs(line)<.0009){float t=fract(dot(q,vec3(310.,0.,310.)));colour*=t<.72?1.02:.55;}
    colour*=1.-.45*exp(-sq((abs(line)-.0009)/.00025))*step(abs(line),.004);
  }else if(kind==7){
    // Felted wool: the weave hides under matted hair. Small loose curls, threads of two
    // dyes, and hair that stands off and catches the light at the rim.
    const float e=.00022;
    float a0=softNoise(vec3(q.xy*820.,7.),71u),b0=softNoise(vec3(q.xy*330.,8.),72u),c0=softNoise(vec3(q.x*2600.,q.y*1500.,9.),73u);
    if(bounce==0){
      float ax=softNoise(vec3((q.xy+vec2(e,0))*820.,7.),71u),ay=softNoise(vec3((q.xy+vec2(0,e))*820.,7.),71u);
      float bx=softNoise(vec3((q.xy+vec2(e,0))*330.,8.),72u),by=softNoise(vec3((q.xy+vec2(0,e))*330.,8.),72u);
      slope-=vec2(ax-a0,ay-a0)/e*.00085+vec2(bx-b0,by-b0)/e*.0015;
    }
    colour*=.50+.62*a0+.42*b0+.30*(slow-.5);
    colour+=vec3(.030,.033,.046)*smoothstep(.70,.95,c0);
    if(wear>0.){
      // Curled wool: small loops side by side, light on top and dark between them, pulled out of line.
      vec2 at_=q.xy/.0040+1.1*vec2(b0,softNoise(vec3(q.xy*330.,18.),74u));
      vec2 loop=nearestTwo(vec3(at_,.5),75u),next=bounce==0?vec2(nearestTwo(vec3(at_+vec2(.08,0),.5),75u).x,nearestTwo(vec3(at_+vec2(0,.08),.5),75u).x)-loop.x:vec2(0);
      float top=1.-smoothstep(.12,.72,loop.x),own=r01(hash(uint(int(floor(at_.x))*92821+int(floor(at_.y))*68917)));
      colour=mix(colour,obj.surface.rgb*(.16+1.45*top+.45*(a0-.5)+.25*(slow-.5))*mix(.62,1.35,own)*(own>.84?1.7:1.),wear);
      colour+=wear*vec3(.050,.050,.060)*smoothstep(.80,.97,c0)*top;
      slope-=wear*next/.08*.9;
    }
    s.fabric=.75;
    float run=dot(q.xy,runSeam);
    slope-=upSeam*(.75*exp(-sq(seam/.0020)));colour*=1.-.40*exp(-sq(seam/.0008));
    slope+=runSeam*(.10*exp(-sq(seam/.008))*sin(run*TAU/.021+4.*slow));
  }else if(kind==5){
    colour*=.95+.10*softNoise(q*70.,66u);
  }else{
    float x=fract(dot(q,vec3(900.,700.,800.)))-.5,y=fract(dot(q,vec3(-800.,900.,700.)))-.5;
    colour*=.78+.5*max(abs(x),abs(y));s.fabric=.3;
  }
  s.diffuse=clamp(colour,vec3(.003),vec3(.92));
  if(bounce>0||!flat_||dot(slope,slope)<1e-10)return;
  vec3 n=s.n,t1=T-n*dot(T,n),t2=B-n*dot(B,n);
  float l1=length(t1),l2=length(t2);
  if(l1<1e-6||l2<1e-6)return;
  // Both sides of the cloth show the same threads.
  float side=dot(cross(T,B),n)<0.?1.:1.;
  vec3 turned=normalize(n-side*(t1*(slope.x/l1)+t2*(slope.y/l2))*.55);
  if(dot(turned,d)<-.002&&dot(turned,s.g)>.05)s.n=turned;
}

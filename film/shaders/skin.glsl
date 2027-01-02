// Skin. Light enters, wanders between the cells and comes out somewhere else,
// so skin glows softly where it is thin. The walk follows Chiang, Kutz and
// Burley, "Practical and controllable subsurface scattering for production
// path tracing", 2016. Colour comes from melanin and blood. Written from the
// papers; the numbers are measured ones.

// Chance-driven numbers for the long walk, after the even ones are used up.
uint walkSeed;
float walk(){walkSeed=hash(walkSeed+0x9e3779b9u);return r01(walkSeed);}
// Colour of skin, as light lost: bare skin, melanin, extra blood.
vec3 skinLoss(float melanin,float blood){
  return vec3(.216,.736,1.029)+melanin*vec3(1.148,1.289,1.347)+blood*vec3(.05,.28,.20);
}
vec3 cellPoint(ivec3 c,uint salt){
  uint h=hash(uint(c.x)*73856093u^uint(c.y)*19349663u^uint(c.z)*83492791u^salt);
  return vec3(r01(h),r01(h+1u),r01(h+2u));
}
// Distance to the nearest two points of an uneven grid, in cells.
vec2 nearestTwo(vec3 p,uint salt){
  ivec3 base=ivec3(floor(p));vec2 best=vec2(9);
  for(int k=0;k<27;k++){
    ivec3 c=base+ivec3(k%3,(k/3)%3,k/9)-1;
    vec3 away=vec3(c)+.15+.7*cellPoint(c,salt)-p;
    float d=dot(away,away);
    if(d<best.x)best=vec2(d,best.x);else best.y=min(best.y,d);
  }
  return sqrt(best);
}
// Freckles: small ones in great number, a few large ones, each as strong as it likes.
// A cell asks its neighbours too, so that no freckle ends at the edge of its cell.
float freckles(vec3 p,float much,float rough){
  ivec3 base=ivec3(floor(p));float sum=0.;
  for(int k=0;k<27;k++){
    ivec3 c=base+ivec3(k%3,(k/3)%3,k/9)-1;
    uint h=hash(uint(c.x)*92821u^uint(c.y)*68917u^uint(c.z)*28657u);
    if(r01(h)>much)continue;
    float a=r01(hash(h^71u)),b=r01(hash(h^193u)),size=mix(.13,.42,a*a*a);
    float far=length(vec3(c)+.15+.7*cellPoint(c,26u)-p)+.10*rough;
    sum+=mix(.35,1.,b)*(1.-smoothstep(.35*size,size,far));
  }
  return min(sum,1.3);
}
float softNoise(vec3 p,uint salt){
  vec3 i=floor(p),f=p-i;f=f*f*(3.-2.*f);
  float sum=0.;
  for(int k=0;k<8;k++){
    vec3 c=vec3(k&1,(k>>1)&1,k>>2);
    vec3 w=mix(1.-f,f,c);
    sum+=w.x*w.y*w.z*r01(hash(uint(int(i.x+c.x))*73856093u^uint(int(i.y+c.y))*19349663u^uint(int(i.z+c.z))*83492791u^salt));
  }
  return sum;
}
// On an arm, where socket and beard are both full: limb 1, and how much it folds.
struct Zones { float lips,flush,oily,socket,scalp,beard,brow,wet,limb,fold; };
// Height of the skin in metres, at a place on the resting body. Loops instead
// of repeated calls: a driver copies a function to every place that calls it.
float skinHeight(vec3 q,Zones z){
  // Broad waves, then creases that cross each other and leave small islands
  // between them, then pores: widest on the nose and the cheeks beside it.
  const vec3 waves[3]=vec3[3](vec3(170),vec3(420),vec3(1150,130,420));
  const float cells[3]=float[3](.00062,.00027,.00125);
  float h=0.,wide=mix(.000045,.000085,z.oily)/.00125;
  // Lines of the skin wander, and they are deep here and hardly there. Without that they look like scales.
  vec3 bent=q+.00042*(vec3(softNoise(q*1500.,61u),softNoise(q*1500.,62u),softNoise(q*1500.,63u))-.5);
  float here=mix(.45,1.,smoothstep(.30,.75,softNoise(q*310.,64u)));
  for(int k=0;k<3;k++){
    float n=softNoise(q*waves[k],3u+uint(k));
    h+=k==0?.00004*n:k==1?.000025*n:-z.lips*.00006*pow(1.-abs(2.*n-1.),3.);
    vec2 a=nearestTwo((k==0?bent*vec3(.72,1.25,1.):q)/cells[k],11u+uint(k));
    h-=k==0?(1.-.75*z.lips)*.000025*here*exp(-(a.y-a.x)*8.)
      :k==1?(1.-.75*z.lips)*.000010*exp(-(a.y-a.x)*6.)
      :(1.-z.lips)*mix(.000018,.000065,z.oily)*exp(-sq(a.x/wide)*.5);
  }
  if(z.limb>.5){
    // The back of a hand has a net of deeper lines, and loose skin over each knuckle.
    vec2 a=nearestTwo(q/mix(.0013,.0019,z.fold),17u),b=nearestTwo(q*vec3(1.,.42,1.)/.0021,18u);
    h-=.000034*(1.+.6*z.fold)*exp(-(a.y-a.x)*8.)+z.fold*.00016*exp(-(b.y-b.x)*7.);
  }
  return h;
}
// The skin without its relief, at the place last asked for.
vec3 evenSkin=vec3(0);
// Everything the light needs to know about a place on the skin.
void skinSurface(Inst obj,Vtx a,Vtx b,Vtx c,uvec3 i,vec2 uv,mat3 m,vec3 d,int bounce,inout Surface s){
  U32Buf tab=U32Buf(obj.att);
  vec3 w=vec3(1.-uv.x-uv.y,uv);
  uint flags=tab.d[14];
  s.flesh=max(.05,obj.finish.y);
  s.f0=vec3(.028);s.law=CLEAR;
  s.alpha=sq(obj.surface.a);
  s.coat=obj.finish.x;s.coatR=.075;s.coatF0=.028;
  if((flags&1u)!=0u){
    // A painted model keeps its own colours.
    vec2 st=vec2(0);
    for(int k=0;k<3;k++)st+=w[k]*vec2(uintBitsToFloat(tab.d[tab.d[1]+i[k]*2u]),uintBitsToFloat(tab.d[tab.d[1]+i[k]*2u+1u]));
    s.diffuse=srgbToLin(sampleRgbaBilinear(tab,tab.d[2],tab.d[3],tab.d[4],st).rgb);
    return;
  }
  vec3 q=vec3(0),r[3];vec4 z0=vec4(0),z1=vec4(0);
  for(int k=0;k<3;k++){
    uint at=tab.d[15]+i[k]*5u;
    r[k]=vec3(uintBitsToFloat(tab.d[at]),uintBitsToFloat(tab.d[at+1u]),uintBitsToFloat(tab.d[at+2u]));
    q+=w[k]*r[k];
    z0+=w[k]*unpackUnorm4x8(tab.d[at+3u]);z1+=w[k]*unpackUnorm4x8(tab.d[at+4u]);
  }
  Zones z=Zones(z0.x,z0.y,z0.z,z0.w,z1.x,z1.y,z1.z,z1.w,0.,0.);
  float nail=smoothstep(.35,.65,z.brow*z.wet),edge=nail*smoothstep(.35,.65,z.scalp);z.wet*=1.-nail;
  float vein=0.;
  if(min(z.socket,z.beard)>.5){vein=z.lips*(1.-nail);z.limb=1.;z.fold=z.scalp*(1.-nail);z.lips=z.socket=z.beard=z.scalp=0.;}
  // No skin has one colour. Blood gathers in patches, melanin in freckles.
  const float sizes[5]=float[5](55.,160.,520.,38.,900.);
  float tone[5];
  for(int k=0;k<5;k++)tone[k]=softNoise(q*sizes[k],21u+uint(k));
  float patches=tone[0]+.6*tone[1]+.35*tone[2]-.975;
  float melanin=obj.surface.x*(1.+.22*(tone[3]-.5)+.16*(tone[4]-.5));
  float blood=obj.surface.y+.9*z.flush*(1.+patches)+.55*patches;
  // Each pore lies in its own small shadow, and oil in it is darker than the skin.
  float pore=exp(-sq(nearestTwo(q/.00125,13u).x/mix(.085,.12,z.oily)));
  float spotted=0.,fine=.24*(tone[4]-.5)+.20*mix(.45,1.,z.oily)*(pore-.06),warm=.16*(tone[2]-.5);
  if(obj.surface.z>0.){
    // The sun makes them: many on the nose and the cheeks, few anywhere else.
    float sun=clamp(.10+1.1*z.flush,0.,1.)*(1.-z.lips)*(1.-z.wet);
    float spots=.50*freckles(q/.0031,min(.9,1.5*obj.surface.z*sun),tone[4]+tone[2]-1.)*(.45+.55*sun);
    melanin+=spots;
    // Traced colours hold the large marks of this person. The many small ones are finer than a picture.
    spotted=.62*freckles(q/.0019+7.,min(.9,1.5*obj.surface.z*clamp(.18+1.1*z.flush+.45*z.oily,0.,1.)),tone[4]+tone[2]-1.)*(.35+.65*sun);
  }
  vec3 loss=skinLoss(melanin,blood)+z.socket*vec3(.08,.12,.05);
  loss=mix(loss,vec3(.70,1.52,1.58)+obj.surface.x*vec3(.55,.5,.45)+.25*patches*vec3(.05,.28,.2)+max(0.,z.flush-.5)*vec3(.30,2.1,1.55),z.lips);
  loss=mix(loss,vec3(.62,1.24,1.20),.8*z.wet);
  // Where little light gets in: nostrils, and between the roots of the lashes.
  float shade=z.scalp*clamp(2.4*z.wet,0.,1.);
  if(z.beard*obj.tint>.02){
    // Shaved hair shows through as a grey shadow, and close up as dark points.
    float point=1.-smoothstep(.10,.30,nearestTwo(q/.00115,28u).x);
    loss+=z.beard*obj.tint*(vec3(.15,.085,.03)*(1.+.5*patches)+.42*point);
  }
  // Blood in a vein takes red light away. Little blue light ever gets that deep, so the
  // place looks bluish (Kienle and others, "Why do veins appear blue?", 1996).
  // A deep one hardly lifts the skin and still shows its colour.
  loss+=pow(vein,.6)*vec3(.30,.14,.035)*exp(-1.4*melanin);
  // Stretched or folded skin over a knuckle is a little redder and darker.
  loss+=z.fold*vec3(.03,.09,.08);
  loss=mix(loss,mix(vec3(.17,.56,.60),vec3(.16,.24,.36),edge),nail);
  s.diffuse=exp(-loss);
  if((flags&32u)!=0u){
    // The person's own colours, traced from pictures, as a map around the head.
    vec2 st=vec2(atan(q.x,q.z-uintBitsToFloat(tab.d[5]))/uintBitsToFloat(tab.d[8])*.5+.5,1.-(q.y-uintBitsToFloat(tab.d[6]))/uintBitsToFloat(tab.d[7]));
    if(st.x>.001&&st.x<.999&&st.y>.001&&st.y<.999){
      vec4 own=sampleRgbaBilinear(tab,tab.d[11],tab.d[12],tab.d[13],st);
      vec3 small=exp(-(1.-z.lips)*(fine*vec3(.95,1.25,1.35)+spotted*vec3(.55,1.15,1.45)+warm*vec3(.05,.28,.20)));
      s.diffuse=mix(s.diffuse,srgbToLin(own.rgb)*small,own.a*(1.-z.wet));
    }
  }
  s.diffuse*=exp(-shade*vec3(2.3,2.6,2.5));s.flesh=max(.05,s.flesh*(1.-.95*shade));
  // Oil makes the middle of the face shine, water the rims of the eyes.
  s.coat=clamp(obj.finish.x*(.55+.9*z.oily)+.35*z.lips*obj.finish.x+z.wet,0.,1.)*(1.-.85*shade);
  s.coatR=mix(mix(.10,.065,z.oily),.0036,z.wet);
  s.alpha=mix(s.alpha,sq(.36),.6*z.lips);
  s.coat=mix(s.coat,.75,nail);s.coatR=mix(s.coatR,.022,nail);
  evenSkin=s.n;
  if(bounce>0)return;
  // Lean the surface with its relief, found from three nearby heights.
  vec3 e1=r[1]-r[0],e2=r[2]-r[0],up=cross(e1,e2);
  float area=length(up);
  if(area<1e-12)return;
  up/=area;
  const float step_=.000018;
  vec3 u=normalize(e1),v=cross(up,u);
  float h[3];
  for(int k=0;k<3;k++)h[k]=skinHeight(q+(k==1?u:k==2?v:vec3(0))*step_,z);
  float gu=(h[1]-h[0])/step_*(1.-.9*nail),gv=(h[2]-h[0])/step_*(1.-.9*nail);
  // The slope along both edges, carried to where those edges are now.
  float s1=gu*dot(e1,u)+gv*dot(e1,v),s2=gu*dot(e2,u)+gv*dot(e2,v);
  vec3 f1=m*(b.p-a.p),f2=m*(c.p-a.p),n=s.g;
  float size=length(f1)/max(1e-9,length(e1));
  vec3 slope=size*(s1*cross(f2,n)+s2*cross(n,f1))/dot(n,cross(f1,f2));
  slope-=s.n*dot(slope,s.n);
  vec3 turned=normalize(s.n-slope*(1.-.8*z.wet));
  if(dot(turned,d)<-.002&&dot(turned,s.g)>.2)s.n=turned;
}
// How far light gets before it meets something, in metres: red goes furthest.
const vec3 SKIN_REACH=vec3(.00071,.000243,.000167);
// From the place where light enters to the place where it leaves. False when
// it is lost inside.
bool wander(vec3 colour,float deep,vec2 first,inout vec3 T,inout Surface s){
  vec3 A=clamp(colour,vec3(.002),vec3(.985));
  vec3 albedo=1.-exp(A*(-5.09406+A*(2.61188-A*4.31805))),dense=1./(SKIN_REACH*deep);
  vec3 W=vec3(1),p=s.p-s.g*.00001;
  float turn=TAU*first.x;
  vec3 d=basis(-s.n,vec3(vec2(cos(turn),sin(turn))*sqrt(first.y),sqrt(1.-first.y)));
  if(dot(d,s.g)>-.001)d-=(dot(d,s.g)+.001)*s.g;
  for(int k=0;k<256;k++){
    // Walk as far as one colour would, and weigh the others by their chance.
    vec3 pick=W*albedo+1e-6;pick/=pick.x+pick.y+pick.z;
    float u=walk();
    float reach=-log(max(1e-7,1.-walk()))/(u<pick.x?dense.x:u<pick.x+pick.y?dense.y:dense.z);
    rayQueryEXT q;
    rayQueryInitializeEXT(q,scene,gl_RayFlagsOpaqueEXT,0x04,p,.0000005,d,reach);
    while(rayQueryProceedEXT(q)){}
    if(rayQueryGetIntersectionTypeEXT(q,true)!=gl_RayQueryCommittedIntersectionNoneEXT){
      float t=rayQueryGetIntersectionTEXT(q,true);
      vec3 left=exp(-dense*t);
      T*=W*left/dot(pick,left);
      Inst obj=inst[rayQueryGetIntersectionInstanceCustomIndexEXT(q,true)];
      int j=rayQueryGetIntersectionPrimitiveIndexEXT(q,true)*3;
      VBuf verts=VBuf(obj.vtx);IBuf ix=IBuf(obj.idx);
      Vtx a=verts.v[ix.i[j]],b=verts.v[ix.i[j+1]],c=verts.v[ix.i[j+2]];
      vec2 uv=rayQueryGetIntersectionBarycentricsEXT(q,true);
      mat3 m=mat3(rayQueryGetIntersectionObjectToWorldEXT(q,true));
      s.p=p+d*t;
      s.g=normalize(m*cross(b.p-a.p,c.p-a.p));
      if(dot(s.g,d)<0.)s.g=-s.g;
      s.n=normalize(m*(unpackN(a.n)*(1.-uv.x-uv.y)+unpackN(b.n)*uv.x+unpackN(c.n)*uv.y));
      if(dot(s.n,s.g)<0.)s.n=-s.n;
      return true;
    }
    vec3 left=dense*exp(-dense*reach);
    W*=albedo*left/dot(pick,left);
    p+=d*reach;
    float z=1.-2.*walk(),a=TAU*walk(),r=sqrt(max(0.,1.-z*z));
    d=vec3(r*cos(a),r*sin(a),z);
    if(k>6){
      float stay=clamp(peak(W),.05,1.);
      if(walk()>stay)return false;
      W/=stay;
    }
  }
  return false;
}
// An eye: a white ball with a clear dome, and the iris behind the dome. Places
// are measured from the middle of the ball, in metres. It looks along z.
const float EYE_BALL=.012,EYE_RIM=.00585,EYE_DOME=.0078,IRIS_AT=.0098,IRIS_WIDE=.0059;
void eyeSurface(Inst obj,Vtx a,Vtx b,Vtx c,uvec3 i,vec2 uv,mat3 m,vec3 d,inout Surface s){
  U32Buf tab=U32Buf(obj.att);
  vec3 w=vec3(1.-uv.x-uv.y,uv),q=vec3(0),r[3];
  for(int k=0;k<3;k++){
    uint at=tab.d[15]+i[k]*5u;
    r[k]=vec3(uintBitsToFloat(tab.d[at]),uintBitsToFloat(tab.d[at+1u]),uintBitsToFloat(tab.d[at+2u]));
    q+=w[k]*r[k];
  }
  if(obj.surface.a<0.){
    // A painted eye: dark above, light below, a ring, a pupil and two lights that never move.
    vec2 p=q.xy/EYE_RIM;float from=length(p*vec2(1.,.94));vec3 base=obj.surface.rgb;
    vec3 white=vec3(.90,.90,.93)*mix(1.,.62,smoothstep(.10,1.05,p.y)),iris=mix(base*.30,min(vec3(.9),base*3.0+.03),1.-smoothstep(-.95,.55,p.y));
    iris=mix(iris,min(vec3(.95),base*4.2+.07),smoothstep(.62,.78,from)*(1.-smoothstep(.80,.90,from))*(1.-smoothstep(-.5,.1,p.y))*.8);
    iris=mix(iris,base*.10,smoothstep(.86,.92,from));iris=mix(iris,base*.045,1.-smoothstep(.34,.40,length(p*vec2(1.05,.86))));
    vec3 body=q.z>0.?mix(iris,white,smoothstep(.985,1.03,from)):white;
    if(q.z>0.){body=mix(body,vec3(.95),1.-smoothstep(.235,.27,length((p-vec2(-.36,.40))*vec2(1.,.82))));body=mix(body,vec3(.90),1.-smoothstep(.10,.13,length(p-vec2(.38,-.42))));}
    s.diffuse=body;s.law=CLEAR;s.f0=vec3(.0);s.alpha=.5;s.coat=0.;s.flesh=-1.;s.axis=s.n;return;
  }
  // The turn from the eye as it is now to the eye at rest.
  mat3 still,now;
  still[0]=normalize(r[1]-r[0]);still[2]=normalize(cross(still[0],r[2]-r[0]));still[1]=cross(still[2],still[0]);
  now[0]=normalize(m*(b.p-a.p));now[2]=normalize(cross(now[0],m*(c.p-a.p)));now[1]=cross(now[2],now[0]);
  mat3 back=now*transpose(still);
  float far=length(q.xy),dome=q.z>0.?1.-smoothstep(.0051,.0061,far):0.;
  float middle=sqrt(EYE_BALL*EYE_BALL-EYE_RIM*EYE_RIM)-sqrt(EYE_DOME*EYE_DOME-EYE_RIM*EYE_RIM);
  vec3 n=s.n*back;
  if(dome>0.)n=normalize(mix(n,normalize(q-vec3(0,0,middle)),dome));
  s.n=back*n;
  s.law=CLEAR;s.f0=vec3(.022);s.alpha=.0012;s.coat=0.;s.flesh=-1.;
  // White of the eye: faintly yellow, pinker and with fine veins to the sides.
  float side=smoothstep(.0055,.0115,abs(q.x)+.25*abs(q.y));
  float vein=0.;
  vec3 wave=vec3(softNoise(q*420.,31u),softNoise(q*420.,32u),softNoise(q*420.,33u))-.5;
  for(int k=0;k<2;k++){
    float x=softNoise((q+wave*.0016)*vec3(260,620,500)*(1.+.9*float(k)),34u+uint(k));
    vein+=(k==0?.6:.4)*pow(1.-abs(2.*x-1.),k==0?22.:14.);
  }
  // Less white than one thinks: about half of the light comes back, or the eyes stare.
  vec3 white=mix(vec3(.54,.505,.475),vec3(.50,.36,.32),.55*side);
  white*=1.-vec3(.10,.46,.44)*vein*(.25+.75*side);
  vec3 body=white,inner=n;
  if(dome>0.){
    // What lies behind the dome is seen along a bent way.
    vec3 into=refract(d*back,n,1./1.336);
    float t=(IRIS_AT-q.z)/min(into.z,-.05);
    vec2 p=q.xy+into.xy*max(0.,t);
    float from=length(p),hole=obj.surface.a,x=(from-hole)/(IRIS_WIDE-hole);
    vec2 turn=p/max(from,1e-6);
    // Fibres run from the pupil outward, in layers.
    float bend=.16*(softNoise(vec3(turn*3.,x*3.),41u)-.5);
    vec2 bent=vec2(turn.x-bend*turn.y,turn.y+bend*turn.x);
    const float many[4]=float[4](5.,13.,31.,64.);
    float fibre=0.,ridge=0.;
    for(int k=0;k<4;k++){
      float f=softNoise(vec3(bent*many[k],x*(1.4+1.3*float(k))),42u+uint(k));
      fibre+=f*(k==0?.25:k==1?.30:k==2?.27:.18);
      if(k==2)ridge=pow(1.-abs(2.*f-1.),3.);
    }
    float ring=.30+.07*(softNoise(vec3(turn*4.,2.),47u)-.5);
    float crypt=(1.-smoothstep(.12,.34,nearestTwo(vec3(bent*7.,x*3.2),48u).x))*smoothstep(ring-.04,ring+.05,x)*(1.-smoothstep(.6,.85,x));
    vec3 iris=obj.surface.rgb*(.30+1.15*fibre+.45*ridge*(1.-smoothstep(.5,.95,x)));
    iris=mix(iris,iris*vec3(1.55,1.02,.55),.75*(1.-smoothstep(ring-.10,ring+.16,x)));
    iris*=1.+.35*exp(-sq((x-ring)/.05));
    iris*=1.-.55*crypt;
    iris*=mix(1.,.34,smoothstep(.72,.92,x))*mix(1.,.42,smoothstep(.84,.94,x))*smoothstep(-.02,.06,x);
    iris=mix(iris,white*.8,smoothstep(.97,1.06,x));
    body=mix(white,iris,1.-smoothstep(.0057,.0063,far));
    // The bowl of the iris catches light on the side across from the lamp.
    inner=normalize(mix(n,vec3(-.62*p/IRIS_WIDE+.20*(ridge-.4)*vec2(-turn.y,turn.x),1),dome));
  }
  s.diffuse=max(body,vec3(.0005));
  s.axis=back*inner;
}

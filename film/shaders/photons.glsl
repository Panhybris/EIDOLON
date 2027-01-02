// Light sent out from the lamps. A ray that starts at the eye almost never
// finds a lamp through a glass ball, so light is also followed the other way:
// out of the lamp, through glass, and down where it lands. The eye's rays then
// count the light that landed around each spot (Jensen, 1996).
// Only light that went through or off glass is kept. All other light is
// already found by aiming at the lamps, so nothing is counted twice.
struct Photon { vec3 p; uint n; uint power,way,next,pad; };
struct Shots { uvec2 heads,photons,chance; vec3 pad; float cell,spread; int nTargets; vec4 target[64]; };
layout(buffer_reference, scalar) readonly buffer SBuf { Shots s; };
layout(buffer_reference, scalar) buffer HBuf { uint v[]; };
layout(buffer_reference, scalar) buffer QBuf { Photon v[]; };
const uint BUCKETS=1u<<20;
uint bucket(ivec3 q){ return hash(uint(q.x)*73856093u^uint(q.y)*19349663u^uint(q.z)*83492791u)&(BUCKETS-1u); }
uint packWay(vec3 n){
  vec2 p=n.xz/(abs(n.x)+abs(n.y)+abs(n.z));
  if(n.y<0.)p=(1.-abs(p.yx))*vec2(p.x<0.?-1.:1.,p.y<0.?-1.:1.);
  uvec2 e=uvec2(clamp(p*.5+.5,0.,1.)*65535.+.5);return e.x|e.y<<16;
}
// Three colours with one shared exponent, 9 bits each.
uint packPower(vec3 c){
  float m=peak(c);if(!(m>1e-12))return 0u;
  int e=clamp((int(floor(log2(m)))+42)/2,0,31);uvec3 u=uvec3(min(c*exp2(float(49-2*e))+.5,511.));
  return u.x|u.y<<9|u.z<<18|uint(e)<<27;
}
#ifdef PHOTONS
// Films with chosen lamps remember which lamp a ray came from.
#ifdef LIGHTS
#define LAMP(j) uint(j)
#else
#define LAMP(j) 0u
#endif
// How likely one lamp sends its ray along `d`, over all glass it can aim at.
// Every target is a ball around the glass. Directions fill its cone evenly.
float aimChance(Shots shots,vec3 from,float wider,vec3 d,int j){
  FBuf chance=FBuf(shots.chance);float sum=0.;
  for(int i=0;i<shots.nTargets;i++){
    int at=j*shots.nTargets+i;float own=chance.f[at]-(at>0?chance.f[at-1]:0.);
    if(own<=0.)continue;
    vec3 to=shots.target[i].xyz-from;float far=length(to),R=shots.target[i].w+wider;
    if(far<=R*1.001){sum+=own/(4.*PI);continue;}
    // 1 - cos, kept exact for the sun, whose cone is very thin.
    float s2=sq(R/far),cone=s2/(1.+sqrt(1.-s2));
    vec3 off=cross(d,to/far);
    if(dot(d,to)>0.&&dot(off,off)<=s2*1.000001)sum+=own/(TAU*cone);
  }
  return sum;
}
// The same question for the sun: how many of its rays cross one square metre.
// The sun is far wider than the glass. Aiming at a ball as wide as the sun
// would miss nearly every time, so a ray runs from a spot on the sun's face to
// a spot on the glass. All numbers stay near the glass, where they are exact.
float sunChance(Shots shots,vec3 o,vec3 d,int j){
  FBuf chance=FBuf(shots.chance);float sum=0.;
  for(int i=0;i<shots.nTargets;i++){
    int at=j*shots.nTargets+i;float own=chance.f[at]-(at>0?chance.f[at-1]:0.);
    if(own<=0.)continue;
    vec3 off=cross(d,shots.target[i].xyz-o);float R2=sq(shots.target[i].w);
    if(dot(off,off)<=R2*1.0001)sum+=own/(PI*R2);
  }
  return sum;
}
void shoot(){
  uint index=gl_GlobalInvocationID.y*2048u+gl_GlobalInvocationID.x;
  if(index>=uint(total))return;
  sampleID=index;pixel=hash(uint(s0)*7919u+uint(F.seed)*104729u+17u);
  Shots shots=SBuf(F.shots).s;FBuf chance=FBuf(shots.chance);
  int lo=0,hi=F.nLamps*shots.nTargets-1;float x=sequence(0u).x;
  while(lo<hi){int mid=(lo+hi)>>1;if(chance.f[mid]>x)hi=mid;else lo=mid+1;}
  int j=lo/shots.nTargets;vec4 target=shots.target[lo%shots.nTargets];
  Lamp lamp=lamps[j];vec2 u=sequence(1u),spot=sequence(2u);
  vec3 o=lamp.p,T=lamp.c;float wider=lamp.r;
  vec3 facing=vec3(0);
  if(lamp.spare==1.){
    Lamp edges=lamps[j+AXES];o+=edges.p*(spot.x-.5)+edges.c*(spot.y-.5);
    T*=softEdge(spot-.5);facing=normalize(cross(edges.p,edges.c));wider=0.;
  }
  vec3 to=target.xyz-o,d;float far=length(to),R=target.w+wider;
  if(lamp.spare==3.){
    vec3 in_=to/far;float a=TAU*spot.y,b=TAU*u.y;
    vec3 from=basis(in_,vec3(cos(a),sin(a),0.))*(lamp.r*sqrt(spot.x));
    vec3 near=basis(in_,vec3(cos(b),sin(b),0.))*(target.w*sqrt(u.x));
    d=normalize(to+near-from);o=target.xyz+near-d*(target.w+min(200.,.5*far));
    float p=sunChance(shots,near+target.xyz,d,j);
    if(!(p>0.))return;
    T/=far*far*p*float(total);
  }else{
  if(far<=R*1.001){float z=1.-2.*u.x,a=TAU*u.y,s=sqrt(max(0.,1.-z*z));d=vec3(s*cos(a),s*sin(a),z);}
  else{
    float s2=sq(R/far),k=u.x*s2/(1.+sqrt(1.-s2)),s=sqrt(k*(2.-k)),a=TAU*u.y;
    d=normalize(basis(to/far,vec3(s*cos(a),s*sin(a),1.-k)));
  }
  float p=aimChance(shots,o,wider,d,j);
  if(!(p>0.))return;
  if(lamp.spare==1.)T*=abs(dot(d,facing));
  else{
#ifdef LIGHTS
    if(lamp.spare==4.)T*=coneShare(lamps[j+AXES],d);
#endif
    if(lamp.spare==2.){T*=beamShare(lamps[j+AXES],d);o+=d*lamp.r;}
    else{float a=TAU*spot.y;o+=basis(d,vec3(cos(a),sin(a),0.))*(lamp.r*sqrt(spot.x));}
  }
  T/=p*float(total);
  if(peak(T)<=0.)return;
  // Far lamps: start just before the glass, where numbers are still exact.
  float skip=far-R-1.;
  if(skip>200.)o+=d*skip;
  }
  float medium=1.,wave=0.;vec3 extinction=vec3(0);
  for(int k=0;k<32;k++){
    Surface s;
    if(!intersect(o,d,1,-1.,s))return;
#ifdef LIGHTS
    T*=darkness(o,d,s.t)*(medium<=1.?fogLeft(o,d,s.t):1.);
#endif
    if(F.dust!=uvec2(0)&&medium<=1.&&dustHit(o,d,s.t,hash(pixel^hash(index*32u+uint(k))))>=0.)return;
    if(medium>1.)T*=exp(-s.t*extinction);
    vec3 v=-d;
    if(s.eta<=0.){
      if(k==0||peak(T)<=0.)return;
      ivec3 q=ivec3(floor(s.p/shots.cell));uint b=bucket(q);
      HBuf heads=HBuf(shots.heads);
      uint next=atomicExchange(heads.v[2u*b],index+1u);atomicAdd(heads.v[2u*b+1u],1u);
      QBuf(shots.photons).v[index]=Photon(s.p,packWay(s.g),packPower(T),packWay(v),next,LAMP(j));
      return;
    }
    float nv=max(.0001,sat(dot(s.n,v)));
    float drift=s.abbe>0.?(s.eta-1.)/(s.abbe*1.909625e-6):0.;
    if(drift>0.&&wave>0.)s.eta+=drift*(1./sq(wave)-1./sq(587.56));
    float next=medium>1.?1.:s.eta,ratio=medium/next,ct2=1.-ratio*ratio*max(0.,1.-nv*nv),ct=sqrt(max(0.,ct2));
    float rs=(medium*nv-next*ct)/(medium*nv+next*ct),rp=(next*nv-medium*ct)/(next*nv+medium*ct);
    uint h=hash(pixel^hash(index*64u+uint(k)*2654435761u+5u));
    if(ct2<=0.||(k==0?sequence(3u).x:r01(h))<.5*(rs*rs+rp*rp)){d=reflect(-v,s.n);o=s.p+s.g*.00032;}
    else{
      if(drift>0.&&wave==0.){
        vec2 c=sequence(4u);int i=0;while(i<33&&bandPick[i]<=c.x)i++;
        T*=band[i]/max(1e-6,bandPick[i]-(i>0?bandPick[i-1]:0.));
        wave=380.+10.*(float(i)+c.y);next=s.eta+drift*(1./sq(wave)-1./sq(587.56));ratio=medium/next;
      }
      d=refract(-v,s.n,ratio);o=s.p-s.g*.00032;
      medium=next;extinction=medium>1.?s.absorption:vec3(0);
    }
  }
}
#endif
vec3 unpackPower(uint e){ return e==0u?vec3(0):vec3(e&511u,e>>9&511u,e>>18&511u)*exp2(float(int(e>>27)*2-40-9)); }
// Light that glass has thrown on this spot, sent on towards v.
vec3 landed(Surface s,vec3 v,float nv,float travel){
  Shots shots=SBuf(F.shots).s;HBuf heads=HBuf(shots.heads);QBuf photons=QBuf(shots.photons);
  // Look no wider than about a pixel and a half, so the light stays sharp.
  float r=clamp(travel*shots.spread,.0003,.5*shots.cell),r2=r*r;
  ivec3 base=ivec3(floor(s.p/shots.cell-.5));vec3 total_=vec3(0);
  vec2 back=bounceAt(nv,s.alpha);vec3 kept=keptBy(s,nv,back);float coat=coatShare(s,nv);
  for(int k=0;k<8;k++){
    ivec3 q=base+ivec3(k&1,k>>1&1,k>>2);
    vec3 far=max(max(vec3(q)*shots.cell-s.p,s.p-vec3(q+1)*shots.cell),0.);
    if(dot(far,far)>=r2)continue;
    uint b=bucket(q),at=heads.v[2u*b],count=heads.v[2u*b+1u],seen=0u;vec3 sum=vec3(0);
    // A crowded spot is judged by 48 of its rays, drawn by chance.
    for(;at!=0u&&seen<48u;seen++){
      Photon f=photons.v[at-1u];at=f.next;
#ifdef LIGHTS
      if(!falls(int(f.pad),s.kin))continue;
#endif
      vec3 off=f.p-s.p;float d2=dot(off,off);
      if(d2>=r2||abs(dot(off,s.g))>.35*r||any(notEqual(ivec3(floor(f.p/shots.cell)),q)))continue;
      vec3 l=unpackN(f.way);float side=dot(unpackN(f.n),s.g),nl=dot(s.n,l);
      vec3 value;
      if(side>.7){
        nl=max(nl,.0001);
        value=(1.-kept)*entering(s.f0,nl,s.alpha)*s.diffuse*((1.-s.sheet)/PI);
        if(s.alpha>=.22){vec3 h=normalize(l+v);value+=reflectance(s,sat(dot(v,h)))*manyBounces(s.f0,back)*distribution(sq(s.alpha),sat(dot(s.n,h)),nv,nl);}
        value*=1.-coat;
      }else if(side<-.7&&s.sheet>0.)value=s.diffuse*(1.-s.f0)*(s.sheet/PI);
      else continue;
      sum+=value*unpackPower(f.power)*(1.-d2/r2);
    }
    if(seen>0u)total_+=sum*(float(count)/float(seen));
  }
  return total_*(2./(PI*r2));
}

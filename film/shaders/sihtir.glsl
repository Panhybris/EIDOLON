// SiHTIR: Source-inverted Hybrid Transport with Independent Residuals.
// Lamp light with true shadows for the live view, one shadow ray per pixel.
//
// 1. Source-inverted. Every lamp looks outward. Each picture it sends a few
//    thousand rays into the room and keeps the average distance they reach,
//    and how much that varies, on a small map of all directions.
// 2. Hybrid. A pixel asks those maps how visible each lamp is. That gives
//    the light of all lamps at once, without grain but slightly wrong.
// 3. Independent residuals. One real shadow ray checks one lamp, chosen where
//    the maps are least sure. The difference, divided by the chance of that
//    choice, is added. On average this removes the error of the maps, because
//    the ray is independent of them.
//
// Built from old, open ideas: asking a lamp what it sees (Williams, "Casting
// Curved Shadows on Curved Surfaces", 1978), and correcting a guess with an
// unbiased difference (control variates, Kahn and Marshall, 1953). The bound
// on visibility is Chebyshev's inequality. No reservoirs, and nothing is
// handed from pixel to pixel or carried from the last picture to the next
// except the maps of the lamps.
const int EYE=64;
vec2 fold(vec3 d){
  d/=abs(d.x)+abs(d.y)+abs(d.z);
  vec2 e=d.y>=0.?d.xz:(1.-abs(d.zx))*vec2(d.x>=0.?1.:-1.,d.z>=0.?1.:-1.);
  return e*.5+.5;
}
vec3 unfold(vec2 u){
  vec2 e=u*2.-1.;
  vec3 d=vec3(e.x,1.-abs(e.x)-abs(e.y),e.y);
  if(d.y<0.)d.xz=(1.-abs(d.zx))*vec2(d.x>=0.?1.:-1.,d.z>=0.?1.:-1.);
  return normalize(d);
}
// One ray outward from one lamp, for one cell of its map.
void lampLooks(int cell){
  int lamp=cell/(EYE*EYE),at=cell%(EYE*EYE);
  if(lamp>=min(F.nLamps,24))return;
  uint h=hash(uint(cell)*7411u+uint(F.frame)*92821u);
  vec3 d=unfold((vec2(at%EYE,at/EYE)+vec2(r01(h),r01(h+1u)))/float(EYE));
  float z=1.-2.*r01(h+2u),a=TAU*r01(h+3u),r=min(lamps[lamp].r,.25);
  rayQueryEXT q;
  rayQueryInitializeEXT(q,scene,gl_RayFlagsOpaqueEXT,127,lamps[lamp].p+r*vec3(sqrt(max(0.,1.-z*z))*vec2(cos(a),sin(a)),z).xzy,.001,d,60.);
  while(rayQueryProceedEXT(q)){}
  float t=rayQueryGetIntersectionTypeEXT(q,true)==gl_RayQueryCommittedIntersectionNoneEXT?60.:rayQueryGetIntersectionTEXT(q,true);
  // Start again when the lamp has moved. Otherwise keep a running average.
  ivec4 old=blocks[cell];
  vec4 m=intBitsToFloat(old);
  float place=dot(lamps[lamp].p,vec3(1.,17.3,291.7));
  float n=m.w==place?min(m.z+1.,24.):1.;
  if(!(n>1.))m=vec4(0);
  m.xy=mix(m.xy,vec2(t,t*t),1./n);
  blocks[cell]=floatBitsToInt(vec4(m.xy,n,place));
}
// How visible a lamp should be from p, from the lamp's own map.
float lampSees(int lamp,vec3 p,vec3 n){
  vec3 v=p+n*.03-lamps[lamp].p;float far=length(v);
  vec2 u=fold(v/max(far,1e-4))*float(EYE)-.5,f=fract(u);
  ivec2 c=ivec2(floor(u));
  float sum=0.,mass=0.;
  for(int k=0;k<4;k++){
    ivec2 q=c+ivec2(k&1,k>>1);
    // Past an edge the map continues on the mirrored side.
    if(q.x<0||q.x>=EYE){q.x=clamp(q.x,0,EYE-1);q.y=EYE-1-q.y;}
    if(q.y<0||q.y>=EYE){q.y=clamp(q.y,0,EYE-1);q.x=EYE-1-q.x;}
    vec4 m=intBitsToFloat(blocks[lamp*EYE*EYE+clamp(q.y,0,EYE-1)*EYE+clamp(q.x,0,EYE-1)]);
    float w=((k&1)==0?1.-f.x:f.x)*((k>>1)==0?1.-f.y:f.y);
    if(m.z<1.)continue;
    float over=far-m.x-.02-.012*far,spread=max(m.y-m.x*m.x,sq(.01+.004*far));
    sum+=w*(over<=0.?1.:clamp((spread/(spread+over*over)-.12)/.88,0.,1.));mass+=w;
  }
  return mass>.01?sum/mass:.5;
}
vec3 sihtir(Surface s,vec3 n,vec3 v,vec3 f0,float rough,vec3 from){
  int count=min(F.nLamps,24);
  uint seed=hash(pixel+uint(F.frame)*26699u+sampleID*7919u);
  float weigh[24],guess[24];float sum=0.;vec3 light=vec3(0);
  for(int j=0;j<count;j++){
    vec3 open=lampAt(s,n,v,f0,rough,j,lamps[j].p);
    float y=shine(open);
    guess[j]=0.;weigh[j]=0.;
    if(y<=0.)continue;
    float g=lampSees(j,s.p,s.n);
    light+=open*g;guess[j]=g;
    // Expected size of the mistake, with a floor so no lamp is ever skipped.
    weigh[j]=y*(sqrt(g*(1.-g))+.06);
    sum+=weigh[j];
  }
  if(!(sum>0.))return light;
  float x=r01(seed+97u)*sum;int j=0;
  while(j<count-1&&x>=weigh[j])x-=weigh[j++];
  if(weigh[j]<=0.)return light;
  float z=1.-2.*r01(seed+98u),a=TAU*r01(seed+99u),r=sqrt(max(0.,1.-z*z));
  // The real ray ends on a random point of the lamp, so its size is exact too.
  vec3 spot=lamps[j].p+min(lamps[j].r,.25)*vec3(r*cos(a),r*sin(a),z),to=spot-from;float len=length(to);
  vec3 truth=clearRay(from,to/len,len)?lampAt(s,n,v,f0,rough,j,spot):vec3(0);
  return light+(truth-guess[j]*lampAt(s,n,v,f0,rough,j,lamps[j].p))*(sum/weigh[j]);
}

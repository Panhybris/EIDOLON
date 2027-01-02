// People in the film light: hair strands, light under the skin and wet eyes.
// Only scenes with people are drawn by this program, so every other film keeps
// its exact pictures and its speed.

// A place on a lamp as seen from p: the way to it, how far it is and how much
// light arrives on a surface that faces it. Nothing tests the way yet.
bool lampFrom(vec3 p,int index,vec2 xi,out vec3 l,out vec3 to,out float gap,out vec3 power){
  Lamp light=lamps[index];
  power=vec3(0);gap=0.;
#ifdef CLOUDS
  if(light.spare==3.&&F.clouds!=uvec2(0)){
    float open=heapSunTrans(p,normalize(light.p),hash(pixel^hash(sampleID*8191u+floatBitsToUint(p.x+3.*p.z))));
    if(open<=0.)return false;
    light.c*=open;
  }
#endif
  vec3 delta=light.p-p;
  if(light.spare==1.){
    Lamp edges=lamps[index+AXES];
    delta+=edges.p*(xi.x-.5)+edges.c*(xi.y-.5);
    float d2=max(dot(delta,delta),.00001);
    l=delta*inversesqrt(d2);to=p+delta;
    power=light.c*(abs(dot(normalize(cross(edges.p,edges.c)),l))*softEdge(xi-.5)/d2);
  }else{
    if(light.spare==2.){gap=light.r;light.c*=beamShare(lamps[index+AXES],normalize(p-light.p));}
#ifdef LIGHTS
    if(light.spare==4.)light.c*=coneShare(lamps[index+AXES],normalize(p-light.p));
#endif
    float d2=max(dot(delta,delta),.00001),a=xi.y*TAU;
    l=delta*inversesqrt(d2);
    to=light.p+basis(l,vec3(cos(a),sin(a),0.))*(light.r*sqrt(xi.x));
    power=light.c/max(d2,sq(light.r));
    l=normalize(to-p);
  }
  return peak(power)>0.;
}
bool openTo(vec3 from,vec3 to,float gap){
  vec3 way=to-from;float far=length(way);
  return clearRay(from,way/far,far-gap);
}
// Hair, and the places where light leaves skin: one way to light them both.
// Skin lets light out evenly, like matte glass.
vec3 fineShare(Surface s,Fibre f,vec3 l,out float chance){
  if(s.strand)return strandShare(f,l,chance);
  float nl=dot(s.n,l);chance=0.;
  if(nl<=0.||dot(s.g,l)<=0.)return vec3(0);
  chance=nl/PI;
  return entering(s.f0,nl,s.alpha)*chance;
}
vec3 fineTurn(Surface s,Fibre f,vec2 a,vec2 b){
  if(s.strand)return strandTurn(f,a,b);
  float turn=TAU*b.x;
  vec3 l=basis(s.n,vec3(vec2(cos(turn),sin(turn))*sqrt(b.y),sqrt(max(0.,1.-b.y))));
  float under=dot(l,s.g);
  return under>0.?l:normalize(l-(2.*under-.0001)*s.g);
}
vec3 fineStart(Surface s,vec3 l){return s.strand?strandStart(s,l):s.p+s.g*.00001;}
// Light from a lamp.
vec3 fineLit(Surface s,Fibre f,int index,vec2 xi){
  vec3 l,to,power;float gap,chance;
  if(!lampFrom(s.strand?s.axis:s.p,index,xi,l,to,gap,power))return vec3(0);
  vec3 share=fineShare(s,f,l,chance);
  if(peak(share*power)<1e-6)return vec3(0);
  return openTo(fineStart(s,l),to,gap)?share*power LEFT:vec3(0);
}
// Light from a glowing object, shared with the rays that bounce.
vec3 fineGlow(Surface s,Fibre f,bool last,bool many,vec2 xi,vec2 spot){
  GBuf list=GBuf(F.glowList);
  int lo=0,hi=F.nGlow-1;
  while(lo<hi){int mid=(lo+hi)>>1;if(list.g[mid].upTo>xi.x)hi=mid;else lo=mid+1;}
  Glow glow=list.g[lo];
  FBuf areas=FBuf(glow.areas);
  int from=0,to=int(glow.triangles)-1;
  while(from<to){int mid=(from+to)>>1;if(areas.f[mid]>xi.y)to=mid;else from=mid+1;}
  Inst obj=inst[glow.object];
  VBuf verts=VBuf(obj.vtx);IBuf ix=IBuf(obj.idx);
  vec3 a=verts.v[ix.i[3*from]].p,e1=verts.v[ix.i[3*from+1]].p-a,e2=verts.v[ix.i[3*from+2]].p-a;
  mat3 m=mat3(glow.x,glow.y,glow.z);
  float root=sqrt(spot.x);
  vec3 target=m*(a+e1*(root*(1.-spot.y))+e2*(root*spot.y))+glow.at,face=cross(m*e1,m*e2);
  float size=length(face);
  if(size<=0.)return vec3(0);
  vec3 delta=target-(s.strand?s.axis:s.p);
  float d2=dot(delta,delta),turned=abs(dot(delta,face))/(size*sqrt(d2));
  if(d2<1e-8||turned<1e-5)return vec3(0);
  vec3 l=normalize(delta);
  float chance=FBuf(F.glowDensity).f[glow.object]*length(cross(e1,e2))/size*d2/turned,other;
  vec3 share=vec3(0);
  if(many){
    // Four places across the strand, one of them where the ray came in.
    float part=fract(2.*s.h+2.);
    vec3 v=f.along*f.sinO+f.facing*f.cosO;
    for(int j=0;j<4;j++){
      Fibre g=fibreAt(f.along,.5*(part+float(j))-1.,v,s.pigment,s.roughAlong,s.roughAround,s.scales);
      vec3 one=strandShare(g,l,other);
      share+=.25*(last?one:one*weight(chance,other));
    }
  }else{
    share=fineShare(s,f,l,other);
    if(!last)share*=weight(chance,other);
  }
  if(peak(share)<1e-6||!openTo(fineStart(s,l),target,0.))return vec3(0);
  return share*obj.surface.rgb*(obj.finish.z/chance)LEFT;
}

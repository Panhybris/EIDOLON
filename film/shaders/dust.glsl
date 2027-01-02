// Dust in the air. Light travels a random length before it meets a grain, so
// that the share that gets through is exp(-depth), as Bouguer found in 1729.
// The grid is walked in blocks of 8 cells. Each block knows its thickest dust,
// and steps drawn for that are kept in proportion to the true thickness there
// (Woodcock and others, 1965). Nothing is approximated but the grid itself.
float dustByte(uvec2 grid,int i){ return float(U32Buf(grid).d[i>>2]>>((i&3)*8)&255u); }
float dustAt(Cloud c,vec3 p){
  ivec3 n=c.size/8;int skip=(n.x*n.y*n.z+3)/4*4;
  p-=.5;ivec3 i=ivec3(floor(p));vec3 f=p-vec3(i);float sum=0.;
  for(int k=0;k<8;k++){
    ivec3 o=ivec3(k&1,k>>1&1,k>>2),q=i+o;
    // The floor is closed, so dust thins out only upwards and to the sides.
    q.y=max(q.y,0);
    if(any(lessThan(q,ivec3(0)))||any(greaterThanEqual(q,c.size)))continue;
    vec3 w=mix(1.-f,f,vec3(o));
    int at=skip+q.x+c.size.x*(q.y+c.size.y*q.z);
    sum+=w.x*w.y*w.z*mix(c.peak.x*sq(dustByte(c.a,at)/255.),c.peak.y*sq(dustByte(c.b,at)/255.),c.mixed);
  }
  return sum;
}
// Distance to the grain that stops this ray, or -1 when it gets to `far`.
float dustHit(vec3 o,vec3 d,float far,uint seed){
  Cloud c=CBuf(F.dust).c;
  vec3 p=(o-c.low)/c.cell,way=mix(d,vec3(1e-7),lessThan(abs(d),vec3(1e-7))),inv=1./way;
  vec3 a=-p*inv,b=(vec3(c.size)-p)*inv,near=min(a,b),out_=max(a,b);
  float t=max(0.,max(near.x,max(near.y,near.z))),end=min(far/c.cell,min(out_.x,min(out_.y,out_.z)));
  if(t>=end)return -1.;
  ivec3 n=c.size/8;
  float left=-log(1.-r01(seed));
  for(int k=0;k<1024&&t<end;k++){
    ivec3 q=clamp(ivec3(floor((p+way*(t+.001))*.125)),ivec3(0),n-1);
    int at=q.x+n.x*(q.y+n.y*q.z);
    float top=c.cell*mix(c.peak.x*sq(dustByte(c.a,at)/255.),c.peak.y*sq(dustByte(c.b,at)/255.),c.mixed);
    vec3 wall=(vec3(q)*8.+8.*vec3(greaterThan(way,vec3(0)))-p)*inv;
    float leave=min(end,max(t+.001,min(wall.x,min(wall.y,wall.z))));
    if(top<=0.||left>=(leave-t)*top){left-=max(0.,top)*(leave-t);t=leave;continue;}
    t+=left/top;
    seed=hash(seed+0x9e3779b9u);
    if(r01(seed)*top<c.cell*dustAt(c,p+way*t))return t*c.cell;
    seed=hash(seed+0x9e3779b9u);
    left=-log(1.-r01(seed));
  }
  return -1.;
}
// How light spreads from a grain: Henyey and Greenstein, 1941. `turn` is the
// cosine between the way the light goes on and the way it came.
float dustPhase(float turn,float g){ return (1.-g*g)/(4.*PI*pow(max(1e-6,1.+g*g-2.*g*turn),1.5)); }
vec3 dustTurn(vec3 d,float g,vec2 xi){
  float c=abs(g)<.001?1.-2.*xi.x:(1.+g*g-sq((1.-g*g)/(1.-g+2.*g*xi.x)))/(2.*g);
  c=clamp(c,-1.,1.);float s=sqrt(1.-c*c),a=TAU*xi.y;
  return normalize(basis(d,vec3(s*cos(a),s*sin(a),c)));
}
// Light of one lamp that reaches a grain at p and goes on along `on`.
vec3 dustLit(vec3 p,vec3 on,float g,int j,vec2 xi){
  Lamp lamp=lamps[j];
  float inside=lamp.spare==2.?lamp.r:0.,power=1.;
  if(inside>0.)lamp.c*=beamShare(lamps[j+AXES],normalize(p-lamp.p));
#ifdef LIGHTS
  if(lamp.spare==4.)lamp.c*=coneShare(lamps[j+AXES],normalize(p-lamp.p));
#endif
  if(peak(lamp.c)<=0.)return vec3(0);
  vec3 to=lamp.p-p;
  if(lamp.spare==1.){
    Lamp edges=lamps[j+AXES];
    to+=edges.p*(xi.x-.5)+edges.c*(xi.y-.5);
    power=abs(dot(normalize(cross(edges.p,edges.c)),normalize(to)))*softEdge(xi-.5)/max(dot(to,to),.00001);
  }else{
    vec3 l=normalize(to);float a=xi.y*TAU;
    power/=max(dot(to,to),sq(lamp.r));
    to+=basis(l,vec3(cos(a),sin(a),0.))*(lamp.r*sqrt(xi.x));
  }
  float far=length(to);vec3 l=to/far;
  if(!clearRay(p,l,far-inside))return vec3(0);
  return lamp.c*(power*dustPhase(dot(-l,on),g)LEFT);
}

// Clouds with volume. One square of sky repeats in all directions. Light
// travels a random length between droplets, as in the dust, and is turned by
// each one. Droplets take away no light, so a thick cloud is white because of
// the hundred turns inside it, and its base is grey because little gets down.
struct Heap { uvec2 grid; ivec3 size; vec3 low; float cell,thick,edge,deep,haze,shift; };
layout(buffer_reference, scalar) readonly buffer HeapBuf { Heap h; };
const float COARSE=1e3;
// Smooth noise from 0 to 1 at whole-metre scales.
float lump(vec3 p){
  vec3 c=floor(p),f=p-c,u=f*f*(3.-2.*f);ivec3 q=ivec3(c);
  uint h=uint(q.x)*1597334677u^uint(q.y)*3812015801u^uint(q.z)*2798796415u;
  vec4 a,b;
  for(int k=0;k<4;k++){
    ivec3 o=q+ivec3(k&1,k>>1,0);
    a[k]=r01(uint(o.x)*1597334677u^uint(o.y)*3812015801u^uint(o.z)*2798796415u);
    b[k]=r01(uint(o.x)*1597334677u^uint(o.y)*3812015801u^uint(o.z+1)*2798796415u);
  }
  vec4 m=mix(a,b,u.z);
  return mix(mix(m.x,m.y,u.x),mix(m.z,m.w,u.x),u.y);
}
// Round knobs with sharp creases between them, about 0 to 1. Each is a ball
// around a point that strays a little in its own cell.
float knob(vec3 p){
  vec3 base=floor(p-.5);float least=9.;
  for(int k=0;k<8;k++){
    vec3 cell=base+vec3(k&1,k>>1&1,k>>2);ivec3 q=ivec3(cell);
    uint h=hash(uint(q.x)*1597334677u^uint(q.y)*3812015801u^uint(q.z)*2798796415u);
    vec3 off=cell+.25+.5*vec3(h&1023u,h>>10&1023u,h>>20&1023u)/1023.-p;
    least=min(least,dot(off,off));
  }
  return max(0.,1.-1.45*least);
}
// Thinning per metre at a point in cells. Round lobes grow out of the stored
// shape, large ones first, and fine ones only where they can be seen.
float heapAt(Heap h,vec3 p,float fine){
  ivec3 n=h.size/8;int skip=(n.x*n.y*n.z+3)/4*4;
  vec3 e=p-.5;ivec3 i=ivec3(floor(e));vec3 f=e-vec3(i);float sum=0.;
  for(int k=0;k<8;k++){
    ivec3 o=ivec3(k&1,k>>1&1,k>>2),q=i+o;
    if(q.y<0||q.y>=h.size.y)continue;
    q.x&=h.size.x-1;q.z&=h.size.z-1;
    vec3 w=mix(1.-f,f,vec3(o));
    sum+=w.x*w.y*w.z*dustByte(h.grid,skip+q.x+h.size.x*(q.y+h.size.y*q.z));
  }
  float depth=sum*(h.edge+h.deep)/255.-h.edge;
  if(depth<-h.edge+1.)return 0.;
  vec3 m=p*h.cell;
  // The noise must repeat with the square, so wrap the place first.
  m.xz=mod(m.xz,vec2(h.size.xz)*h.cell);
  float up=m.y-h.edge;
  float rim=22.;
  // Deep inside, where light has lost its way, the lobes no longer count.
  if(fine>=COARSE)depth=min(depth+9.,up);
  else{
    // Swirls bend the lobes, so that they do not look like balls.
    vec3 bend=vec3(lump(m/61.),lump(m/61.+19.),lump(m/61.+37.))-.5;
    if(fine<20.)bend+=.4*(vec3(lump(m/19.),lump(m/19.+11.),lump(m/19.+29.))-.5);
    m+=26.*bend;
    // Bubbles on bubbles, each size about 0.4 of the one before.
    float lobes=42.*knob(m/128.);
    lobes+=25.*knob(m/53.+7.);
    lobes+=fine<20.?13.*knob(m/23.+3.):8.;
    lobes+=fine<9.?7.*knob(m/10.+5.):4.;
    depth+=lobes-46.;
    // The base keeps its level, with a soft and slightly wavy rim.
    float wave=lump(m/71.);
    depth=min(depth,up+12.*(wave-.4));
    // Some edges are crisp, others fray where dry air mixes in.
    rim=mix(9.,34.,wave*wave*wave);
  }
  if(depth<=0.)return 0.;
  // Water per cubic metre grows with height above the base, as the air cools.
  return h.thick*smoothstep(0.,rim,depth)*(.35+.65*smoothstep(0.,400.,up));
}
// Distance to the droplet that stops this ray, or -1. `share` thins the cloud.
float heapHit(Heap h,vec3 o,vec3 d,float far,float share,float fine,uint seed){
  float top=h.low.y+float(h.size.y)*h.cell,t=0.,end=min(far,9e4);
  if(abs(d.y)<1e-6)d.y=1e-6;
  float a=(h.low.y-o.y)/d.y,b=(top-o.y)/d.y;
  t=max(t,min(a,b));end=min(end,max(a,b));
  if(t>=end)return -1.;
  vec3 p=(o-h.low)/h.cell,way=mix(d,vec3(1e-7),lessThan(abs(d),vec3(1e-7))),inv=1./way;
  t/=h.cell;end/=h.cell;
  ivec3 n=h.size/8;float most=h.thick*share*h.cell,left=-log(1.-r01(seed));
  for(int k=0;k<4096&&t<end;k++){
    vec3 now=p+way*(t+.002);ivec3 q=ivec3(floor(now*.125));
    if(q.y<0||q.y>=n.y){if((q.y<0)==(way.y<0.))return -1.;}
    ivec3 w=ivec3(q.x&n.x-1,clamp(q.y,0,n.y-1),q.z&n.z-1);
    float deep=dustByte(h.grid,w.x+n.x*(w.y+n.y*w.z))*(h.edge+h.deep)/255.-h.edge+42.;
    vec3 wall=(vec3(q)*8.+8.*vec3(greaterThan(way,vec3(0)))-p)*inv;
    float leave=min(end,max(t+.002,min(wall.x,min(wall.y,wall.z))));
    float bound=deep<=0.?0.:most*smoothstep(0.,9.,deep);
    if(bound<=0.||left>=(leave-t)*bound){left-=bound*(leave-t);t=leave;continue;}
    t+=left/bound;
    seed=hash(seed+0x9e3779b9u);
    if(r01(seed)*bound<h.cell*share*heapAt(h,p+way*t,fine))return t*h.cell;
    seed=hash(seed+0x9e3779b9u);
    left=-log(1.-r01(seed));
  }
  return -1.;
}
// Share of the sun, or of any far light, that a cloud lets through: 0 or 1.
bool heapClear(vec3 o,vec3 l,uint seed){
  if(F.clouds==uvec2(0))return true;
  return heapHit(HeapBuf(F.clouds).h,o,l,1e6,1.,30.,seed)<0.;
}
// Light that leaves a cloud towards the eye. Droplets throw light forwards.
// After three turns that no longer shows, so the walk goes on with even turns
// and a cloud thinner by 1 - g (similarity, van de Hulst, 1980). The thinner
// cloud starts at the third turn, for the next step and for the sun alike.
// Otherwise light that arrives there by many small turns goes missing.
vec3 heapLight(Heap h,vec3 o,vec3 d,float t,uint seed){
  const float g=.85;
  vec3 L=vec3(0),sun=vec3(0),l=vec3(0,1,0);
  for(int j=0;j<F.nLamps;j++)if(lamps[j].spare==3.){l=normalize(lamps[j].p);sun=lamps[j].c/dot(lamps[j].p,lamps[j].p);}
  vec3 p=o+d*t;float fine=max(1.,t*F.lens/float(F.W));
  for(int k=0;k<400;k++){
    bool near=k<3;float share=k<2?1.:1.-g,lean=near?g:0.;
    if(!near)fine=COARSE;
    seed=hash(seed+0x9e3779b9u);
    if(peak(sun)>0.&&heapHit(h,p,l,1e6,share,max(fine,20.),seed)<0.)L+=sun*dustPhase(dot(d,l),lean);
    seed=hash(seed+0x51ed270bu);float u=r01(seed);seed=hash(seed+0x51ed270bu);
    d=dustTurn(d,lean,vec2(u,r01(seed)));
    seed=hash(seed+0x9e3779b9u);
    t=heapHit(h,p,d,1e6,share,fine,seed);
    if(t<0.){
      if(d.y>0.)return L+environment(d);
      // Light from below: ground or sea under sun and sky. 15 and 5% is my estimate.
      return L+(F.boxB.z>1.5?.05:.15)*(sun*max(0.,l.y)/PI+environment(vec3(0,1,0)));
    }
    p+=d*t;
  }
  return L;
}
// The air between the eye and a cloud dims it and adds its own blue.
vec3 heapSeen(vec3 light,vec3 d,float t,float haze){
  vec3 clean=vec3(5.8e-6,13.5e-6,33.1e-6),milk=haze*vec3(.83,1.,1.27)/1200.;
  float up=max(d.y,.001);
  vec3 part=(clean*8000.*(1.-exp(-t*up/8000.))+milk*1200.*(1.-exp(-t*up/1200.)))/up;
  vec3 all_=(clean*8000.+milk*1200.)/max(up,.02);
  return light*exp(-part)+environment(d)*min(vec3(1),(1.-exp(-part))/(1.-exp(-all_)));
}

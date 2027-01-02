// Darkness and fog in one place, for films that use them or have many lamps.
// Every ray that looks or asks for light goes through these. Other films are
// drawn by programs that do not hold a word of this file.
struct Dark { vec3 at; float r,deep; };
// middle, density per metre, half the size, size of the wisps, colour, number
struct Bank { vec3 at; float thick; vec3 half_; float wisp; vec3 tint; float seed; };
// A candle flame: its foot, height, how far the tip leans, how bright now.
struct Tongue { vec3 at; float tall; vec2 lean; float level,seed,pad; };
struct Spark { vec3 way; float wide; vec3 light; float pad; };
struct Lantern {
  int darks,fogs,flames,span,linked,stars,side,moon;
  uvec2 dark,fog,flame,kin,link,cell,star,face;
  vec3 east,north,toward; float wide; vec3 shine; float gain; vec3 ground; float own;
};
layout(buffer_reference, scalar) readonly buffer NightBuf { Lantern n; };
layout(buffer_reference, scalar) readonly buffer DarkBuf { Dark v[]; };
layout(buffer_reference, scalar) readonly buffer BankBuf { Bank v[]; };
layout(buffer_reference, scalar) readonly buffer TongueBuf { Tongue v[]; };
layout(buffer_reference, scalar) readonly buffer SparkBuf { Spark v[]; };
#define NIGHT NightBuf(F.lantern).n
// The second half of each lamp starts behind the last lamp.
#define AXES NIGHT.span
// Share of the light that the last clear ray kept on its way.
float left_=1.;
#define LEFT *left_
// There is fog between the eye and the first surface.
bool veiled=false;
#define VEILED &&!veiled
// Which things this ray can meet. The camera passes through what it must not
// see, mirrors pass through what shall leave no image, all other rays stop.
const uint EYE_MASK=0x68u,MIRROR_MASK=0x6Au,ALL_MASK=127u;
uint sees=ALL_MASK;
#define SEES sees
// A ball of darkness takes light away by (1-r^2/R^2)^2 per metre, which is
// smooth at the border. Along a straight line that is a polynomial, so what is
// lost between two points is exact and needs no steps.
float darkSum(Dark b,vec3 o,vec3 d,float far){
  vec3 v=b.at-o;float mid=dot(v,d);vec3 off=v-d*mid;
  float R2=b.r*b.r,q=1.-dot(off,off)/R2;
  if(q<=0.)return 0.;
  float reach=b.r*sqrt(q),from=max(-mid,-reach),to=min(far-mid,reach);
  if(to<=from)return 0.;
  vec2 s=vec2(from,to)/b.r,s2=s*s,g=s*(q*q-s2*(2./3.*q-.2*s2));
  return b.deep*(g.y-g.x)*.9375;
}
float darkness(vec3 o,vec3 d,float far){
  int n=NIGHT.darks;if(n==0)return 1.;
  DarkBuf all=DarkBuf(NIGHT.dark);float sum=0.;
  for(int i=0;i<n;i++)sum+=darkSum(all.v[i],o,d,far);
  return exp(-sum);
}
float wispNoise(vec3 p){
  vec3 c=floor(p),f=p-c,u=f*f*(3.-2.*f);ivec3 q=ivec3(c);vec4 a,b;
  for(int k=0;k<4;k++){
    ivec3 o=q+ivec3(k&1,k>>1,0);uint h=uint(o.x)*1597334677u^uint(o.y)*3812015801u;
    a[k]=r01(h^uint(o.z)*2798796415u);b[k]=r01(h^uint(o.z+1)*2798796415u);
  }
  vec4 m=mix(a,b,u.z);
  return mix(mix(m.x,m.y,u.x),mix(m.z,m.w,u.x),u.y);
}
// Fog is thick in the middle and thins out to nothing at the sides of its box.
// Slow wisps drift through it. They thin it in one place and thicken it in
// another, so that the density a film asks for is the mean.
float bankAt(Bank b,vec3 p){
  vec3 x=(p-b.at)/b.half_;x*=x;
  if(max(x.x,max(x.y,x.z))>=1.)return 0.;
  vec3 e=1.-x*x;float body=e.x*e.y*e.z;body*=body;
  vec3 q=(p-b.at)/b.wisp*vec3(1.,1.7,1.)+vec3(b.seed*17.3+F.time*.060,b.seed*5.1-F.time*.035,F.time*.021);
  q+=.55*vec3(wispNoise(q*.5+7.),0.,wispNoise(q*.5+31.));
  float n=.54*wispNoise(q)+.29*wispNoise(q*2.13+11.)+.17*wispNoise(q*4.31+23.);
  return b.thick*body*2.*sat((n-.24-.16*(1.-body))*2.1);
}
bool bankSpan(Bank b,vec3 o,vec3 d,float far,out float from,out float to){
  vec3 way=mix(d,vec3(1e-7),lessThan(abs(d),vec3(1e-7))),a=(b.at-b.half_-o)/way,c=(b.at+b.half_-o)/way,lo=min(a,c),hi=max(a,c);
  from=max(0.,max(lo.x,max(lo.y,lo.z)));to=min(far,min(hi.x,min(hi.y,hi.z)));
  return to>from;
}
// Share of light that gets through all fog on a straight way.
float fogLeft(vec3 o,vec3 d,float far){
  int n=NIGHT.fogs;if(n==0)return 1.;
  BankBuf all=BankBuf(NIGHT.fog);float sum=0.,a,b;
  float shift=r01(pixel^hash(sampleID*8191u+floatBitsToUint(d.x+o.z)));
  for(int i=0;i<n;i++){
    Bank bank=all.v[i];
    if(!bankSpan(bank,o,d,far,a,b))continue;
    float step_=(b-a)/7.;
    for(int k=0;k<7;k++)sum+=bankAt(bank,o+d*(a+step_*(float(k)+shift)))*step_;
  }
  return exp(-sum);
}
// Chosen lamps light only things of some groups, or all but those.
uint kinOf(int i){ return NIGHT.linked!=0?U32Buf(NIGHT.kin).d[i]:0u; }
bool falls(int lamp,uint kin){
  if(NIGHT.linked==0)return true;
  U32Buf all=U32Buf(NIGHT.link);uint mode=all.d[2*lamp],mask=all.d[2*lamp+1];
  return mode==0u||((kin&mask)!=0u)==(mode==1u);
}
// The cone of a spotlight: full inside, nothing outside, a soft edge between.
float coneShare(Lamp axis,vec3 l){
  float x=sat((dot(l,axis.p)-axis.r)/max(1e-6,axis.c.x-axis.r));
  return x*x*(3.-2.*x);
}
// The part of a ray that lies inside the cone of a spotlight.
bool inCone(Lamp lamp,Lamp axis,vec3 o,vec3 d,inout float a,inout float b){
  vec3 v=o-lamp.p;float c2=sq(axis.r),dx=dot(d,axis.p),vx=dot(v,axis.p);
  float A=dx*dx-c2,B=dx*vx-c2*dot(d,v),C=vx*vx-c2*dot(v,v),D=B*B-A*C;
  float front=-vx/(abs(dx)<1e-6?1e-6:dx);
  if(D<=0.)return A>0.&&C>0.&&vx+.5*(a+b)*dx>0.;
  float r=sqrt(D),t0=(-B-r)/(abs(A)<1e-7?1e-7:A),t1=(-B+r)/(abs(A)<1e-7?1e-7:A);
  if(t0>t1){float x=t0;t0=t1;t1=x;}
  if(A<0.){if(vx+.5*(t0+t1)*dx<=0.)return false;a=max(a,t0);b=min(b,t1);}
  // The ray is steeper than the cone: it enters once and stays inside.
  else if(dx>0.)a=max(a,t1);
  else b=min(b,t0);
  return b>a;
}

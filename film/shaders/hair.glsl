// Hair, fur and thread. One fibre is a clear cylinder with pigment inside.
// Light glances off its scales, passes through it, or turns back inside it
// (Marschner et al., 2003). No light is lost on the way (d'Eon et al., 2011),
// and the two roughness controls follow Chiang et al., 2016. Several functions
// follow src/materials/hair.cpp of pbrt-v3, copyright 1998-2015 Matt Pharr, Greg
// Humphreys and Wenzel Jakob. Its licence stands in licenses/pbrt-v3.txt.
const int STRAND_PATHS=3;
const float KERATIN=1.55;
struct Fibre {
  vec3 along,facing,across; // root to tip, towards the eye, and the third axis
  float h;                  // where the ray meets the fibre, -1 to 1
  float sinO,cosO,gammaO,gammaT,s;
  vec4 v;                   // spread along the fibre for each path
  vec3 share[4];            // colour that each path keeps
  vec4 pick;                // chance of each path
  vec2 tilt[3];             // sine and cosine of 1, 2 and 4 scale angles
};
float bessel0(float x){
  float sum=0.,x2i=1.,fact=1.,four=1.;
  for(int i=0;i<10;i++){
    if(i>1)fact*=float(i);
    sum+=x2i/(four*fact*fact);
    x2i*=x*x;four*=4.;
  }
  return sum;
}
float logBessel0(float x){
  return x>12.?x+.5*(-log(TAU)+log(1./x)+1./(8.*x)):log(bessel0(x));
}
// Spread of the light along the fibre, into a cone about it.
float coneSpread(float cosI,float cosO,float sinI,float sinO,float v){
  float a=cosI*cosO/v,b=sinI*sinO/v;
  return v<=.1?exp(logBessel0(a)-b-1./v+.6931472+log(1./(2.*v)))
              :exp(-b)*bessel0(a)/(sinh(1./v)*2.*v);
}
float turnOf(int p,float gammaO,float gammaT){
  return 2.*float(p)*gammaT-2.*gammaO+float(p)*PI;
}
float bell(float x,float s){float e=exp(-abs(x)/s);return e/(s*sq(1.+e));}
float bellSum(float x,float s){return 1./(1.+exp(-x/s));}
// Spread around the fibre.
float ringSpread(float phi,int p,float s,float gammaO,float gammaT){
  float d=phi-turnOf(p,gammaO,gammaT);
  d-=TAU*floor((d+PI)/TAU);
  return bell(d,s)/(bellSum(PI,s)-bellSum(-PI,s));
}
float clearSurface(float c,float eta){
  c=clamp(c,0.,1.);
  float g=sqrt(eta*eta-1.+c*c);
  float rs=(c-g)/(c+g),rp=(eta*eta*c-g)/(eta*eta*c+g);
  return .5*(rs*rs+rp*rp);
}
Fibre fibreAt(vec3 along,float h,vec3 v,vec3 pigment,float roughAlong,float roughAround,float scales){
  Fibre f;
  f.along=along;f.h=clamp(h,-.9995,.9995);
  f.sinO=clamp(dot(v,along),-.99999,.99999);f.cosO=sqrt(1.-f.sinO*f.sinO);
  f.facing=normalize(v-along*f.sinO);f.across=cross(along,f.facing);
  float m=clamp(roughAlong,.05,1.),n=clamp(roughAround,.05,1.);
  f.v.x=sq(.726*m+.812*m*m+3.7*pow(m,20.));
  f.v.y=.25*f.v.x;f.v.z=f.v.w=4.*f.v.x;
  f.s=.626657069*(.265*n+1.194*n*n+5.372*pow(n,22.));
  float a=scales*PI/180.;
  f.tilt[0]=vec2(sin(a),cos(a));
  for(int i=1;i<3;i++)f.tilt[i]=vec2(2.*f.tilt[i-1].x*f.tilt[i-1].y,sq(f.tilt[i-1].y)-sq(f.tilt[i-1].x));
  float cosGO=sqrt(1.-f.h*f.h);
  float sinT=f.sinO/KERATIN,cosT=sqrt(1.-sinT*sinT);
  float bent=sqrt(KERATIN*KERATIN-f.sinO*f.sinO)/max(1e-4,f.cosO);
  float sinGT=clamp(f.h/bent,-1.,1.),cosGT=sqrt(1.-sinGT*sinGT);
  f.gammaO=asin(f.h);f.gammaT=asin(sinGT);
  float r=clearSurface(f.cosO*cosGO,KERATIN);
  vec3 keep=exp(-pigment*(2.*cosGT/cosT));
  f.share[0]=vec3(r);
  f.share[1]=sq(1.-r)*keep;
  f.share[2]=f.share[1]*keep*r;
  f.share[3]=f.share[2]*r*keep/(1.-keep*r);
  for(int p=0;p<4;p++)f.pick[p]=dot(f.share[p],Y);
  f.pick/=max(1e-9,dot(f.pick,vec4(1)));
  return f;
}
// The scales lean towards the tip and turn each path by its own amount.
vec2 leaned(Fibre f,int p){
  vec2 o=p==0?vec2(f.sinO*f.tilt[1].y-f.cosO*f.tilt[1].x,f.cosO*f.tilt[1].y+f.sinO*f.tilt[1].x)
       :p==1?vec2(f.sinO*f.tilt[0].y+f.cosO*f.tilt[0].x,f.cosO*f.tilt[0].y-f.sinO*f.tilt[0].x)
       :p==2?vec2(f.sinO*f.tilt[2].y+f.cosO*f.tilt[2].x,f.cosO*f.tilt[2].y-f.sinO*f.tilt[2].x)
       :vec2(f.sinO,f.cosO);
  return vec2(o.x,abs(o.y));
}
// Light carried from direction l to the eye, and the chance that the sampler
// below picks l. The cosine of the fibre is already inside.
vec3 strandShare(Fibre f,vec3 l,out float chance){
  float sinI=clamp(dot(l,f.along),-.99999,.99999),cosI=sqrt(1.-sinI*sinI);
  float phi=atan(dot(l,f.across),dot(l,f.facing));
  vec3 sum=vec3(0);chance=0.;
  for(int p=0;p<=STRAND_PATHS;p++){
    vec2 o=leaned(f,p);
    float w=coneSpread(cosI,o.y,sinI,o.x,f.v[p])*(p<STRAND_PATHS?ringSpread(phi,p,f.s,f.gammaO,f.gammaT):1./TAU);
    sum+=f.share[p]*w;chance+=f.pick[p]*w;
  }
  return sum;
}
vec3 strandTurn(Fibre f,vec2 a,vec2 b){
  int p=0;float u=a.x;
  while(p<STRAND_PATHS&&u>=f.pick[p]){u-=f.pick[p];p++;}
  vec2 o=leaned(f,p);
  float v=f.v[p];
  float c=1.+v*log(max(a.y,1e-5)+(1.-a.y)*exp(-2./v)),s=sqrt(max(0.,1.-c*c));
  float sinI=clamp(-c*o.x+s*cos(TAU*b.x)*o.y,-.99999,.99999),cosI=sqrt(1.-sinI*sinI);
  float phi;
  if(p<STRAND_PATHS){
    float lo=bellSum(-PI,f.s),k=bellSum(PI,f.s)-lo;
    float x=-f.s*log(1./clamp(b.y*k+lo,1e-7,1.-1e-7)-1.);
    phi=turnOf(p,f.gammaO,f.gammaT)+clamp(x,-PI,PI);
  }else phi=TAU*b.y;
  return normalize(f.along*sinI+f.facing*(cosI*cos(phi))+f.across*(cosI*sin(phi)));
}
// The card meets a strand at segment "part". Flat strips on cards without
// round strands give four triangles to each segment.
void strandSurface(Inst obj,int part,vec3 d,mat4x3 world,inout Surface s){
  if((obj.seed&0x08000000u)!=0u)part/=4;
  uint k=IBuf(obj.idx).i[part],info=IBuf(obj.att).i[part];
  WBuf points=WBuf(obj.vtx);
  vec4 a=points.v[k],b=points.v[k+1u];
  vec3 pa=world*vec4(a.xyz,1.),pb=world*vec4(b.xyz,1.),run=pb-pa;
  vec3 ta=run,tb=run;
  // Share the direction with the neighbours, so highlights run without steps.
  if((info&0x40000000u)!=0u)ta=pb-world*vec4(points.v[k-1u].xyz,1.);
  if((info&0x80000000u)!=0u)tb=world*vec4(points.v[k+2u].xyz,1.)-pa;
  float u=clamp(dot(s.p-pa,run)/max(1e-20,dot(run,run)),0.,1.);
  s.strand=true;
  s.fibreAxis=normalize(mix(normalize(ta),normalize(tb),u));
  s.axis=mix(pa,pb,u);
  s.radius=mix(a.w,b.w,u)*length(world[0]);
  vec3 out_=s.p-s.axis;
  out_-=s.fibreAxis*dot(out_,s.fibreAxis);
  vec3 v=-d,facing=normalize(v-s.fibreAxis*dot(v,s.fibreAxis));
  s.h=-dot(out_,cross(s.fibreAxis,facing))/max(1e-9,s.radius);
  s.g=s.n=dot(out_,out_)>1e-18&&(obj.seed&0x08000000u)==0u?normalize(out_):facing;
  // Each strand has a little more or less pigment than the next. Hairs that lie together in a
  // wisp share a tone, and sun and washing take pigment from the older end of a hair. How many
  // hairs make a wisp and how much lighter the tips are come along in the same two numbers.
  uint hair=info&0x3fffffu,wisp=uint(obj.finish.y*.0625);
  float own=r01(hair*2654435761u+obj.seed),pale=floor(obj.tint*.25),vary=obj.tint-4.*pale;
  s.pigment=obj.surface.rgb*exp((own*2.-1.)*vary);
  if(wisp>0u){
    float tone=r01(hash(hair/wisp+obj.seed)),wide=r01(hash(hair/(wisp*7u)+obj.seed+77u));
    s.pigment*=exp((1.3*(tone*2.-1.)+.8*(wide*2.-1.))*vary)*(1.-pale/64.*smoothstep(.15,1.,float((info>>22)&255u)/255.));
  }
  s.roughAlong=obj.surface.a;s.roughAround=obj.finish.x;s.scales=obj.finish.y-16.*float(wisp);
  s.diffuse=vec3(0);s.f0=vec3(.046);s.alpha=.1;s.coat=0.;s.coatR=.01;s.coatF0=.04;s.law=CLEAR;s.edge=vec3(1);
  s.abbe=0.;s.sheet=0.;s.fabric=0.;s.skin=0.;s.emission=vec3(0);s.aimed=0.;s.broken=vec4(0);s.facet=vec3(0);
  s.water=false;s.eta=0.;s.absorption=vec3(0);
}
// Colour of a strand seen in even light, for the noise filter.
vec3 strandTone(Fibre f){return f.share[0]+f.share[1]+f.share[2]+f.share[3];}
// A ray that leaves starts on the side it is heading for.
vec3 strandStart(Surface s,vec3 l){
  vec3 side=l-s.fibreAxis*dot(l,s.fibreAxis);
  return s.axis+normalize(side+s.n*1e-4)*(s.radius*1.05+2e-7);
}

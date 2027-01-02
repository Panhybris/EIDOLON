// What films with night, fog, flames or many lamps add to the light path.
// Which lamps are worth asking? Each is weighed by the light it would give
// here if nothing were in the way: power, distance, cone and the shine of the
// surface. One is picked in proportion and divided by its chance (Shirley,
// Wang and Zimmerman, 1996). Lamps stand in 32 bins. The first walk sums the
// bins, and the second looks for the lamp in one bin only. Several picks share
// one random number in even steps, so they spread over the lamps.
const int MANY=24,LOOKS=8;
int chosen[MANY];float odds[MANY];
float promise(int j,vec3 p,uint kin){
  Lamp l=lamps[j];
  float w=dot(Y,l.c);
  if(w<=0.||!falls(j,kin))return 0.;
  vec3 to=l.p-p;float d2=max(1e-5,dot(to,to));
  w/=max(d2,sq(l.r));
  if(l.spare==4.)w*=coneShare(lamps[j+AXES],-to*inversesqrt(d2));
  else if(l.spare==2.)w*=beamShare(lamps[j+AXES],-to*inversesqrt(d2));
  return w;
}
float promise(int j,Surface s,vec3 v,float nv,float dim_){
  float w=promise(j,s.p,s.kin);
  if(w<=0.)return 0.;
  Lamp l=lamps[j];vec3 to=l.p-s.p;float gap=max(1e-3,length(to)),nl=dot(to,s.n)/gap,wide=.25*sq(l.r)/sq(gap);
  if(l.spare==1.){Lamp e=lamps[j+AXES];nl+=.5*(abs(dot(e.p,s.n))+abs(dot(e.c,s.n)))/gap;}
  if(s.sheet>0.)nl=abs(nl);
  // A panel may be mirrored where its middle is not seen.
  if(nl<=0.)return l.spare==1.&&s.alpha<.37?w*.01:0.;
  nl=min(nl,1.);
  vec3 h=normalize(to/gap+v);float nh=sat(dot(s.n,h)),a2=min(1.,sq(s.alpha)+wide);
  float shine=dot(Y,s.f0)*a2/(PI*sq(max(1e-6,1.+(a2-1.)*nh*nh)))*.25/max(nv,.1);
  if(s.coat>0.){a2=min(1.,sq(s.coatR)+wide);shine+=s.coat*s.coatF0*a2/(PI*sq(max(1e-6,1.+(a2-1.)*nh*nh)))*.25/max(nv,.1);}
  return w*(nl*(dim_/PI+min(shine,40.))+.002);
}
// Fills chosen and odds. body: the thing is a surface, otherwise a point in
// hair, skin or dust that takes light from every side.
// first: the eye sees this place, straight or in a mirror.
int askLamps(Surface s,vec3 v,float nv,bool body,bool first,uint dim){
  int n=F.nLamps,got=0;
  if(n==0)return 0;
  float tone=body?dot(Y,s.diffuse):1.;
  if(first&&n<=MANY){
    // Few lamps: what the eye sees gets light from every one of them.
    for(int j=0;j<n;j++)if((body?promise(j,s,v,nv,tone):promise(j,s.p,s.kin))>0.){chosen[got]=j;odds[got]=1.;got++;}
    return got;
  }
  float bin[32];int per=(n+31)/32,bins=(n+per-1)/per;float sum=0.;
  for(int b=0;b<bins;b++){
    float add=0.;
    for(int j=b*per;j<min(n,(b+1)*per);j++)add+=body?promise(j,s,v,nv,tone):promise(j,s.p,s.kin);
    bin[b]=add;sum+=add;
  }
  if(!(sum>0.))return 0;
  int looks=first?LOOKS:1;float u=sequence(dim+27u).x;
  for(int i=0;i<looks;i++){
    float x=(float(i)+u)/float(looks)*sum;int b=0;
    while(b<bins-1&&x>=bin[b])x-=bin[b++];
    int j=b*per,end=min(n,j+per)-1,last=-1;float w=0.;
    for(;j<=end;j++){
      float q=body?promise(j,s,v,nv,tone):promise(j,s.p,s.kin);
      if(q<=0.)continue;
      last=j;w=q;
      if(x<q)break;
      x-=q;
    }
    if(last<0)continue;
    chosen[got]=last;odds[got]=sum/(w*float(looks));got++;
  }
  return got;
}
// Mist drops throw most light forward and a little everywhere, as in a beam.
float mistPhase(float turn){ return .82*dustPhase(turn,.68)+.18/(4.*PI); }
// The fog on the way of one ray, in even steps with a common random shift.
const int STEPS=20;
// The haze of the whole film reaches as far as the ray, not as far as the fog.
float hazeTo=0.;
float deep[STEPS+1];float fogA,fogB;
float fogAt(vec3 p,out vec3 tint){
  BankBuf all=BankBuf(NIGHT.fog);float sum=0.;tint=vec3(0);
  for(int i=0;i<NIGHT.fogs;i++){Bank b=all.v[i];float x=bankAt(b,p);sum+=x;tint+=x*b.tint;}
  tint/=max(1e-9,sum);return sum;
}
bool fogWay(vec3 o,vec3 d,float far,uint dim){
  BankBuf all=BankBuf(NIGHT.fog);float a,b;fogA=1e9;fogB=0.;
  for(int i=0;i<NIGHT.fogs;i++)if(bankSpan(all.v[i],o,d,far,a,b)){fogA=min(fogA,a);fogB=max(fogB,b);}
  if(fogB<=fogA)return false;
  float step_=(fogB-fogA)/float(STEPS),shift=sequence(dim+9001u).x;vec3 tint;
  deep[0]=0.;
  for(int i=0;i<STEPS;i++)deep[i+1]=deep[i]+step_*fogAt(o+d*(fogA+step_*(float(i)+shift)),tint);
  return deep[STEPS]>1e-5;
}
float fogDeep(float t){ float x=clamp((t-fogA)/(fogB-fogA),0.,1.)*float(STEPS);int i=min(int(x),STEPS-1);return mix(deep[i],deep[i+1],x-float(i)); }
// Where a part of the thickness is reached.
float fogReach(float want){
  int i=0;while(i<STEPS-1&&deep[i+1]<want)i++;
  return fogA+(fogB-fogA)/float(STEPS)*(float(i)+sat((want-deep[i])/max(1e-9,deep[i+1]-deep[i])));
}
// Light of the lamps that the fog along a ray sends to the eye. A lamp is
// picked by what it gives the whole way, then a place on the way, evenly in
// angle as seen from the lamp (Kulla and Fajardo, 2012). Each place asks
// whether the lamp can see it, so things cut shafts of shadow into the fog.
float fogPromise(int j,vec3 o,vec3 d,out float a,out float b){
  a=fogA;b=fogB;
  if(!falls(j,0u))return 0.;
  Lamp l=lamps[j];float w=dot(Y,l.c);
  if(w<=0.)return 0.;
  if(l.spare==4.&&!inCone(l,lamps[j+AXES],o,d,a,b))return 0.;
  vec3 v=l.p-o;
  if(l.spare==3.)return w/dot(v,v)*(b-a);
  float mid=dot(v,d),h=sqrt(max(sq(.3*l.r)+1e-6,dot(v,v)-mid*mid));
  return w*(atan(b-mid,h)-atan(a-mid,h))/h;
}
vec3 fogGlow(vec3 o,vec3 d,int looks,uint dim){
  float sum=0.,a,b;int n=F.nLamps;vec3 glow=vec3(0);
  for(int j=0;j<n;j++)sum+=fogPromise(j,o,d,a,b);
  if(!(sum>0.))return glow;
  for(int i=0;i<looks;i++){
    vec2 u=sequence(dim+9100u+uint(i)),spot=sequence(dim+9200u+uint(i));
    float x=(float(i)+sequence(dim+9002u).x)/float(looks)*sum,w=0.,a1=0.,b1=0.;int j=0,last=-1;
    for(;j<n;j++){
      float q=fogPromise(j,o,d,a,b);
      if(q<=0.)continue;
      last=j;w=q;a1=a;b1=b;
      if(x<q)break;
      x-=q;
    }
    if(last<0)continue;
    j=last;Lamp lamp=lamps[j];vec3 v=lamp.p-o;float t,chance;
    if(lamp.spare==3.){
      float from=fogDeep(a1),all_=fogDeep(b1)-from;
      if(all_<=1e-7)continue;
      t=fogReach(from+u.x*all_);chance=0.;
      vec3 tint;float here=fogAt(o+d*t,tint);chance=here/all_;
    }else{
      float mid=dot(v,d),h=sqrt(max(sq(.3*lamp.r)+1e-6,dot(v,v)-mid*mid)),p0=atan(a1-mid,h),p1=atan(b1-mid,h),s=h*tan(mix(p0,p1,u.x));
      t=clamp(mid+s,a1,b1);chance=h/((p1-p0)*(h*h+s*s));
    }
    vec3 p=o+d*t,tint;float thick=fogAt(p,tint);
    if(thick<=0.||!(chance>0.))continue;
    vec3 to=lamp.p-p;float inside=lamp.spare==2.?lamp.r:0.,power=1.;
    if(lamp.spare==2.)power=beamShare(lamps[j+AXES],normalize(-to));
    else if(lamp.spare==4.)power=coneShare(lamps[j+AXES],normalize(-to));
    if(lamp.spare==1.){
      Lamp e=lamps[j+AXES];to+=e.p*(spot.x-.5)+e.c*(spot.y-.5);
      power=abs(dot(normalize(cross(e.p,e.c)),normalize(to)))*softEdge(spot-.5);
    }else{float f=TAU*spot.y;to+=basis(normalize(to),vec3(cos(f),sin(f),0.))*(lamp.r*sqrt(spot.x));}
    if(power<=0.)continue;
    float far=length(to);vec3 l=to/far;
    power*=exp(-fogDeep(t))*darkness(o,d,t)/max(sq(far),sq(lamp.r));
    if(!clearRay(p,l,far-inside))continue;
    glow+=lamp.c*tint*(power*thick*mistPhase(dot(l,d)) LEFT*sum/(w*chance*float(looks)));
  }
  return glow;
}
// A candle flame is a thin cloud of glowing soot. What the eye gets is the sum
// along its ray, so the sides are soft and the middle is bright. Above the
// wick it is dark, at the foot it burns blue. The lamp in it lights the room.
vec3 flameLight(vec3 o,vec3 d,float far){
  vec3 sum=vec3(0);TongueBuf all=TongueBuf(NIGHT.flame);
  for(int i=0;i<NIGHT.flames;i++){
    Tongue f=all.v[i];vec3 mid=f.at+vec3(.5*f.lean.x,.5*f.tall,.5*f.lean.y),v=mid-o;
    float along=dot(v,d),R=.62*f.tall+length(f.lean);vec3 off=v-d*along;float q=R*R-dot(off,off);
    if(q<=0.||along+R<0.||f.level<=0.)continue;
    q=sqrt(q);float a=max(0.,along-q),b=min(far,along+q);
    if(b<=a)continue;
    vec3 add=vec3(0);float shift=sequence(9300u+uint(i)).x;
    for(int k=0;k<18;k++){
      vec3 p=o+d*(a+(b-a)*(float(k)+shift)/18.)-f.at;
      float y=p.y/f.tall;
      if(y<=-.04||y>=1.)continue;
      float up=max(y,0.);p.xz-=f.lean*up*up;
      // A drop: round below, drawn out to a point.
      float w=.150*f.tall*sqrt(sat((up+.045)*3.6))*pow(1.-up,.66)*(1.+.5*up*(1.-up));
      float r=length(p.xz)/max(1e-6,w);
      if(r>=1.)continue;
      float body=(1.-r*r);
      // The soot only starts to glow above the wick. The core there is dark.
      float lit=sat((up-.10)/.30),core=1.-.85*exp(-sq(r/.55))*(1.-sat((up-.16)/.26));
      vec3 hot=mix(vec3(1.,.27,.030),vec3(1.,.60,.20),sat(1.35*body*lit)*(1.-.45*up));
      add+=hot*(body*lit*lit*core*(1.15-.65*up));
      add+=vec3(.004,.012,.045)*(1.-lit)*smoothstep(.35,.95,r)*sat(up*14.+.4);
    }
    sum+=add*(f.level*NIGHT.gain*(b-a)/(18.*.145*f.tall));
  }
  return sum;
}
// Wax lets light in. Near the flame it glows from inside, the less the deeper.
vec3 waxGlow(vec3 p){
  vec3 sum=vec3(0);TongueBuf all=TongueBuf(NIGHT.flame);
  for(int i=0;i<NIGHT.flames;i++){
    Tongue f=all.v[i];float drop=f.at.y-p.y,near=length(p.xz-f.at.xz);
    if(near>4.*f.tall||drop<-f.tall||drop>6.*f.tall)continue;
    float way=length(vec2(near,max(0.,drop)+.1*f.tall))/f.tall;
    sum+=vec3(1.,.36,.075)*f.level*(.80*exp(-2.1*way)+.20*exp(-.75*way));
  }
  return sum*NIGHT.gain*.55;
}
// Stars are points. Each is drawn as a soft spot as wide as a pixel, so its
// light is the same at every size of the picture and never falls between two
// rays. They stand in a table over the round of the sky, seen from above.
vec3 starLight(vec3 d){
  if(NIGHT.stars==0||d.y<=0.)return vec3(0);
  int n=NIGHT.side;vec2 at=(d.xz/sqrt(1.+d.y)*.5+.5)*float(n);ivec2 q=clamp(ivec2(at),ivec2(0),ivec2(n-1));
  U32Buf cells=U32Buf(NIGHT.cell);SparkBuf all=SparkBuf(NIGHT.star);int c=q.x+n*q.y;
  float pixel_=F.lens/float(F.W),s=clamp(.62*pixel_,1e-5,.0030);vec3 sum=vec3(0);
  for(uint i=cells.d[c];i<cells.d[c+1];i++){
    Spark k=all.v[i];vec3 off=k.way-d;float wide=s*k.wide,x=dot(off,off)/(2.*wide*wide);
    if(x<9.)sum+=k.light*(exp(-x)/(TAU*wide*wide));
  }
  return sum*smoothstep(0.,.03,d.y);
}
// The moon: a picture of its face, lit from the side on which the sun is.
bool moonSeen(vec3 d,out vec3 light){
  light=vec3(0);if(NIGHT.moon<0)return false;
  vec2 x=vec2(dot(d,NIGHT.east),dot(d,NIGHT.north))/NIGHT.wide;float r2=dot(x,x);
  if(r2>=1.||dot(d,NIGHT.toward)<=0.)return false;
  FBuf map=FBuf(NIGHT.face);vec2 at=(x*.5+.5)*511.;ivec2 i=min(ivec2(at),ivec2(510));vec2 f=at-vec2(i);int j=i.x+512*i.y;
  light=NIGHT.shine*mix(mix(map.f[j],map.f[j+1],f.x),mix(map.f[j+512],map.f[j+513],f.x),f.y);
  return true;
}

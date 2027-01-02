// Rain, broken water and turning beams for the film renderer.
// How much of a turning lamp reaches direction l (lamp towards the point).
float beamShare(Lamp axis,vec3 l){
  float edge=axis.r;
  return smoothstep(edge,mix(edge,1.,.75),dot(l,axis.p));
}
// Fall speed of a raindrop of diameter mm in still air, m/s.
// Atlas, Srivastava and Sekhon, 1973.
float fallSpeed(float mm){return max(.4,9.65-10.3*exp(-.6*mm));}
// Rings from drops landing on water. Each cell takes one hit per beat. The
// ripple train spreads at the speed of short capillary waves and fades.
vec2 dropRings(vec2 p,float t,float width){
  vec2 sum=vec2(0);
  for(int l=0;l<3;l++){
    float size=.075+.045*float(l),beat=.55+.17*float(l);
    vec2 q=p*(1./size)+vec2(17.3,5.1)*float(l),c=floor(q);
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
      vec2 cell=c+vec2(i,j);
      uint h=hash(uint(int(cell.x))*7919u+uint(int(cell.y))*104729u+uint(l)*31u);
      float clock=t/beat+r01(h),turn=floor(clock),age=(clock-turn)*beat;
      uint g=hash(h+uint(int(turn))*2654435u);
      if(r01(g+3u)>F.rain)continue;
      vec2 d=(q-cell-vec2(r01(g),r01(g+1u)))*size;
      float r=length(d)+.0001,front=.27*age,spread=.0045+.028*age;
      float x=(r-front)/spread;
      if(abs(x)>3.)continue;
      float k=TAU/(.0085+.018*age);
      float fade=1.-smoothstep(.6,2.4,width*k);
      sum+=d/r*(fade*.62*r01(g+2u)*exp(-x*x-6.5*age)*sin(k*(r-front))*smoothstep(0.,.02,age));
    }
  }
  return sum;
}
// White water. Foam is a raft of bubbles: thin bright walls around dark
// holes, at every size from a hand to a grain of rice. Fresh foam fills the
// holes, old foam keeps only the walls. Cells after Worley, 1996.
// Returns how far the point is from a wall, and the direction away from it.
vec3 bubble(vec2 p,uint salt){
  vec2 c=floor(p),f=p-c,near=vec2(9.),next=vec2(9.);float d1=99.,d2=99.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 q=vec2(x,y);
    uint h=hash(uint(int(c.x)+x)*7919u+uint(int(c.y)+y)*104729u+salt);
    vec2 r=q+.12+.76*vec2(r01(h),r01(h+1u))-f;float d=dot(r,r);
    if(d<d1){d2=d1;next=near;d1=d;near=r;}else if(d<d2){d2=d;next=r;}
  }
  vec2 away=next-near;float l=max(1e-4,length(away));
  return vec3(.5*dot(near+next,away)/l,-away/l);
}
// Cover of foam, and the slope of its surface. amount is the freshness from
// the folding of the waves, width the footprint of the ray in metres.
vec3 froth(vec2 p,float amount,float width){
  // A storm leaves old foam on the water, combed into lines by the wind.
  if(F.rain>0.){
    vec2 q=vec2(-.47*p.x+.88*p.y,.88*p.x+.47*p.y);
    float line=relief(vec3(q,2.),vec3(.35,2.3,1.),width).w+.6*relief(vec3(q,5.),vec3(1.1,6.1,1.),width).w;
    amount=max(amount,.34*F.rain*smoothstep(.10,.62,line));
  }
  if(amount<=.004)return vec3(0);
  // Eddies pull the raft into arms and streaks before the bubbles are drawn.
  vec4 swirl=relief(vec3(p,1.),vec3(2.1,2.6,1.),width),eddy=relief(vec3(p,6.),vec3(7.3,8.1,1.),width);
  p+=.10*vec2(swirl.w,-swirl.x*.25)+.030*vec2(eddy.w,eddy.x*.09);
  float torn=relief(vec3(p,3.),vec3(5.1,1.7,1.),width).w+.55*relief(vec3(p,9.),vec3(17.,9.,1.),width).w+.3*relief(vec3(p,5.),vec3(47.,39.,1.),width).w;
  // Thin rafts reach far beyond the breaker, so the edge never ends in a line.
  float fresh=clamp(amount*(1.+1.5*torn)+.16*torn*smoothstep(.0,.2,amount),0.,1.);
  if(fresh<=0.)return vec3(0);
  float bare=1.;vec2 slope=vec2(0);
  for(int l=0;l<4;l++){
    float size=.115*pow(.40,float(l)),wall=mix(.022,.24,fresh*fresh)*(1.+.25*float(l));
    float keep=1.-smoothstep(.22,.8,width/size);
    vec3 b=keep>0.?bubble(p/size+7.7*float(l),uint(l)*6151u):vec3(1.,0,0);
    float soft=.05+.6*width/size;
    float line=1.-smoothstep(wall-soft,wall+soft,b.x);
    // Bubbles too small to see count by the share of the area they cover.
    line=mix(min(1.,3.2*wall),line,keep);
    float share=(l==0?.62:l==1?.56:l==2?.50:.44)*smoothstep(.02+.07*float(l),.62+.10*float(l),fresh);
    bare*=1.-line*share;
    slope+=b.yz*(line*share*keep*.55);
  }
  float cover=1.-bare;
  // The freshest crest is packed solid.
  cover=mix(cover,1.,.45*smoothstep(.78,1.,fresh));
  return vec3(cover*smoothstep(0.,.42,fresh),slope);
}
// Falling rain between the lens and what it sees. Drops stay in place in
// their own falling frame, so the shutter alone draws the streaks. A drop
// bends in light from a wide cone ahead (Garg and Nayar, 2004), which is why
// it shows against dark water and flares in front of a lamp.
vec3 rainfall(vec3 c,vec3 o,vec3 d,float distance){
  float flat2=dot(d.xz,d.xz);
  if(F.rain<=0.||flat2<.0004)return c;
  vec3 ahead=.55*environment(normalize(d+vec3(0,.45,0)))+.35*environment(vec3(0,1,0));
  float drops=620.*F.rain,step_=F.keySoft;
  for(int k=0;k<17;k++){
    float r=.33*pow(1.40,float(k)),deep=.336*r;
    vec2 e=o.xz-F.cam.xz;
    float b=dot(e,d.xz),t=(-b+sqrt(max(0.,b*b-flat2*(dot(e,e)-r*r))))/flat2;
    if(t>=distance)break;
    vec3 p=o+d*t;
    float around=atan(p.x-F.cam.x,p.z-F.cam.z)*r+.11*p.y;
    float H=.46,wide=max(.03,1./(drops*deep*H)),many=drops*deep*H*wide;
    float column=floor(around/wide);
    uint h=hash(uint(int(column))*6271u+uint(k)*977u);
    float mm=.9+3.1*pow(r01(h+9u),3.),v=fallSpeed(mm);
    float y=p.y+v*F.time+97.*r01(h),row=floor(y/H);
    uint g=hash(h+uint(int(row))*15731u);
    float size=mm*.001,wideDrop=max(size,.9*t*F.lens/float(F.W));
    // Far drops are too many and too fine to see one by one. They add up to
    // an even veil, so use the share they cover on average.
    float veil=smoothstep(7.,17.,r);
    if(veil>0.){
      float s=.0019,run=max(s,7.*step_);
      float mean=many*(s/wideDrop)*min(1.,s/run)*min(1.,1.94*wideDrop/wide)*min(1.,run/H);
      c=mix(c,ahead,min(1.,mean*veil));
      if(veil>=1.)continue;
    }
    float x=(around/wide-column-.5)*wide-(r01(g)-.5)*max(0.,wide-2.*wideDrop);
    float streak=max(size,v*step_),up=fract(y/H)*H-r01(g+1u)*(H-streak);
    if(up<0.||up>streak)continue;
    float cover=many*(size/wideDrop)*min(1.,size/streak)*(1.-veil)*(1.-smoothstep(.35,.62,abs(x)/wideDrop));
    if(cover<=0.)continue;
    vec3 light=ahead;
    for(int j=0;j<F.nLamps;j++){
      Lamp lamp=lamps[j];
      if(lamp.spare==1.)continue;
      vec3 away=p-lamp.p;float d2=max(dot(away,away),sq(lamp.r));vec3 l=away*inversesqrt(d2);
      float share=lamp.spare==2.?beamShare(lamps[j+AXES],l):1.;
#ifdef LIGHTS
      if(lamp.spare==4.)share=coneShare(lamps[j+AXES],l);
#endif
      if(share<=0.)continue;
      float gg=.72,phase=(1.-gg*gg)/(4.*PI*pow(1.+gg*gg+2.*gg*dot(l,d),1.5));
      light+=lamp.c*(share*phase/d2);
    }
    c=mix(c,light,min(1.,cover));
  }
  return c;
}
// Light scattered to the eye from inside a turning beam. Points are placed
// evenly in angle as seen from the lamp (Kulla and Fajardo, 2012) and each
// one checks that the lamp can see it, so window bars cut dark shafts.
vec3 beamGlow(vec3 eye,vec3 ray,float depth,uint dim){
  vec3 sum=vec3(0);
  for(int j=0;j<F.nLamps;j++){
    Lamp lamp=lamps[j];
#ifdef LIGHTS
    if(lamp.spare!=2.&&lamp.spare!=4.)continue;
#else
    if(lamp.spare!=2.)continue;
#endif
    vec3 v=lamp.p-eye;
    float along=dot(ray,v),h=sqrt(max(.0004,dot(v,v)-along*along));
#ifdef LIGHTS
    float from=0.,to=depth;
    if(lamp.spare==4.&&!inCone(lamp,lamps[j+AXES],eye,ray,from,to))continue;
    float a=atan(from-along,h),b=atan(to-along,h);
#else
    float a=atan(-along,h),b=atan(depth-along,h);
#endif
    for(int i=0;i<4;i++){
      float u=(float(i)+sequence(dim+uint(j)).x)*.25,angle=mix(a,b,u);
      float s=h*tan(angle),t=along+s,d2=h*h+s*s;
      vec3 p=eye+ray*t,l=(p-lamp.p)*inversesqrt(d2);
#ifdef LIGHTS
      float share=lamp.spare==4.?coneShare(lamps[j+AXES],l)*darkness(eye,ray,t)*fogLeft(eye,ray,t):beamShare(lamps[j+AXES],l)*darkness(eye,ray,t)*fogLeft(eye,ray,t);
#else
      float share=beamShare(lamps[j+24],l);
#endif
      if(share<=0.||d2<sq(lamp.r))continue;
      if(!clearRay(p,-l,sqrt(d2)-lamp.r))continue;
      // Mist drops throw most light forward and a little everywhere.
      float mu=-dot(l,ray),gg=.68;
      float phase=.82*(1.-gg*gg)/(4.*PI*pow(1.+gg*gg-2.*gg*mu,1.5))+.18/(4.*PI);
      sum+=lamp.c*(share*phase*F.fog*exp(-F.fog*(t+sqrt(d2)))*(b-a)/h*.25 LEFT);
    }
  }
  return sum;
}

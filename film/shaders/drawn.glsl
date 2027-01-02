// Drawn looks. One finish for all of them: a look is a mix of the same few means, which are
// flat colour, light in steps, ink lines, dots, strokes, paper and paint. It works on what
// the light program knows about each point (colour of the thing, direction of its surface,
// distance), so every scene and every person can be drawn in every look.
// 1 anime, 2 cartoon, 3 comic, 4 manga, 5 pencil, 6 watercolour, 7 oil, 8 pixels, 9 cutout,
// 10 charcoal, 11 cel: a modelled figure with steps of light.
// Lines: a second difference finds the edge of a thing, not a slope (Marr and Hildreth, 1980).
// Paint: each point takes the calmest of the areas around it (Kuwahara and others, 1976).
struct Spot { vec3 n; float z; vec3 al; vec3 c; };
Spot spotAt(ivec2 p){
  p=clamp(p,ivec2(0),ivec2(F.W,F.H)-1);int i=p.y*F.W+p.x;Spot s;vec4 g=aux[i]/float(n);
  s.n=g.xyz;s.z=g.w;s.al=aux2[i].rgb/float(n);
  // Where there is hair, this is what lies behind it.
  s.c=(step_<0?pyr[F.W*F.H+i].rgb:pyr[i].rgb)*F.exposure;return s;
}
// Hair lies in a layer of its own. Here it becomes locks: its light is gathered along the
// strands, so single hairs melt into the shapes that somebody with a brush would draw.
bool layered(){return step_<0;}
float hairCover(ivec2 p){if(!layered())return 0.;p=clamp(p,ivec2(0),ivec2(F.W,F.H)-1);return prevAcc[F.W*F.H+p.y*F.W+p.x].z;}
struct Lock { vec3 c; float a; vec2 go; };
Lock lockAt(ivec2 p,float reach){
  Lock l=Lock(vec3(0),0.,vec2(0,1));if(!layered())return l;vec4 around=hairAround(p);if(around.z<=0.)return l;
  int area=F.W*F.H;l.go=wayOf(around.xy);vec3 c=vec3(0);float cover=0.,all=0.,own=0.;
  for(int row=-1;row<=1;row++)for(int side=-1;side<=1;side+=2){
    vec2 go=l.go*float(side),at=vec2(p)+.5+vec2(-l.go.y,l.go.x)*float(row)*max(1.,reach*.09);
    for(int i=side<0?1:0;i<=12;i++){
      ivec2 q=ivec2(floor(at));if(!within(q))break;int j=q.y*F.W+q.x;vec4 w=prevAcc[area+j];float u=float(i)/12.,k=exp(-2.2*u*u)*(row==0?1.:.55);
      c+=k*w.z*prevAcc[j].rgb;own+=k*w.z;cover+=k*w.z;all+=k;
      if(w.z>0.){vec2 t=wayOf(w.xy);go=normalize(go+(dot(t,go)<0.?-t:t)*.5);}
      at+=go*reach/12.;
    }
  }
  l.c=c/max(own,1e-5)*F.exposure;l.a=cover/max(all,1e-5);return l;
}
// The middle colour of the hair in a wide circle, which says what counts as light and dark in it.
vec3 hairMiddle(ivec2 p,float wide){
  vec3 c=vec3(0);float w=0.;
  for(int i=0;i<40;i++){float a=float(i)*2.39996,r=sqrt((float(i)+.5)/40.)*wide;ivec2 q=p+ivec2(vec2(cos(a),sin(a))*r);if(!within(q))continue;int j=q.y*F.W+q.x;float k=prevAcc[F.W*F.H+j].z;c+=k*prevAcc[j].rgb;w+=k;}
  return c/max(w,1e-4)*F.exposure;
}
vec3 hairWhole(){
  vec3 c=vec3(0);float w=0.;
  for(int y=0;y<14;y++)for(int x=0;x<14;x++){ivec2 q=ivec2((float(x)+.5)*float(F.W)/14.,(float(y)+.5)*float(F.H)/14.);int j=q.y*F.W+q.x;float k=prevAcc[F.W*F.H+j].z;c+=k*prevAcc[j].rgb;w+=k;}
  return c/max(w,1e-4)*F.exposure;
}
bool open_(Spot s){return dot(s.n,s.n)<.05||s.z>400.;}   // the sky has no surface
float paperGrain(vec2 q){return .60*valueNoise(q*.22,11u)+.40*valueNoise(q*.55,12u);}
// How much ink lies here. wide: half the width of the line in points of the picture.
float inkAt(ivec2 p,float wide,float inner,uint boil){
  vec2 shake=boil==0u?vec2(0):(vec2(valueNoise(vec2(p)*.035,40u+boil),valueNoise(vec2(p)*.035,50u+boil))-.5)*2.6*wide;
  p+=ivec2(round(shake));Spot m=spotAt(p);float sum=0.;int r=max(1,int(ceil(wide)));
  const ivec2 way[4]=ivec2[4](ivec2(1,0),ivec2(0,1),ivec2(1,1),ivec2(1,-1));
  for(int k=0;k<4;k++){
    ivec2 d=way[k]*(k<2?r:max(1,int(round(float(r)*.71))));Spot a=spotAt(p+d),b=spotAt(p-d);
    bool sa=open_(a),sb=open_(b),sm=open_(m);
    if(sm&&sa&&sb)continue;
    float z=min(m.z,min(a.z,b.z)),edge=sa!=sb||sm!=(sa&&sb)?1.:smoothstep(.012,.04,abs(a.z+b.z-2.*m.z)/max(z,.05));
    // Fine things such as hair would be all edges: where many things cross, only the outline counts.
    float fold=sa||sb?0.:smoothstep(.45,1.05,1.-dot(normalize(a.n+1e-5),normalize(b.n+1e-5)));
    vec3 la=log(a.al+.03),lb=log(b.al+.03);float paint=smoothstep(.55,1.3,length(la-lb));
    sum=max(sum,max(edge,inner*max(.45*fold,.9*paint)));
  }
  if(layered()){float h=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)h=max(h,hairCover(p+ivec2(x,y)*(r+1)));sum*=1.-smoothstep(.02,.22,h);}
  return sum;
}
// The thing's own colour without its fine pattern, and the light on it, both from the calm
// neighbours that belong to the same surface.
void calm(ivec2 p,int r,out vec3 al,out float light,out Spot m){
  m=spotAt(p);al=vec3(0);light=0.;float w=0.;vec3 nm=normalize(m.n+1e-5);
  for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){
    Spot s=spotAt(p+ivec2(x,y)*r);if(open_(s)!=open_(m))continue;
    float k=exp(-float(x*x+y*y)*.22)*exp(-abs(s.z-m.z)/(m.z*.012+.004))*mix(.25,1.,smoothstep(.3,.9,dot(normalize(s.n+1e-5),nm)))*exp(-length(log(s.al+.03)-log(m.al+.03))*1.1);
    al+=k*s.al;light+=k*energy(s.c)/max(.035,energy(s.al));w+=k;
  }
  al/=max(w,1e-6);light/=max(w,1e-6);
}
// One colour for one thing, as somebody would mix it once: the middle of a wide circle, asking
// only points that are nearly the same colour and belong to the same surface.
vec3 flatColour(ivec2 p,Spot m,vec3 al,float reach){
  vec3 sum=al*1.5;float w=1.5;
  for(int i=0;i<30;i++){
    float a=float(i)*2.39996,r=sqrt((float(i)+.5)/30.)*reach;Spot s=spotAt(p+ivec2(vec2(cos(a),sin(a))*r));if(open_(s))continue;
    float d=length(log(s.al+.03)-log(al+.03)),k=exp(-d*d*8.)*exp(-abs(s.z-m.z)/(m.z*.04+.01));sum+=k*s.al;w+=k;
  }
  return sum/w;
}
// How bright this picture is lit on the whole, in stops, so that shadow means shadow in every
// scene. Asked at the same hundred places for every point.
float keyLight(){
  float sum=0.,w=0.;
  for(int y=0;y<8;y++)for(int x=0;x<12;x++){Spot s=spotAt(ivec2((float(x)+.5)*float(F.W)/12.,(float(y)+.5)*float(F.H)/8.));if(open_(s))continue;float l=log2(max(1e-4,energy(s.c)/max(.035,energy(s.al))));sum+=clamp(l,-7.,3.);w+=1.;}
  return w<4.?0.:clamp(sum/w+.45,-5.,1.2);
}
vec3 vivid(vec3 c,float k){float y=energy(c);return max(vec3(0),y+(c-y)*k);}
vec3 show(vec3 c){c=clamp(c,0.,1.);return mix(12.92*c,1.055*pow(c,vec3(1./2.4))-.055,greaterThan(c,vec3(.0031308)));}
float stepped(float x,float edge,float soft){return smoothstep(edge-soft,edge+soft,x);}
// Dots on a turned grid: dark 0 to 1 gives their size.
float dots(vec2 q,float turn,float cell,float dark){
  float c=cos(turn),s=sin(turn);vec2 g=mat2(c,-s,s,c)*q/cell;vec2 f=fract(g)-.5;float r=sqrt(clamp(dark,0.,1.)/PI)*1.06,l=length(f);
  // Past half, the gaps between the dots are what is left.
  float soft=.9/cell;return dark>.995?1.:1.-smoothstep(r-soft,r+soft,l);
}
float strokes(vec2 q,float turn,float gap,float dark,uint seed){
  float c=cos(turn),s=sin(turn);vec2 g=vec2(c*q.x+s*q.y,-s*q.x+c*q.y);g.y+=2.2*gap*(valueNoise(g*vec2(.012,.05),seed)-.5);
  float row=floor(g.y/gap),f=abs(fract(g.y/gap)-.5)*2.,press=.55+.45*valueNoise(vec2(g.x*.02,row*7.1),seed+3u),wide=dark*(.72*press);
  return (1.-smoothstep(wide-.10,wide+.28,f))*smoothstep(.10,.35,press*dark+.12);
}
vec3 oilAt(ivec2 p,int r){
  // Four areas around the point; the one whose colours differ least wins softly.
  vec3 best=vec3(0);float all=0.;
  for(int k=0;k<4;k++){
    ivec2 o=ivec2((k&1)*2-1,(k>>1)*2-1);vec3 m=vec3(0),v=vec3(0);float c=0.;
    for(int y=0;y<=r;y+=max(1,r/4))for(int x=0;x<=r;x+=max(1,r/4)){ivec2 q=clamp(p+o*ivec2(x,y),ivec2(0),ivec2(F.W,F.H)-1);vec3 s=pyr[q.y*F.W+q.x].rgb*F.exposure;s=s/(1.+s);m+=s;v+=s*s;c+=1.;}
    m/=c;v=max(vec3(0),v/c-m*m);float w=1./(1e-5+pow(dot(v,vec3(1)),2.)*4e3+.02);best+=w*m;all+=w;
  }
  best/=all;return best/max(vec3(.02),1.-best);
}
// Hair for the looks with flat colour and for those in black and white. Gives how much of
// the point it takes; c comes back painted.
float hairInk(ivec2 p,int look,float unit,float wide,inout vec3 c){
  Lock l=lockAt(p,(look==11?9.:16.)*unit);if(l.a<=.02)return 0.;
  vec3 mid=hairMiddle(p,70.*unit);float y=energy(mid),here=energy(l.c)/max(y,1e-4);vec3 whole=hairWhole();mid=whole*mix(1.,clamp(y/max(energy(whole),1e-4),.55,1.5),.30);y=energy(mid);vec2 across=vec2(-l.go.y,l.go.x);
  float edge=look==11?.10:.05,a=smoothstep(.40-edge,.40+edge,l.a);
  // Dark gaps between locks, and the outline of the whole.
  float left_=energy(lockAt(p+ivec2(round(across*2.2*unit)),12.*unit).c),right_=energy(lockAt(p-ivec2(round(across*2.2*unit)),12.*unit).c);
  float gap=smoothstep(.10,.30,(.5*(left_+right_)-energy(l.c))/max(y,1e-4)),rim=1.-smoothstep(.02*wide+.52,.60+.05*wide,l.a);
  float shadow=1.-stepped(here,look==1?.60:.74,.06),shineband=stepped(here,1.62,.10);
  vec3 base=vivid(mid/max(y,1e-4)*clamp(pow(y,.72)*.85,.035,.62),look==2||look==3?1.5:1.3);
  if(look==4){float t=max(max(.0,1.-shineband*.96),0.);c=vec3(mix(.97,.05,t));c=mix(c,vec3(.97),.55*gap*(1.-shineband)*step(.5,t)*.0);return a;}
  if(look==3){c=show(base)*mix(vec3(1),vec3(.42,.36,.55),shadow);c=mix(c,min(vec3(1),show(base*2.6+.03)),shineband);c=mix(c,vec3(.03,.028,.04),max(gap*.95,rim));return a;}
  vec3 o=base*mix(vec3(1),look==2?vec3(.50,.45,.62):vec3(.56,.48,.66),shadow);o=mix(o,min(vec3(1),base*2.3+vec3(.030,.026,.030)),shineband*(look==9?.5:.9));
  c=show(mix(o,look==2?vec3(.012):base*vec3(.16,.13,.18),max(gap*(look==9?.25:.75),rim*(look==9?0.:.95))));return a;
}
vec3 drawn(ivec2 p,int look,int pack){
  float much=float(pack&255)/127.,bold=float((pack>>8)&255)/64.,size_=float((pack>>16)&255)/64.;uint boil=uint(pack>>24)&127u;
  float unit=float(F.H)/720.*max(.25,size_);vec2 q=vec2(p);
  if(look==8){
    // Pixels: a small picture with few colours, one dot of outline, shown large.
    int cell=max(2,int(round(float(F.H)/180.*size_)));ivec2 g=p/cell,m=g*cell+cell/2;vec3 c=vec3(0);float w=0.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){Spot s=spotAt(m+ivec2(x,y)*max(1,cell/3));c+=s.c/(1.+.35*s.c);w+=1.;}
    c=show(vivid(c/w*1.25,1.25));const int bayer[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);float d=(float(bayer[(g.y&3)*4+(g.x&3)])+.5)/16.-.5;
    vec3 steps_=vec3(7,7,6);c=floor(c*steps_+.5+d*.62)/steps_;
    float ink=0.;Spot a=spotAt(m);for(int k=0;k<4;k++){ivec2 o=ivec2(k<2?k*2-1:0,k<2?0:k*2-5)*cell;Spot b=spotAt(m+o);if(open_(b)&&!open_(a)||(!open_(a)&&b.z-a.z>a.z*.035))ink=1.;}
    return mix(c,c*.28,ink*min(1.,bold));
  }
  vec3 al;float light;Spot m;calm(p,max(1,int(round(unit*1.3))),al,light,m);bool sky=open_(m);
  float wide=max(.6,unit*1.25*bold);float shine=0.;
  // Light in steps. One stop under the key light the shadow begins.
  float key=keyLight(),lit=log2(max(light,1e-4))-key;light*=exp2(-key);
  if(!sky&&look!=11)al=flatColour(p,m,al,30.*unit);
  if(look==1||look==2||look==9||look==11){
    float a=stepped(lit,-1.05,look==11?.34:.10),b=stepped(lit,-2.9,look==11?.5:.14);vec3 shade=look==2?vec3(.60,.55,.70):look==9?vec3(.70,.67,.74):vec3(.66,.57,.74),deep=look==2?vec3(.30,.26,.42):vec3(.40,.34,.52);
    vec3 base=vivid(al,look==1?1.06:look==2?1.42:look==9?1.12:1.10)*(look==11?1.:1.16);base=look==11?mix(base,m.al,.55):base;base=base/max(1.,.95*max(base.r,max(base.g,base.b)))*1.02;
    vec3 c=base*mix(deep,mix(shade,vec3(1),a),b);
    if(sky){c=vivid(m.c/(1.+.45*m.c)*1.3,1.15);if(look==2||look==9)c=floor(c*9.+.5)/9.;}
    else if(look==1||look==11)shine=max(0.,energy(m.c)*exp2(-key)-1.6*light*energy(al)-(look==1?.55:.12)),c+=vec3(1.,.97,.92)*smoothstep(.16,.24,shine)*.34;
    if(look==9){
      // Cut paper: every sheet throws a soft shadow on the one behind it, and has fibres.
      float over=0.;for(int k=1;k<=6;k++){Spot s=spotAt(p-ivec2(round(vec2(.72,1.)*float(k)*unit*1.6)));if(!open_(s)&&(sky||m.z-s.z>.035*s.z))over=max(over,1.-float(k)/7.);}
      c*=1.-.46*over;c=show(c);vec3 h;float over2=hairInk(p,look,unit,wide,h);c=mix(c,h,over2);return c*(.95+.10*paperGrain(q/unit*1.1));
    }
    float ink=inkAt(p,look==2?wide*1.7:wide,look==11?.35:.62,boil);
    c=show(mix(c,look==2?vec3(.012):c*vec3(.16,.10,.12),min(1.,ink*(look==11?.7:.94))));vec3 h;float over=hairInk(p,look,unit,wide,h);return mix(c,h,over);
  }
  float stuff=sky?1.:smoothstep(.012,.30,energy(al)),shade1=sky?1.:stepped(lit,-1.15,look==4||look==3?.07:.5),shade2=sky?1.:stepped(lit,-3.,look==4||look==3?.1:.7);
  float grey=sky?.97:clamp(mix(.10,1.,pow(stuff,.62))*mix(.45,1.,shade2)*mix(.66,1.,shade1),0.,1.);
  if(look==3){
    float a=stepped(lit,-1.0,.08);vec3 base=sky?vivid(m.c/(1.+.4*m.c)*1.25,1.5):vivid(al*1.25,1.45);base=show(base);
    float dark=sky?.12:clamp(.50-.42*(lit+1.7),0.,.66);float d=dots(q,.26,4.6*unit,dark*(1.-.35*a));
    vec3 c=base*mix(vec3(1),vec3(.45,.40,.62),d);c*=vec3(.985,.965,.91)*(.985+.03*paperGrain(q/unit));
    float ink=inkAt(p,wide*1.55,.9,boil),black=1.-stepped(grey,.16,.03);c=mix(c,vec3(.03,.028,.04),max(ink,sky?0.:black*.96));vec3 h;float over=hairInk(p,look,unit,wide,h);return mix(c,h,over);
  }
  if(look==4){
    // Ink, white paper and three screens of dots.
    float ink=inkAt(p,wide*1.15,.9,boil);float t=grey+.02*(paperGrain(q/unit)-.5);float black=1.-stepped(t,.20,.02);
    float screen=t>.84?0.:t>.60?.17:t>.40?.36:.60;float d=screen>0.?dots(q,.785,(screen>.5?3.0:3.4)*unit,screen):0.;
    vec3 c=vec3(mix(.97,.045,max(max(ink,black),d))),h;float over=hairInk(p,look,unit,wide,h);return mix(c,h,over);
  }
  if(look==5||look==10){
    Lock l=lockAt(p,10.*unit);float over=smoothstep(.25,.6,l.a);
    if(over>0.){float y=energy(hairMiddle(p,70.*unit)),here=energy(l.c)/max(y,1e-4);grey=mix(grey,clamp(pow(clamp(y,0.,1.),.42)*mix(.55,1.15,smoothstep(.45,1.9,here)),0.,1.),over);}
    float grain=paperGrain(q/unit*1.25),dark=1.-grey,ink=inkAt(p,wide*(look==5?.95:1.5),.75,boil);
    float h=0.;
    if(look==5){
      // Strokes follow the slope of the surface a little, as a hand does.
      float lean=sky?0.:clamp(m.n.x-.4*m.n.y,-1.,1.)*.45;
      h=max(h,strokes(q,.72+lean,6.2*unit,smoothstep(.14,.60,dark),21u)*.55);h=max(h,strokes(q,-.58+lean,6.6*unit,smoothstep(.42,.80,dark),22u)*.68);h=max(h,strokes(q,1.38+.5*lean,5.0*unit,smoothstep(.62,.95,dark),23u)*.84);h=max(h,.16*smoothstep(.10,.9,dark));
      if(over>0.){float turn=atan(l.go.y,l.go.x);float s1=strokes(q,turn+.06,4.6*unit,smoothstep(.05,.70,dark),24u),s2=strokes(q,turn-.07,3.4*unit,smoothstep(.45,.95,dark),25u);h=mix(h,max(max(s1*.80,s2*.95),.25*smoothstep(.2,.9,dark)),over);}
      h*=.72+.5*grain;ink*=.65+.5*grain;float g=clamp(max(h,ink*.88),0.,1.);vec3 paper=vec3(.955,.945,.915)*(.97+.05*grain);return mix(paper,vec3(.17,.17,.19),g);
    }
    float rub=smoothstep(.12,.92,dark);h=clamp(rub*1.12-.42*(1.-grain)*(1.-rub*.6),0.,1.);float g=clamp(max(h,ink*(.7+.5*grain)),0.,1.);return mix(vec3(.90,.875,.83)*(.96+.06*grain),vec3(.055,.05,.05),g);
  }
  if(look==6){
    // Water runs to the edge of a wash and leaves more pigment there; pigment settles in the
    // hollows of the paper, and the light places stay paper.
    vec2 flow=(vec2(valueNoise(q/unit*.021,31u),valueNoise(q/unit*.021,32u))-.5)*9.*unit;ivec2 w=p+ivec2(flow);vec3 c=oilAt(w,int(5.*unit)+1);vec3 near_=oilAt(w+ivec2(int(4.*unit)+1,0),int(3.*unit)+1),low=oilAt(w+ivec2(0,int(4.*unit)+1),int(3.*unit)+1);
    c=c/(1.+.30*c);near_=near_/(1.+.30*near_);low=low/(1.+.30*low);float rim=smoothstep(.06,.34,length(log(c+.06)-log(near_+.06))+length(log(c+.06)-log(low+.06)));
    c=vivid(pow(clamp(c*1.5,0.,1.),vec3(.80)),1.28);float grain=paperGrain(q/unit*.9),pool=valueNoise(q/unit*.013,33u);vec3 dens=-log(clamp(c,.03,.985));dens*=.72+.42*pool+.34*(grain-.5);dens*=1.+.42*rim;
    vec3 o=exp(-dens)*vec3(.985,.975,.95);o*=.975+.05*grain;float ink=inkAt(p,wide*.7,.5,boil)*(.35+.5*grain)*min(1.,bold);vec2 e=min(q,vec2(F.W,F.H)-q)/unit;float border=smoothstep(4.,26.,min(e.x,e.y)+16.*(valueNoise(q/unit*.03,34u)-.5));
    return mix(vec3(.965,.955,.93),mix(show(o),vec3(.24,.20,.20),ink*.55),border);
  }
  // Oil: thick paint in dabs, with ridges that catch the light.
  int r=int(6.*unit)+2;vec3 c=oilAt(p,r);float a=valueNoise(q/unit*.11,35u),b=valueNoise(q/unit*vec2(.06,.45)+9.,36u);float here=energy(oilAt(p,r/2+1)),next=energy(oilAt(p+ivec2(1,1)*max(1,int(unit)),r/2+1));
  float ridge=clamp((here-next)*1.6,-.12,.12)+.10*(b-.5)+.05*(a-.5);c=vivid(c/(1.+.28*c)*1.18,1.22)*(1.+ridge);return show(c);
}

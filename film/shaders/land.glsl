// Land in the film renderer: what lies on a ground, worked out where a ray lands.
// film/tools/studio/ground.js writes the numbers, film/src/Land.cs hands them over.
// Every form fades out before it gets smaller than the footprint of the ray, so the
// same ground holds from a kilometre away down to a hand's breadth.
// at: slopes where rock begins, grass ends and snow slides off, and the share of sand.
// how: share of grass, craters, ripples of sand, height up to which the sand is wet.
vec3 environment(vec3 d);
bool clearRay(vec3 p,vec3 l,float distance);
layout(buffer_reference, scalar) readonly buffer LandBuf {
  int across,along;vec2 low;float cells,snow,green,band_,layers,stones,rise;
  vec4 at,how;vec3 grass,dry,soil,rock,deep,sand,white;uvec2 grid[];
};
// The numbers of one corner: painted grass, soil, rock, sand and snow from -1 to 1,
// then how deep the place lies between its neighbours, water that ran, earth that settled.
struct Ground { vec4 painted; float snow,hollow,water,earth; };
Ground groundAt(LandBuf L,vec2 p){
  vec2 q=clamp((p-L.low)*L.cells,vec2(0),vec2(L.across,L.along)-1.001);
  ivec2 c=ivec2(q);vec2 f=q-vec2(c);int k=c.y*L.across+c.x;
  uvec2 g00=L.grid[k],g10=L.grid[k+1],g01=L.grid[k+L.across],g11=L.grid[k+L.across+1];
  vec4 a=mix(mix(unpackSnorm4x8(g00.x),unpackSnorm4x8(g10.x),f.x),mix(unpackSnorm4x8(g01.x),unpackSnorm4x8(g11.x),f.x),f.y);
  vec4 s=mix(mix(unpackSnorm4x8(g00.y),unpackSnorm4x8(g10.y),f.x),mix(unpackSnorm4x8(g01.y),unpackSnorm4x8(g11.y),f.x),f.y);
  vec4 u=mix(mix(unpackUnorm4x8(g00.y),unpackUnorm4x8(g10.y),f.x),mix(unpackUnorm4x8(g01.y),unpackUnorm4x8(g11.y),f.x),f.y);
  return Ground(a,s.x,s.y,u.z,u.w);
}
// Noise whose grid leans, so that no line of it runs level or straight down a wall.
const mat3 LEAN=mat3(.7637,.5265,-.3732, -.4107,.8447,.3437, .4980,-.0921,.8623);
vec4 rugged(vec3 p,vec3 freq,float width){vec4 r=relief(LEAN*p,freq,width);return vec4(r.xyz*LEAN,r.w);}
// One form of a given size: slope first, then height from -0.5 to 0.5.
vec4 lump(vec3 p,float size,float width){vec4 r=rugged(p,vec3(1./size),width);return vec4(r.xyz*size,r.w);}
// Uneven layers along one line: slope, then tone.
vec2 strata(float u,float size,uint salt,float width){
  float keep=1.-smoothstep(.22,.8,width/size);
  if(keep<=0.)return vec2(0);
  float x=u/size,i=floor(x),t=x-i;uint h=uint(int(i))*7919u+salt;
  float a=r01(h),b=r01(h+7919u);
  // Flat faces with short steps between them.
  float s=clamp((t-.62)/.38,0.,1.),k=s*s*(3.-2.*s);
  return keep*vec2((b-a)*6.*s*(1.-s)/.38,mix(a,b,k)-.5);
}
// Broken rock: every block between the joints has a face of its own (cells after Worley,
// 1996). Returns the tilt of the face and how near the next joint is.
vec4 blocks_(vec3 p,float size,float width,uint salt){
  float keep=1.-smoothstep(.14,.55,width/size);
  if(keep<=0.)return vec4(0,0,0,1);
  vec3 q=LEAN*p*vec3(1.,.62,1.)/size,c=floor(q),f=q-c,near=vec3(9),next=vec3(9);float d1=99.,d2=99.;uint id=0u;
  for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec3 o=vec3(x,y,z);uint h=hash(uint(int(c.x)+x)*7919u+uint(int(c.y)+y)*104729u+uint(int(c.z)+z)*15731u+salt);
    vec3 a=o+.08+.84*vec3(r01(h),r01(h+1u),r01(h+2u))-f;float d=dot(a,a);
    if(d<d1){d2=d1;next=near;d1=d;near=a;id=h;}else if(d<d2){d2=d;next=a;}
  }
  vec3 away=next-near;float joint=.5*dot(near+next,away)/max(1e-4,length(away));
  vec3 tilt=vec3(r01(id+3u),r01(id+4u),r01(id+5u))*2.-1.;
  return vec4(tilt*keep,mix(1.,smoothstep(.0,.07+.8*width/size,joint),keep));
}
// Stones lying on the ground: slope in the plane, height 0 to 1, and a number of its own.
vec4 pebbles(vec2 p,float size,float share,float width,uint salt){
  float keep=1.-smoothstep(.16,.55,width/size);
  if(keep<=0.||share<=0.)return vec4(0);
  vec2 q=p/size,c=floor(q);vec4 best=vec4(0);
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 cell=c+vec2(i,j);uint h=hash(uint(int(cell.x))*7919u+uint(int(cell.y))*104729u+salt);
    if(r01(h)>share)continue;
    vec2 at=q-cell-.5-.55*(vec2(r01(h+1u),r01(h+2u))-.5);
    float a=TAU*r01(h+3u),R=mix(.20,.46,sq(r01(h+4u))),l=mix(.62,1.,r01(h+5u));
    vec2 u=vec2(cos(a),sin(a)),e=vec2(dot(at,u)/l,dot(at,vec2(-u.y,u.x)));
    // A broken outline. No stone is an egg.
    float way=atan(e.y,e.x),r=length(e)/(R*(1.+.13*sin(3.*way+a)+.08*sin(5.*way-2.*a)));
    if(r>=1.)continue;
    float high=sqrt(1.-r*r)*mix(.8,1.,r01(h+6u));
    if(high<=best.z)continue;
    vec2 tilt=.5*(vec2(r01(h+7u),r01(h+8u))-.5),s=-e/(max(.28,sqrt(1.-r*r))*R)*.55+tilt;
    best=vec4(s.x/l*u+s.y*vec2(-u.y,u.x),high,r01(h+9u)+.001);
  }
  return best*vec4(keep,keep,keep,1.);
}
// Craters: a bowl, a raised rim and a thin skirt around it. Slope in the plane, then tone.
vec3 craters(vec2 p,float size,float width,uint salt){
  float keep=1.-smoothstep(.12,.45,width/size);vec3 sum=vec3(0);
  if(keep<=0.)return sum;
  vec2 q=p/size,c=floor(q);
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 cell=c+vec2(i,j);uint h=hash(uint(int(cell.x))*7919u+uint(int(cell.y))*104729u+salt);
    if(r01(h)>.62)continue;
    vec2 at=q-cell-.5-.6*(vec2(r01(h+1u),r01(h+2u))-.5);
    float R=mix(.10,.34,sq(r01(h+3u))),r=length(at)/R,old=mix(.3,1.,r01(h+4u));
    if(r>1.7)continue;
    // Depth a fifth of the width, as fresh small craters on the Moon have it.
    float slope=r<1.?.85*r:-.55*(1.7-r)/.7*(1.7-r);
    sum+=vec3(at/max(1e-4,length(at))*slope*old,(r<1.?.25*(r-.6):.2*(1.7-r))*old);
  }
  return sum*keep;
}
void landSurface(Inst obj,uint leaf,Vtx a,Vtx b,Vtx c,vec2 uv,mat3 m,vec3 d,float before,inout Surface s){
  LandBuf L=LandBuf(obj.att);
  vec3 w=vec3(1.-uv.x-uv.y,uv),p=a.p*w.x+b.p*w.y+c.p*w.z;
  if(obj.tint>1.5){
    // A blade of grass: the colour of its ground, and light shines through it.
    vec4 w1=lump(p,46.,0.),w2=lump(p+31.,9.3,0.),w3=lump(p+7.,2.1,0.),w4=lump(p+3.,.47,0.);
    float wide=.8*w1.w+.55*w2.w+.3*w3.w,own=r01(leaf/3u*7919u+11u);
    float old=sat(.34+1.05*wide+.45*w4.w+.75*(own*own-.33)+.5*smoothstep(-2.5*L.band_,.5*L.band_,p.y-L.green));
    s.diffuse=clamp(mix(L.grass,L.dry,old)*(1.35+1.0*own),vec3(0),vec3(.8));
    s.alpha=.16;s.f0=vec3(.03);s.coat=0.;s.sheet=.42;return;
  }
  // A smooth normal on flat triangles shows them along the edge of the shade. Light is
  // asked from the smooth surface instead (Hanika, "Hacking the shadow terminator", 2021).
  if(a.n!=0u){
    vec3 na=unpackN(a.n),nb=unpackN(b.n),nc=unpackN(c.n);
    vec3 off=-w.x*min(0.,dot(p-a.p,na))*na-w.y*min(0.,dot(p-b.p,nb))*nb-w.z*min(0.,dot(p-c.p,nc))*nc;
    s.p+=m*off;
  }
  vec3 n=normalize(s.n*m);float cell=1./L.cells;
  bool seen=before>=0.;
  // Many rays share a pixel and land beside each other, so a form may be drawn when it is
  // somewhat smaller than the pixel. Seen at a slant the pixel is long but not wide.
  float width=seen?(s.t+before)*F.lens/float(F.W)/clamp(.5*sqrt(float(total)),1.,3.):1e5,steep=width*pow(max(.04,-dot(s.n,d)),-.4);
  float slope=length(n.xz)/max(.06,n.y);
  Ground g=groundAt(L,p.xz);
  // Broad unevenness moves the borders. Seen only by chance, a ray does without it.
  vec4 n1=seen?lump(p,46.,steep):vec4(0),n2=seen?lump(p+31.,9.3,steep):vec4(0),n3=seen?lump(p+7.,2.1,steep):vec4(0),n4=seen?lump(p+3.,.47,steep):vec4(0),n5=seen?lump(p,.105,steep):vec4(0),n6=seen?lump(p+1.7,.026,steep):vec4(0);
  float edge=.55*n2.w+.55*n3.w+.52*n4.w+.46*n5.w+.3*n6.w,wide=.8*n1.w+.55*n2.w+.3*n3.w;
  float bed=smoothstep(.50,.80,g.water+.12*edge),hollow=g.hollow;
  // What nature would put here. A kind of its own is the paint of the object.
  float rock=smoothstep(-.035,.035,slope+.42*edge-.30*g.earth-.22*hollow-L.at.x);
  float grass=L.how.x*(1.-smoothstep(-.06,.06,slope+.50*edge-.12*g.earth-L.at.y))
    *(L.at.w<0.?smoothstep(-.45*L.band_,.45*L.band_,p.y+L.band_*wide-L.green):1.-smoothstep(-L.band_,L.band_,p.y+1.9*L.band_*wide-L.green))*(1.-.85*bed);
  float snow=smoothstep(-.16*L.band_,.16*L.band_,p.y+1.7*L.band_*(wide+.6*edge+.5*hollow)-L.snow)
    *(1.-smoothstep(-.09,.09,slope+.60*edge-.25*g.earth-.35*hollow-L.at.z));
  float sand=L.at.w;
  // On a beach the green line is where the sand ends and the grass begins.
  if(sand<0.)sand=1.-smoothstep(-.45*L.band_,.45*L.band_,p.y+L.band_*wide-L.green);
  // Taken away by hand.
  grass*=1.+min(0.,g.painted.x);rock*=1.+min(0.,g.painted.z);sand*=1.+min(0.,g.painted.w);snow*=1.+min(0.,g.snow);
  // The top layer hides what is under it: snow, grass, rock, sand, earth.
  float rest=1.,wSnow=snow,wGrass,wRock,wSand,wSoil;
  rest-=wSnow;wGrass=rest*grass;rest-=wGrass;wRock=rest*rock;rest-=wRock;wSand=rest*sand;wSoil=rest-wSand;
  // Painted by hand, with the same ragged borders.
  vec4 by=smoothstep(vec4(.36),vec4(.64),max(vec4(0),g.painted)*(1.+.5*edge)+.55*edge*step(.01,g.painted)*(1.-step(.99,g.painted)));
  float bySnow=g.snow>0.?smoothstep(.36,.64,g.snow*(1.+.5*edge)+.55*edge*(1.-step(.99,g.snow))):0.,left=1.;
  float total_=min(1.,by.x+by.y+by.z+by.w+bySnow),norm=total_/max(1e-5,by.x+by.y+by.z+by.w+bySnow);
  left=1.-total_;
  // kind 0: the colour of the object itself lies where nothing else does.
  bool own=L.how.x<0.;
  if(own){wSoil=1.;wGrass=wRock=wSand=wSnow=0.;}
  float plainW=own?left:0.;
  wSoil=own?by.y*norm:wSoil*left+by.y*norm;wGrass=wGrass*left+by.x*norm;wRock=wRock*left+by.z*norm;wSand=wSand*left+by.w*norm;wSnow=wSnow*left+bySnow*norm;

  vec3 tone=s.diffuse*plainW,bump=vec3(0);float rough=sqrt(s.alpha)*plainW,f0=.04*plainW;
  // Forms of the land that are too small for its cells, in every kind of ground.
  float near=1.-smoothstep(1.5*cell,6.*cell,9.3),mid=1.-smoothstep(1.5*cell,6.*cell,2.1);
  if(wRock>.004){
    vec3 axis=normalize(vec3(.17,1.,-.12)),g1=vec3(0);
    float lay=L.layers,u=dot(p,axis)+lay*(5.5*n1.w+1.5*n2.w)+.34*n3.w+.06*n4.w;
    float keen=sat(.35+slope);
    vec2 s1=strata(u,11.,11u,steep),s2=strata(u,3.1,13u,steep),s3=strata(u,.83,17u,steep),s4=strata(u,.19,19u,steep),s5=strata(u,.045,23u,steep);
    float t=lay*(.62*s1.y+.50*s2.y+.42*s3.y+.30*s4.y+.2*s5.y);
    g1+=axis*(lay*keen*(.55*s1.x+.55*s2.x+.50*s3.x+.40*s4.x+.25*s5.x)*.42);
    float dark=0.;
    if(seen){
      // Broken faces: folded noise has sharp edges between flat sides. Cracks run steeply.
      // Joints wander, and every edge of a block is chipped.
      vec3 chip=vec3(n5.w,.7*n4.w-.5*n5.w,-.8*n5.w)*.055+vec3(n6.w,-n6.w,n6.w)*.014;
      vec3 bent=p+vec3(1.9*n2.w+.9*n3.w+.20*n4.w,1.6*n2.w,1.5*n1.w+.9*n3.w-.20*n4.w)+chip;
      float size=5.2;
      for(int o=0;o<5;o++){
        vec4 q=blocks_(bent,size,steep,uint(o)*3571u+5u);
        // The large blocks only lean. Their joints are closed by rubble, those of the small gape.
        g1+=q.xyz*(o==0?.20:o==1?.30:.40-.04*float(o));
        dark+=(1.-q.w)*(o==0?.10:o==1?.30:.58-.07*float(o))*(1.-.5*dark);
        t+=(o<2?.09:.13)*q.y;
        size*=.33;
      }
      // Rough faces: weathered grain of every size down to the crystals.
      vec4 q1=lump(p+2.,1.05,steep),q2=lump(p+4.,.235,steep),q3=lump(p+6.,.0125,steep),q4=lump(p+8.,.0052,steep);
      g1+=.34*n3.xyz*mid+.30*q1.xyz+.34*n4.xyz+.36*q2.xyz+.40*n5.xyz+.42*n6.xyz+.40*q3.xyz+.34*q4.xyz;
      t+=.22*q1.w+.26*n4.w+.28*q2.w+.34*n5.w+.40*n6.w+.34*q3.w+.28*q4.w;
      dark+=.55*smoothstep(.10,.42,-q2.w-.6*n5.w)*(1.-.5*dark);
    }
    vec3 colour=mix(L.rock,L.deep,sat(.44-1.25*t+.6*hollow+.35*n1.w));
    colour*=1.+.35*n2.w+.25*n4.w;
    // Lichen and dust lie on faces that look up.
    colour=mix(colour,.55*L.soil+.45*L.rock,.35*(1.-smoothstep(.35,.75,slope+edge))*(1.-smoothstep(.0,.5,L.how.y)));
    colour*=1.-.62*min(1.,dark);
    tone+=wRock*colour;bump+=wRock*g1;rough+=wRock*.86;f0+=wRock*.035;
  }
  if(wSoil>.004){
    vec3 colour=L.soil*(1.+.55*n2.w+.45*n3.w+.35*n4.w-.25*hollow),g1=vec3(0);
    g1+=.30*n3.xyz*mid+.34*n4.xyz+.30*n5.xyz;
    if(seen){
      g1+=.26*lump(p,.028,steep).xyz+.2*lump(p,.0085,steep).xyz;
      if(L.how.y>0.){
        float size=17.;
        for(int o=0;o<6;o++){vec3 k=craters(p.xz+41.*float(o),size,steep,uint(o)*977u+3u);g1.xz+=k.xy*L.how.y;colour*=1.+.9*k.z;size*=.36;}
      }
      // Stones gather where water ran and below steep walls.
      float much=L.stones*(1.+1.4*bed+.9*smoothstep(.35,.8,slope)),size=1.35;
      for(int o=0;o<5;o++){
        vec4 q=pebbles(p.xz*mat2(.8,.6,-.6,.8)+13.*float(o),size,min(.92,much*(.16+.17*float(o))),steep,uint(o)*6151u+77u);
        if(q.z>0.){
          float on=smoothstep(0.,.35,q.z);
          vec3 stone=mix(L.rock,L.deep,q.w)*(.75+.5*fract(q.w*7.3))*(1.+.5*n5.w);
          colour=mix(colour,stone*mix(.45,1.,smoothstep(.0,.6,q.z)),on);
          vec2 lean=q.xy*mat2(.8,-.6,.6,.8);
          g1=mix(g1,vec3(lean.x,0.,lean.y)+.35*n5.xyz,on);
        }
        size*=.36;
      }
      // Too small to see one by one, they still colour the ground.
      float lost=smoothstep(.05,1.2,steep);
      colour=mix(colour,mix(L.rock,L.deep,.5),.35*min(1.,much)*lost);
    }
    tone+=wSoil*colour;bump+=wSoil*g1;rough+=wSoil*.92;f0+=wSoil*.03;
  }
  if(wSand>.004){
    vec3 colour=L.sand*(1.+.22*n1.w+.16*n2.w+.12*n4.w),g1=.16*n3.xyz*mid+.07*n4.xyz;
    if(seen&&L.how.z>0.){
      // Wind ripples: a long gentle side and a short steep one, at two sizes.
      float calm_=1.-smoothstep(.3,.62,slope);
      vec2 wind=normalize(vec2(.83,.56));
      for(int o=0;o<2;o++){
        float size=o==0?1.7:.125,keep=(1.-smoothstep(.14,.5,steep/size))*calm_*L.how.z;
        if(keep<=0.)continue;
        float warp=o==0?2.6*n2.w*9.3/5.+1.2*n3.w:.9*n3.w*.5+.42*n4.w*.4+.05*n5.w;
        float x=(dot(p.xz,wind)+warp)/size,t=fract(x),up=t<.72?1./.72:-1./.28;
        up*=smoothstep(0.,.10,t)*(1.-smoothstep(.90,1.,t))*smoothstep(.0,.07,abs(t-.72));
        g1.xz+=wind*up*keep*(o==0?.055:.085);
        colour*=1.+keep*.16*(t<.72?t-.36:.1);
      }
    }
    if(seen){
      vec4 q=lump(p,.006,steep),q2=lump(p,.0024,steep);
      g1+=.25*q.xyz+.3*q2.xyz;colour*=1.+.5*q.w+.5*q2.w;
    }
    // Where no wind shapes it, sand is the gravel of a river.
    if(seen&&L.how.z<=0.&&L.stones>0.){
      float size=.62;
      for(int o=0;o<5;o++){
        vec4 q=pebbles(p.xz*mat2(.8,.6,-.6,.8)+19.*float(o),size,min(.95,L.stones*(.5+.3*float(o))),steep,uint(o)*6151u+977u);
        if(q.z>0.){
          float on=smoothstep(0.,.3,q.z);vec2 lean=q.xy*mat2(.8,-.6,.6,.8);
          colour=mix(colour,mix(L.rock,L.deep,q.w*.8)*(.8+.6*fract(q.w*7.3))*mix(.45,1.1,smoothstep(.0,.6,q.z)),on);
          g1=mix(g1,vec3(lean.x,0.,lean.y)*.8,on);
        }
        size*=.38;
      }
    }
    float damp=1.-smoothstep(-.12,.12,p.y-L.how.w+.25*wide);
    colour*=mix(1.,.42,damp);
    tone+=wSand*colour;bump+=wSand*g1*(1.-.7*damp);rough+=wSand*mix(.9,.34,damp);f0+=wSand*.03;
  }
  if(wGrass>.004){
    float old=sat(.42+1.05*wide+.35*n4.w-.55*g.water+.45*hollow*-1.+.5*smoothstep(-2.5*L.band_,.5*L.band_,p.y-L.green));
    vec3 colour=mix(L.grass,L.dry,old);
    // Tufts throw the sun back from their sides and keep the dark between them.
    vec4 t1=seen?lump(p+5.,.9,steep):vec4(0),t2=seen?lump(p+9.,.27,steep):vec4(0),t3=seen?rugged(p,vec3(11.,4.,11.),steep)*vec4(vec3(.09),1.):vec4(0);
    vec3 g1=.22*n3.xyz*mid+.42*t1.xyz+.55*t2.xyz+.5*t3.xyz;
    colour*=max(.25,1.+.45*n3.w+.45*t1.w+.75*t2.w+.9*t3.w+.8*n5.w+.5*n6.w);
    if(seen&&steep<.02){
      vec4 b1=rugged(p,vec3(260.,34.,90.),steep),b2=relief(p.zxy*mat3(.8,0.,.6,0.,1.,0.,-.6,0.,.8),vec3(230.,80.,30.),steep);
      colour*=max(.15,1.+1.1*b1.w+1.1*b2.w);g1+=.0045*b1.xyz;
    }
    tone+=wGrass*max(vec3(.004),colour);bump+=wGrass*g1;rough+=wGrass*.88;f0+=wGrass*.03;
  }
  if(wSnow>.004){
    // Wind packs snow into low waves and fills what lies under it.
    vec3 q=vec3(.86*p.x+.51*p.z,p.y,-.51*p.x+.86*p.z),g1=vec3(0);
    vec4 k1=relief(q,vec3(.16,.5,.48),steep),k2=relief(q+9.,vec3(.9,1.2,3.1),steep),k3=relief(q+4.,vec3(7.,7.,23.),steep);
    vec3 r=k1.xyz*.42*mid+k2.xyz*.15+k3.xyz*.017;
    g1=vec3(.86*r.x-.51*r.z,r.y,.51*r.x+.86*r.z);
    vec3 colour=L.white*(1.+.05*n2.w+.05*k2.w);
    if(seen){
      // Grains shine one by one when they lie right.
      vec4 q=lump(p,.011,steep);g1+=.24*q.xyz+.20*n5.xyz+.22*n6.xyz;colour*=1.+.10*n5.w+.12*n6.w+.10*q.w;
    }
    // Thin snow lets the ground through.
    tone+=wSnow*colour;bump+=wSnow*g1;rough+=wSnow*.72;f0+=wSnow*.018;
  }
  // Grass stands upright. Each ray meets one blade, which looks some way to the side and lets
  // part of the light through, so a meadow is bright under a low sun that would only graze
  // flat ground. The filter after the picture still gets the calm normal.
  if(wGrass>.02){
    uint h=hash(pixel^hash(sampleID*7919u+floatBitsToUint(s.t)));
    if(r01(h+2u)<wGrass/max(.05,wGrass+wSnow+wRock+wSoil+wSand+plainW)){
      float way=TAU*r01(h);vec3 blade=normalize(mix(vec3(cos(way),0.,sin(way)),n,.34));
      vec3 side=m*blade;bool through=dot(side,d)>0.;
      if(through&&r01(h+1u)<.45){tone*=vec3(1.05,1.0,.55);f0=0.;}
      else if(through)side-=2.*dot(side,d)*d;
      s.broken=vec4(s.n,-1.);s.n=normalize(side);bump*=.5;
    }
  }
  s.diffuse=clamp(tone,vec3(0),vec3(.94));s.alpha=clamp(sq(rough),.02,1.);
  if(plainW<1.){s.f0=mix(vec3(f0),s.f0,plainW);s.coat*=plainW;}
  vec3 lean=m*bump;
  if(s.broken.w<0.){
    vec3 flat_=lean-s.broken.xyz*dot(lean,s.broken.xyz);s.broken.xyz=normalize(s.broken.xyz-flat_);
    s.n=normalize(s.n-flat_);return;
  }
  lean-=s.n*dot(lean,s.n);
  vec3 turned=normalize(s.n-lean);
  // A bump that looks away from the eye is turned back just so far that it is seen.
  float away=dot(turned,d)+.03;if(away>0.)turned=normalize(turned-away*d);
  if(dot(turned,s.g)>.08)s.n=turned;
}
// Air between the eye and the land. k is what a metre takes away, from the haze of the
// day and from air itself (Rayleigh), which takes blue before red. What it takes it also
// sends: the light of the sky low down in that direction. Where a mountain stands before
// the sun the air sends only what the rest of the sky gives it, so shafts of light show.
vec3 landAir(vec3 colour,vec3 o,vec3 d,float far,float haze){
  vec3 k=vec3(5.8e-6,13.5e-6,33.1e-6)+haze;
  vec3 keep=exp(-far*k);
  vec3 sky=environment(normalize(vec3(d.x,max(d.y,.012),d.z)));
  float open=1.;
  for(int j=0;j<F.nLamps;j++)if(lamps[j].spare==3.){
    vec3 at=o+d*far*sequence(340u).x,to=lamps[j].p-at;float l=length(to);
    open=clearRay(at,to/l,l)?1.:.30;
  }
  return colour*keep+sky*(1.-keep)*open;
}

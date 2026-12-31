// Lamps with true shadows in the live view, one shadow ray per choice for any
// number of lamps. Each lamp is weighed by the light it would give this point,
// one is picked in proportion, and the result is divided by its chance. This
// is plain importance sampling: Shirley, Wang and Zimmerman, "Monte Carlo
// Techniques for Direct Lighting Calculations", 1996.
// Nothing is reused between pixels or pictures. See THIRD_PARTY_NOTICES.md.
// L.partMeta.z: 0 lamps without shadows, otherwise choices per pixel.
float shine(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
// Light of one point on one lamp, before asking whether anything is in the way.
vec3 lampAt(Surface s,vec3 n,vec3 v,vec3 f0,float rough,int j,vec3 at){
  vec3 to=at-s.p;float d2=dot(to,to);
  if(d2<1e-4)return vec3(0);
  return liveGgXDirect(n,v,to/sqrt(d2),s.diffuse,f0,rough,lamps[j].c*(3./(1.+d2*.045)),liveCloth);
}
vec3 liveLamps(Surface s,vec3 n,vec3 v,vec3 f0,float rough,vec3 from){
  int count=min(F.nLamps,24),picks=clamp(int(L.partMeta.z),1,4);
  uint seed=hash(pixel+uint(F.frame)*26699u+sampleID*7919u);
  vec3 total=vec3(0);
  for(int k=0;k<picks;k++,seed=hash(seed+977u)){
    float weigh[24];vec3 spot[24];float sum=0.;
    for(int j=0;j<count;j++){
      float z=1.-2.*r01(seed+uint(j)*2u+1u),a=TAU*r01(seed+uint(j)*2u+2u),r=sqrt(max(0.,1.-z*z));
      spot[j]=lamps[j].p+min(lamps[j].r,.25)*vec3(r*cos(a),r*sin(a),z);
      weigh[j]=shine(lampAt(s,n,v,f0,rough,j,spot[j]));
      sum+=weigh[j];
    }
    if(!(sum>0.))continue;
    float x=r01(seed+97u)*sum;int j=0;
    while(j<count-1&&x>=weigh[j])x-=weigh[j++];
    if(weigh[j]<=0.)continue;
    vec3 to=spot[j]-from;float len=length(to);
    if(clearRay(from,to/len,len))total+=lampAt(s,n,v,f0,rough,j,spot[j])*(sum/weigh[j]);
  }
  return total/float(picks);
}

// How surfaces share out light. Film and live both read this file.
#include "energy.glsl"
vec2 bounceAt(float mu,float alpha){
  vec2 at=vec2(sqrt(clamp(alpha,0.,1.)),sqrt(clamp(mu,0.,1.)))*15.;
  ivec2 i=min(ivec2(at),ivec2(14));
  vec2 f=at-vec2(i);
  int k=i.x*16+i.y;
  return mix(mix(bounceE[k],bounceE[k+1],f.y),mix(bounceE[k+16],bounceE[k+17],f.y),f.x);
}
vec2 bounceMean(float alpha){
  float x=sqrt(clamp(alpha,0.,1.))*15.;
  int i=min(int(x),14);
  return mix(bounceAvg[i],bounceAvg[i+1],x-float(i));
}
// Reflection at a glance. A boundary between equal materials has none, so it
// fades out below the 2% of water, the weakest common surface.
vec3 edgeOf(vec3 f0){return min(vec3(1),50.*f0);}
// Exact Fresnel for clear materials, from the face-on reflection.
vec3 clearFresnel(vec3 f0,float c){
  vec3 r=sqrt(clamp(f0,vec3(0),vec3(.98))),n=(1.+r)/(1.-r);
  c=clamp(c,0.,1.);
  vec3 g=sqrt(n*n-1.+c*c),rs=(c-g)/(c+g),rp=(n*n*c-g)/(n*n*c+g);
  return .5*(rs*rs+rp*rp);
}
// Metals: Schlick's curve with the dip real metals show near 82 degrees.
// Kutz, Hasan and Edmondson, "Novel aspects of the Adobe Standard Material".
vec3 metalFresnel(vec3 f0,vec3 edge,float c){
  c=clamp(c,0.,1.);
  float a=1.-c,a5=a*a*a*a*a;
  vec3 bend=(f0+(1.-f0)*.46266436)*(1.-edge)*17.651385;
  return clamp(f0+(edgeOf(f0)-f0)*a5-bend*c*a5*a,vec3(0),vec3(1));
}
// Interpolate the clear table over face-on reflection, per colour.
float clearShare(vec4 t,float f0){
  float x=sqrt(max(f0,0.));
  if(x<.1)return t.x*f0/.01;
  if(x<.2)return mix(t.x,t.y,(f0-.01)/.03);
  if(f0<.1)return mix(t.y,t.z,(f0-.04)/.06);
  return mix(t.z,t.w,min(1.5,(f0-.1)/.15));
}
vec3 clearShares(vec4 t,vec3 f0){return vec3(clearShare(t,f0.x),clearShare(t,f0.y),clearShare(t,f0.z));}
vec4 clearAt(float mu,float alpha){
  vec2 at=vec2(sqrt(clamp(alpha,0.,1.)),sqrt(clamp(mu,0.,1.)))*15.;
  ivec2 i=min(ivec2(at),ivec2(14));
  vec2 f=at-vec2(i);
  int k=i.x*16+i.y;
  return mix(mix(clearE[k],clearE[k+1],f.y),mix(clearE[k+16],clearE[k+17],f.y),f.x);
}
vec4 clearMean(float alpha){
  float x=sqrt(clamp(alpha,0.,1.))*15.;
  int i=min(int(x),14);
  return mix(clearAvg[i],clearAvg[i+1],x-float(i));
}
// Light that meets a second bump is not lost. Scale the single bounce up to
// return it, tinted once more by the surface. Turquin, "Practical multiple
// scattering compensation for microfacet models", 2019.
vec3 manyBounces(vec3 f0,vec2 e){return 1.+f0*(1./max(.05,e.x+e.y)-1.);}
// What the mirror lobe returns in all, and what is left for the body colour.
vec3 returned(vec3 f0,vec2 e){return min(vec3(1),(f0*e.x+edgeOf(f0)*e.y)*manyBounces(f0,e));}
vec3 clearReturned(vec3 f0,float mu,float alpha){
  return min(vec3(1),clearShares(clearAt(mu,alpha),f0)*manyBounces(f0,bounceAt(mu,alpha)));
}
// Body colour under a rough gloss: light must cross the surface going in and
// coming out. Dividing by the average crossing keeps white exactly white.
// Kulla and Conty, "Revisiting physically based shading at Imageworks", 2017.
vec3 entering(vec3 f0,float mu,float alpha){
  vec3 mean=min(vec3(1),clearShares(clearMean(alpha),f0)*manyBounces(f0,bounceMean(alpha)));
  return (1.-clearReturned(f0,mu,alpha))/max(vec3(.02),1.-mean);
}

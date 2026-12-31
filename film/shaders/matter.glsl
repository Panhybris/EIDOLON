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
// Light that meets a second bump is not lost. Scale the single bounce up to
// return it, tinted once more by the surface. Turquin, "Practical multiple
// scattering compensation for microfacet models", 2019.
vec3 manyBounces(vec3 f0,vec2 e){return 1.+f0*(1./max(.05,e.x+e.y)-1.);}
// What the mirror lobe returns in all, and what is left for the body colour.
vec3 returned(vec3 f0,vec2 e){return min(vec3(1),(f0*e.x+edgeOf(f0)*e.y)*manyBounces(f0,e));}
// Body colour under a rough gloss: light must cross the surface going in and
// coming out. Dividing by the average crossing keeps white exactly white.
// Kulla and Conty, "Revisiting physically based shading at Imageworks", 2017.
vec3 entering(vec3 f0,float mu,float alpha){
  return (1.-returned(f0,bounceAt(mu,alpha)))/max(vec3(.02),1.-returned(f0,bounceMean(alpha)));
}

'use strict';
// Closed-form optics in double precision. The renderer approximates these
// quantities on the GPU, and the gauntlet measures how well it does.
const PI=Math.PI;
// CIE 1931 colour matching functions, multi-lobe fit.
// Wyman, Sloan and Shirley, JCGT 2(2), 2013.
const lobe=(l,m,a,b)=>Math.exp(-.5*((l-m)/(l<m?a:b))**2);
function cie(l){
  return [1.056*lobe(l,599.8,37.9,31)+.362*lobe(l,442,16,26.7)-.065*lobe(l,501.1,20.4,26.2),
    .821*lobe(l,568.8,46.9,40.5)+.286*lobe(l,530.9,16.3,31.1),
    1.217*lobe(l,437,11.8,36)+.681*lobe(l,459,26,13.8)];
}
const toRGB=([x,y,z])=>[3.2404542*x-1.5371385*y-.4985314*z,-.969266*x+1.8760108*y+.041556*z,.0556434*x-.2040259*y+1.0572252*z];
const LOW=380,HIGH=720;
// Response of each linear sRGB channel, scaled so a flat spectrum gives white.
const total=[0,0,0];
for(let l=LOW+.5;l<HIGH;l++)toRGB(cie(l)).forEach((v,i)=>total[i]+=v);
const response=l=>toRGB(cie(l)).map((v,i)=>v/total[i]);
function integrate(f){
  const out=[0,0,0];
  for(let l=LOW+.5;l<HIGH;l++){
    const w=response(l),v=f(l);
    for(let i=0;i<3;i++)out[i]+=w[i]*v;
  }
  return out;
}
// Unpolarized reflectance from index n1 into n2, by the Fresnel equations.
function dielectric(cos,n1,n2){
  const s2=(n1/n2)**2*(1-cos*cos);
  if(s2>=1)return 1;
  const t=Math.sqrt(1-s2),rs=(n1*cos-n2*t)/(n1*cos+n2*t),rp=(n2*cos-n1*t)/(n2*cos+n1*t);
  return .5*(rs*rs+rp*rp);
}
// The same equations for an absorbing metal with complex index n + ik.
function conductor(cos,n,k){
  const c2=cos*cos,s2=1-c2,d=n*n-k*k-s2,ab=Math.sqrt(d*d+4*n*n*k*k);
  const a=Math.sqrt(Math.max(0,.5*(ab+d))),u=ab+c2,v=2*a*cos;
  const rs=(u-v)/(u+v),p=c2*ab+s2*s2,q=v*s2;
  return .5*(rs+rs*(p-q)/(p+q));
}
const metals=require('./materials/metals.json');
function constants(name,l){
  const t=metals[name].nk;
  let i=1;while(i<t.length-1&&t[i][0]<l)i++;
  const [a,n0,k0]=t[i-1],[b,n1,k1]=t[i],u=Math.min(1,Math.max(0,(l-a)/(b-a)));
  return [n0+(n1-n0)*u,k0+(k1-k0)*u];
}
const metal=(name,cos)=>integrate(l=>conductor(cos,...constants(name,l)));
// Colour facing the viewer, and at 82 degrees relative to Schlick's curve.
// Kutz, Hasan and Edmondson, "Novel aspects of the Adobe Standard Material".
function metalPaint(name){
  const f0=metal(name,1).map(v=>Math.min(1,Math.max(0,v))),edge=metal(name,1/7);
  return {f0,f82:edge.map((v,i)=>Math.min(1,Math.max(0,v/(f0[i]+(1-f0[i])*(6/7)**5))))};
}
// Index of refraction by wavelength in nm. Sellmeier for measured glass,
// Cauchy's two-term form for a chosen index and Abbe number.
const bk7=l=>{const x=(l/1000)**2;return Math.sqrt(1+1.03961212*x/(x-.00600069867)+.231792344*x/(x-.0200179144)+1.01046945*x/(x-103.560653));};
const cauchy=(nd,abbe)=>{
  const F=1/486.1327**2,C=1/656.2725**2,D=1/587.5618**2,B=(nd-1)/(abbe*(F-C));
  return l=>nd+B*(1/(l*l)-D);
};
// Airy reflectance of one film between air and a substrate, both polarizations.
function film(cos,nm,n1,n2,l){
  const t1=Math.sqrt(1-(1-cos*cos)/(n1*n1)),t2=Math.sqrt(1-(1-cos*cos)/(n2*n2)),phi=4*PI*n1*nm*t1/l;
  const airy=(a,b)=>(a*a+b*b+2*a*b*Math.cos(phi))/(1+a*a*b*b+2*a*b*Math.cos(phi));
  const s=airy((cos-n1*t1)/(cos+n1*t1),(n1*t1-n2*t2)/(n1*t1+n2*t2));
  const p=airy((n1*cos-t1)/(n1*cos+t1),(n2*t1-n1*t2)/(n2*t1+n1*t2));
  return .5*(s+p);
}
module.exports={cie,response,integrate,dielectric,conductor,constants,metal,metalPaint,metals,bk7,cauchy,film,LOW,HIGH};

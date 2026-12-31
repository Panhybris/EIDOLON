'use strict';
// A material is a distribution of local contrast, colour and roughness,
// plus the directional power spectra of its colour and roughness residual.
// The training image is never embedded in the model or the film.
const fs=require('node:fs'),path=require('node:path');
const png=require('../png');
const N=512,L=N*N,words=(4*L-1)/3;
const kinds={plain:0,wool:1,skin:2,steel:3,leather:4,paper:7,basalt:8,ceramic:10,wood:11,pigment:12,plaster:15};
const defaults=new Set(['wood','paper','basalt','wool','leather']);
const clamp=(v,l,h)=>Math.min(h,Math.max(l,v));
const array=()=>new Float64Array(L);
const round=x=>+x.toPrecision(6);
const dot=(a,b)=>{let r=0;for(let i=0;i<a.length;i++)r+=a[i]*b[i];return r/a.length};
const avg=a=>{let s=0;for(const x of a)s+=x;return s/a.length};
const scale=Float64Array.from({length:256},(_,i)=>Math.log2(Math.max(.001,i<11?i/3294.6:((i/255+.055)/1.055)**2.4)));
const srgb=l=>Math.round(255*clamp(l<=.0031308?12.92*l:1.055*l**(1/2.4)-.055,0,1));
const axis=x=>x<12?x:12+Math.floor(Math.log2(x/12)*5);
const B=axis(N/2)+1;
const bins=new Uint16Array(L);
for(let y=0;y<N;y++)for(let x=0;x<N;x++)
  bins[y*N+x]=axis(Math.min(x,N-x))+B*axis(Math.min(y,N-y));
// In-place radix-two transforms in the two spatial directions.
function transform(a,b,inverse=false){
  for(const stride of [1,N]){
    for(let i=1,j=0;i<N;i++){
      let m=N>>1;while(j&m){j^=m;m>>=1}j|=m;
      if(j<=i)continue;
      for(let k=0;k<N;k++) {
        const v=k*(N/stride),u=i*stride+v,w=j*stride+v;
        [a[u],a[w]]=[a[w],a[u]];[b[u],b[w]]=[b[w],b[u]];
      }
    }
    for(let n=2;n<=N;n*=2){
      for(let j=0;j<n/2;j++){
        const angle=(inverse?2:-2)*Math.PI*j/n,cs=Math.cos(angle),sn=Math.sin(angle);
        for(let h=0;h<N;h+=n)for(let k=0;k<N;k++){
          let i=(h+j)*stride+k*(N/stride),q=i+stride*(n>>1);
          let re=a[q]*cs-b[q]*sn,im=a[q]*sn+b[q]*cs;
          a[q]=a[i]-re;b[q]=b[i]-im;a[i]+=re;b[i]+=im;
        }
      }
    }
  }
  if(inverse)for(let i=0;i<L;i++){a[i]/=L;b[i]/=L}
}
function energy(a,b){
  const power=new Float64Array(B*B);
  for(let i=1;i<L;i++)power[bins[i]]+=a[i]*a[i]+b[i]*b[i];
  return power;
}
function fitField(fields) {
  const sums=new Float64Array(B*B),quant=new Float64Array(257);
  for(const f of fields){
    const re=f.slice(),im=array();transform(re,im);
    let spectra=energy(re,im),rank=f.slice().sort(),mean=avg(rank);
    for(let i=0;i<spectra.length;i++)sums[i]+=spectra[i]/(fields.length*L*L);
    for(let i=0;i<quant.length;i++)quant[i]+=(rank[Math.floor((L-1)*clamp(i/256,.001,.999))]-mean)/fields.length;
  }
  return {power:Array.from(sums,round),curve:Array.from(quant,round)};
}
function noise(field,seed){
  const a=array(),b=array();
  for(let i=0;i<L;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    a[i]=seed/4294967296-.5;
  }
  transform(a,b);
  const p=energy(a,b);
  for(let i=0;i<p.length;i++)p[i]=p[i]>0?L*Math.sqrt(field.power[i]/p[i]):0;
  for(let i=0;i<L;i++){const m=p[bins[i]];a[i]*=m;b[i]*=m}
  transform(a,b,true);
  // Restore the measured tails instead of assuming Gaussian pores.
  const sorted=a.slice().sort(),curve=field.curve;
  for(let i=0;i<L;i++){
    let left=0,right=L-1;
    while(left<right){let middle=(left+right)>>>1;if(a[i]<=sorted[middle])right=middle;else left=middle+1}
    const u=left*256/L,j=Math.floor(u);
    a[i]=curve[j]+(curve[j+1]-curve[j])*(u-j);
  }
  const m=avg(a);for(let i=0;i<L;i++)a[i]-=m;
  return a;
}
function patch(src,rough,dx,dy,rotate){
  let channels=[array(),array(),array(),array()],light=array();
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    let i=y*N+x,p=3*((dy+(rotate?x:y))*src.w+dx+(rotate?N-1-y:x));
    for(let k=0;k<3;k++)channels[k][i]=scale[src.rgb[p+k]];
    channels[3][i]=rough?Math.log2(Math.max(.05,rough.rgb[p]/255)):0;
    light[i]=.2126*channels[0][i]+.7152*channels[1][i]+.0722*channels[2][i];
  }
  const base=channels.map(avg),mean=avg(light);
  for(let i=0;i<L;i++){
    light[i]-=mean;
    for(let k=0;k<4;k++)channels[k][i]-=base[k];
  }
  return {channels,light,base};
}
function fit(samples,kind,span){
  const color=samples.map(s=>s.light);
  const variance=color.reduce((sum,c)=>sum+dot(c,c),0);
  const slopes=[0,1,2,3].map(k=>round(clamp(samples.reduce((s,p)=>s+dot(p.light,p.channels[k]),0)/Math.max(1e-8,variance),-4,4)));
  const residual=samples.map(p=>p.channels[3].map((x,i)=>x-slopes[3]*p.light[i]));
  const mean=[0,1,2,3].map(k=>2**avg(samples.map(s=>s.base[k])));
  const hex='#'+mean.slice(0,3).map(x=>srgb(x).toString(16).padStart(2,'0')).join('');
  return {format:'EIDMAT1',kind,span,hex,roughness:round(mean[3]),slopes,colour:fitField(color),rough:fitField(residual)};
}
function validate(m){
  const nums=(a,n,l,h)=>Array.isArray(a)&&a.length===n&&a.every(v=>Number.isFinite(v)&&v>=l&&v<=h);
  const field=f=>f&&nums(f.power,B*B,0,110)&&nums(f.curve,257,-12,12);
  if(!m||m.format!=='EIDMAT1'||!Object.hasOwn(kinds,m.kind)||!nums([m.span],1,.0005,1000)||
     !nums(m.slopes,4,-4,4)||!field(m.colour)||!field(m.rough))throw Error('Invalid EIDMAT1 material');
  return m;
}
function synthesize(m){
  validate(m);
  const h=noise(m.colour,47329),r=noise(m.rough,119381);
  const out=new Uint8Array(words*4);
  for(let i=0;i<L;i++)for(let k=0;k<4;k++)out[i*4+k]=clamp(Math.round(128+64*(h[i]*m.slopes[k]+(k===3?r[i]:0))),0,255);
  let start=0;
  for(let n=N;n>1;n>>=1){
    const to=start+n*n;
    for(let y=0;y<n;y+=2)for(let x=0;x<n;x+=2)for(let k=0;k<4;k++){
      const i=(start+y*n+x)*4+k,j=i+4*n;
      out[4*(to+(y/2)*(n/2)+x/2)+k]=Math.round((out[i]+out[i+4]+out[j]+out[j+4])/4);
    }
    start=to;
  }
  return out;
}
function stats(v){
  const out=[Math.sqrt(dot(v,v))];
  for(const step of [1,4,16,64])for(const d of [1,N]){
    let sum=0,count=0;
    for(let j=0;j<L;j++){
      if((d===1?j%N:j>>9)+step>=N)continue;
      sum+=(v[j+step*d]-v[j])**2;count++;
    }
    out.push(Math.sqrt(sum/count));
  }
  return out.map(round);
}
function report(m,holdout) {
  const t=synthesize(m),samples=array(),rough=array();
  for(let i=0;i<L;i++){
    samples[i]=(.2126*t[i*4]+.7152*t[i*4+1]+.0722*t[i*4+2]-128)/64;
    rough[i]=(t[i*4+3]-128)/64;
  }
  const compare=(test,sim)=>{
    const target=stats(test),generated=stats(sim),rms=values=>Math.sqrt(avg(values.map(v=>v*v)));
    return {target,generated,rmsDifference:round(rms(target.map((v,i)=>v-generated[i]))),constantSurfaceError:round(rms(target))};
  };
  return {size:N,trainingPatches:3,heldOut:'lower right',units:'log2 deviations, RMS and X/Y differences at 1,4,16,64 px',
    colour:compare(holdout.light,samples),roughness:compare(holdout.channels[3],rough)};
}
function train(src,rough,kind,metres,turn=false){
  if(!Object.hasOwn(kinds,kind))throw Error('Choose '+Object.keys(kinds).join(', '));
  if(!Number.isFinite(metres)||metres<=0)throw Error('Give the real width of the image in metres');
  if(src.w<2*N||src.h<2*N||rough&&(rough.w!==src.w||rough.h!==src.h))throw Error('Use matching images at least 1024 by 1024');
  const get=(x,y)=>patch(src,rough,x,y,turn);
  const profile=fit([get(0,0),get(src.w-N,0),get(0,src.h-N)],kind,metres*N/src.w);
  if(!rough)profile.roughness=null;
  return {profile,validation:report(profile,get(src.w-N,src.h-N))};
}
function load(name,dir){
  if(defaults.has(name)||name==='timber')return validate(JSON.parse(fs.readFileSync(path.join(__dirname,'materials',name+'.json'),'utf8')));
  if(!name.endsWith('.eidmat'))return null;
  if(!/^[a-zA-Z0-9_-]+\.eidmat$/.test(name))throw Error('Keep a named .eidmat file beside the film');
  const file=path.join(dir,name),stat=fs.lstatSync(file);
  if(!stat.isFile()||stat.size>256000)throw Error('Invalid material file '+name);
  return validate(JSON.parse(fs.readFileSync(file,'utf8')));
}
function cli(args) {
  const [kind,src,...rest]=args,options={};
  while(rest.length){
    const key=rest.shift();
    if(key==='--turn')options.turn=true;
    else if(['--out','--metres','--roughness'].includes(key)&&rest.length)options[key.slice(2)]=rest.shift();
    else throw Error('Unknown or incomplete option '+key);
  }
  if(!src||!options.out?.endsWith('.eidmat'))throw Error('eid learn wood photo.png --metres 0.4 [--roughness rough.png] [--turn] --out grain.eidmat');
  const {profile,validation}=train(png.read(src),options.roughness?png.read(options.roughness):null,kind,+options.metres,options.turn);
  fs.writeFileSync(options.out,JSON.stringify(profile)+'\n',{flag:'wx'});
  console.log('paint('+profile.hex+', '+(profile.roughness??.55)+') surface("'+path.basename(options.out)+'")');
  console.log(JSON.stringify(validation));
}
module.exports={cli,fit,train,load,synthesize,validate,kinds,words,transform,stats};


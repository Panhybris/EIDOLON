'use strict';
// Statistics and fitting for shapes, cameras and materials. No numbers about
// anatomy are in here: shape statistics must come from real, licensed scans.
//  svd         one-sided Jacobi (Hestenes, 1958; Demmel and Veselic, 1992)
//  sum         compensated sums (Neumaier, 1974)
//  Dual        forward automatic differentiation (Wengert, 1964)
//  fit         Levenberg, 1944; Marquardt, 1963; robust weights Huber, 1964;
//              step control Nielsen, 1999
//  search      gradient-free simplex (Nelder and Mead, 1965)
const zeros=(r,c)=>Array.from({length:r},()=>new Float64Array(c));
function sum(list){let s=0,c=0;for(const v of list){const t=s+v;c+=Math.abs(s)>=Math.abs(v)?s-t+v:v-t+s;s=t;}return s+c;}
const dot=(a,b)=>{let s=0;for(let i=0;i<a.length;i++)s+=a[i]*b[i];return s;};
// A = U S V^T for rows >= columns. Columns are turned until all are square.
function svd(A){
  const m=A.length,n=A[0].length;
  if(m<n){const t=svd(A[0].length?Array.from({length:n},(_,j)=>Float64Array.from(A,r=>r[j])):A);return {U:t.V,S:t.S,V:t.U};}
  const u=Array.from({length:n},(_,j)=>Float64Array.from(A,r=>r[j])),v=Array.from({length:n},(_,j)=>{const e=new Float64Array(n);e[j]=1;return e;});
  for(let sweep=0,again=true;again&&sweep<60;sweep++){
    again=false;
    for(let p=0;p<n-1;p++)for(let q=p+1;q<n;q++){
      const a=dot(u[p],u[p]),b=dot(u[q],u[q]),g=dot(u[p],u[q]);
      if(Math.abs(g)<=1e-15*Math.sqrt(a*b)||g===0)continue;
      again=true;
      const z=(b-a)/(2*g),t=(z>=0?1:-1)/(Math.abs(z)+Math.hypot(1,z)),c=1/Math.hypot(1,t),s=c*t;
      for(const w of [u,v]){const x=w[p],y=w[q];for(let i=0;i<x.length;i++){const k=x[i];x[i]=c*k-s*y[i];y[i]=s*k+c*y[i];}}
    }
  }
  const order=u.map((c,i)=>[Math.sqrt(dot(c,c)),i]).sort((a,b)=>b[0]-a[0]),S=Float64Array.from(order,o=>o[0]);
  const U=zeros(m,n),V=zeros(n,n);
  order.forEach(([s,i],j)=>{for(let r=0;r<m;r++)U[r][j]=s>0?u[i][r]/s:0;for(let r=0;r<n;r++)V[r][j]=v[i][r];});
  return {U,S,V};
}
const condition=A=>{const {S}=svd(A);return S[0]/S[S.length-1];};
// Cholesky. Fails loudly when the matrix is not positive.
function factor(A){
  const n=A.length,L=zeros(n,n);
  for(let i=0;i<n;i++)for(let j=0;j<=i;j++){
    let s=A[i][j];for(let k=0;k<j;k++)s-=L[i][k]*L[j][k];
    if(i===j){if(!(s>0))throw Error('The matrix is not positive definite');L[i][i]=Math.sqrt(s);}else L[i][j]=s/L[j][j];
  }
  return L;
}
const forward=(L,b)=>{const y=Float64Array.from(b);for(let i=0;i<y.length;i++){for(let k=0;k<i;k++)y[i]-=L[i][k]*y[k];y[i]/=L[i][i];}return y;};
const backward=(L,y)=>{const x=Float64Array.from(y);for(let i=x.length-1;i>=0;i--){for(let k=i+1;k<x.length;k++)x[i]-=L[k][i]*x[k];x[i]/=L[i][i];}return x;};
const solve=(A,b)=>{const L=factor(A);return backward(L,forward(L,b));};
function inverse(A){const L=factor(A),n=A.length,out=zeros(n,n);for(let j=0;j<n;j++){const e=new Float64Array(n);e[j]=1;const x=backward(L,forward(L,e));for(let i=0;i<n;i++)out[i][j]=x[i];}return out;}
// Shape statistics. Rows are individuals, columns are measurements.
function gaussian(rows){
  const m=rows.length,n=rows[0].length;if(m<2)throw Error('Statistics need at least two rows');
  const mean=Float64Array.from({length:n},(_,j)=>sum(rows.map(r=>r[j]))/m),cov=zeros(n,n);
  for(let i=0;i<n;i++)for(let j=0;j<=i;j++)cov[i][j]=cov[j][i]=sum(rows.map(r=>(r[i]-mean[i])*(r[j]-mean[j])))/(m-1);
  return {mean,cov,count:m};
}
const mahalanobis=(x,{mean,cov})=>{const y=forward(factor(cov),x.map((v,i)=>v-mean[i]));return Math.sqrt(dot(y,y));};
function draw({mean,cov},rand){
  const L=factor(cov),z=mean.map(()=>Math.sqrt(-2*Math.log(1-rand()))*Math.cos(2*Math.PI*rand()));
  return mean.map((m,i)=>{let s=m;for(let k=0;k<=i;k++)s+=L[i][k]*z[k];return s;});
}
function pca(rows){
  const {mean}=gaussian(rows),{S,V}=svd(rows.map(r=>Float64Array.from(r,(v,j)=>v-mean[j])));
  const variance=S.map(s=>s*s/(rows.length-1)),all=sum(variance);
  return {mean,basis:V,variance,share:variance.map(v=>v/all),
    code:x=>Float64Array.from(variance,(_,k)=>x.reduce((s,v,j)=>s+(v-mean[j])*(V[j]?.[k]??0),0)),
    shape:c=>mean.map((m,j)=>c.reduce((s,v,k)=>s+v*V[j][k],m))};
}
const median=list=>{const s=Float64Array.from(list).sort(),h=s.length>>1;return s.length&1?s[h]:.5*(s[h-1]+s[h]);};
// 1.4826 = 1 / quantile(3/4) of the normal curve: MAD then equals sigma.
const mad=list=>{const m=median(list);return 1.482602218505602*median(Float64Array.from(list,v=>Math.abs(v-m)));};
const outliers=(list,limit=3.5)=>{const m=median(list),s=mad(list);return Array.from(list,v=>Math.abs(v-m)>limit*s);};
// Numbers that carry their own derivatives.
class Dual{
  constructor(v,d){this.v=v;this.d=d;}
  static of(x,n){return x instanceof Dual?x:new Dual(x,new Float64Array(n));}
  static seed(p){return Array.from(p,(v,i)=>{const d=new Float64Array(p.length);d[i]=1;return new Dual(v,d);});}
  mix(v,a,o,b){const d=new Float64Array(this.d.length);for(let i=0;i<d.length;i++)d[i]=a*this.d[i]+(o?b*o.d[i]:0);return new Dual(v,d);}
  add(o){o=Dual.of(o,this.d.length);return this.mix(this.v+o.v,1,o,1);}
  sub(o){o=Dual.of(o,this.d.length);return this.mix(this.v-o.v,1,o,-1);}
  mul(o){o=Dual.of(o,this.d.length);return this.mix(this.v*o.v,o.v,o,this.v);}
  div(o){o=Dual.of(o,this.d.length);return this.mix(this.v/o.v,1/o.v,o,-this.v/(o.v*o.v));}
  sin(){return this.mix(Math.sin(this.v),Math.cos(this.v));}
  cos(){return this.mix(Math.cos(this.v),-Math.sin(this.v));}
  exp(){const e=Math.exp(this.v);return this.mix(e,e);}
  log(){return this.mix(Math.log(this.v),1/this.v);}
  sqrt(){const s=Math.sqrt(this.v);return this.mix(s,.5/s);}
  pow(k){return this.mix(Math.pow(this.v,k),k*Math.pow(this.v,k-1));}
}
// Least squares. residual(p) takes Duals and returns Duals. prior is a known
// distribution of the parameters, so impossible answers cost more. huber is
// the size, in residual units, from which a point counts as doubtful.
function fit(residual,start,{huber=0,prior,rounds=200,small=1e-12}={}){
  let p=Float64Array.from(start),lambda=1e-3,grow=2,n=p.length,used=0,why='rounds';
  const P=prior&&inverse(prior.cov);
  function look(q,full){
    const out=residual(Dual.seed(q)),H=zeros(n,n),g=new Float64Array(n);let cost=0;
    for(const r of out){
      const a=Math.abs(r.v),w=huber&&a>huber?huber/a:1;cost+=huber&&a>huber?huber*(2*a-huber):a*a;
      if(full)for(let i=0;i<n;i++){g[i]+=w*r.d[i]*r.v;for(let j=0;j<=i;j++)H[i][j]+=w*r.d[i]*r.d[j];}
    }
    if(P)for(let i=0;i<n;i++)for(let j=0;j<n;j++){cost+=(q[i]-prior.mean[i])*P[i][j]*(q[j]-prior.mean[j]);if(full){g[i]+=P[i][j]*(q[j]-prior.mean[j]);if(j<=i)H[i][j]+=P[i][j];}}
    for(let i=0;i<n;i++)for(let j=0;j<i;j++)H[j][i]=H[i][j];
    return {cost,H,g,count:out.length};
  }
  let now=look(p,true);if(!Number.isFinite(now.cost))throw Error('The start gives no finite error');
  const first=now.cost;
  for(;used<rounds;used++){
    const A=now.H.map((r,i)=>{const c=Float64Array.from(r);c[i]+=lambda*Math.max(r[i],1e-300);return c;});let step;
    try{step=solve(A,now.g.map(v=>-v));}catch{lambda*=grow;grow*=2;if(lambda>1e30){why='stuck';break;}continue;}
    const q=p.map((v,i)=>v+step[i]),next=look(q,true),want=-step.reduce((s,d,i)=>s+d*(2*now.g[i]+now.H[i].reduce((t,h,j)=>t+h*step[j],0)),0);
    if(next.cost<=now.cost&&Number.isFinite(next.cost)){
      const good=(now.cost-next.cost)/(want||1),done=now.cost-next.cost<=small*now.cost&&Math.sqrt(dot(step,step))<=Math.sqrt(small)*(1+Math.sqrt(dot(p,p)));
      p=q;now=next;lambda*=Math.max(1/3,1-(2*good-1)**3);grow=2;
      if(done){why='converged';break;}
    }else{lambda*=grow;grow*=2;if(lambda>1e30){why='stuck';break;}}
  }
  // Spread of the answer: with a prior the errors are taken as unit size.
  let spread=null;
  try{const s=P?1:now.cost/Math.max(1,now.count-n);spread=inverse(now.H).map(r=>r.map(v=>v*s));}catch{why+=', not determined by the data';}
  return {p,cost:now.cost,first,rounds:used,why,cov:spread,sigma:spread?.map((r,i)=>Math.sqrt(r[i]))};
}
// Bayes for a straight-line model y = A p + noise, exact.
function bayes(A,y,noise,prior){
  const P=inverse(prior.cov),n=P.length,b=P.map(r=>dot(r,prior.mean));
  A.forEach((r,k)=>{for(let i=0;i<n;i++){b[i]+=r[i]*y[k]/noise**2;for(let j=0;j<n;j++)P[i][j]+=r[i]*r[j]/noise**2;}});
  const cov=inverse(P);return {mean:Float64Array.from(cov,r=>dot(r,b)),cov};
}
function search(f,start,size=.1,rounds=4000,small=1e-14){
  const n=start.length,s=[Float64Array.from(start)];
  for(let i=0;i<n;i++){const v=Float64Array.from(start);v[i]+=size;s.push(v);}
  let list=s.map(v=>[f(v),v]);
  for(let k=0;k<rounds;k++){
    list.sort((a,b)=>a[0]-b[0]);if(list[n][0]-list[0][0]<=small*(Math.abs(list[0][0])+small))break;
    const mid=new Float64Array(n);for(let i=0;i<n;i++)for(let j=0;j<n;j++)mid[j]+=list[i][1][j]/n;
    const go=t=>{const v=mid.map((m,j)=>m+t*(list[n][1][j]-m));return [f(v),v];},r=go(-1);
    if(r[0]<list[0][0]){const e=go(-2);list[n]=e[0]<r[0]?e:r;}
    else if(r[0]<list[n-1][0])list[n]=r;
    else{const c=go(r[0]<list[n][0]?-.5:.5);if(c[0]<Math.min(r[0],list[n][0]))list[n]=c;else for(let i=1;i<=n;i++){const v=list[i][1].map((x,j)=>.5*(x+list[0][1][j]));list[i]=[f(v),v];}}
  }
  list.sort((a,b)=>a[0]-b[0]);return {p:list[0][1],cost:list[0][0]};
}
module.exports={sum,svd,condition,solve,inverse,gaussian,mahalanobis,draw,pca,median,mad,outliers,Dual,fit,bayes,search};

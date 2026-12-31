'use strict';
// Statistics and fitting against exact answers and certified reference data.
const assert=require('node:assert/strict'),E=require('../film/tools/studio/estimate'),{random}=require('../film/tools/studio/space');
let checks=0;const near=(got,want,slack,name)=>{checks++;assert.ok(Math.abs(got-want)<=slack,`${name}: ${got} against ${want}`);};
const rand=random(17),normal=()=>Math.sqrt(-2*Math.log(1-rand()))*Math.cos(2*Math.PI*rand());
near(E.sum([1e100,1,-1e100]),1,0,'Compensated sum');
{// Any matrix must be rebuilt, with square axes. The Hilbert matrix is nearly singular.
  const A=Array.from({length:30},()=>Float64Array.from({length:8},normal)),{U,S,V}=E.svd(A);let worst=0,square=0;
  for(let i=0;i<30;i++)for(let j=0;j<8;j++){let s=0;for(let k=0;k<8;k++)s+=U[i][k]*S[k]*V[j][k];worst=Math.max(worst,Math.abs(s-A[i][j]));}
  for(let a=0;a<8;a++)for(let b=0;b<8;b++){let s=0;for(let i=0;i<30;i++)s+=U[i][a]*U[i][b];square=Math.max(square,Math.abs(s-(a===b)));}
  near(worst,0,1e-13,'SVD rebuild');near(square,0,1e-13,'SVD axes');
  const h=E.condition(Array.from({length:8},(_,i)=>Float64Array.from({length:8},(_,j)=>1/(i+j+1))));near(h/1.5257575538060041e10,1,1e-6,'Hilbert condition');}
{// Distance in units of the spread, by hand: cov [[4,2],[2,3]], x = (2,2) gives sqrt(1.5).
  near(E.mahalanobis([2,2],{mean:[0,0],cov:[[4,2],[2,3]]}),Math.sqrt(1.5),1e-14,'Mahalanobis');
  const truth={mean:[1,-2],cov:[[4,2],[2,3]]},rows=Array.from({length:60000},()=>E.draw(truth,rand)),g=E.gaussian(rows);
  near(g.mean[0],1,.03,'Mean of draws');near(g.cov[0][1],2,.08,'Correlation of draws');
  const inside=rows.filter(r=>E.mahalanobis(r,truth)<2).length/rows.length;near(inside,1-Math.exp(-2),.006,'Share within two');
  const p=E.pca(rows);near(p.variance[0],(7+Math.sqrt(17))/2,.12,'Largest variance');
  const back=p.shape(p.code(rows[5]));near(Math.hypot(back[0]-rows[5][0],back[1]-rows[5][1]),0,1e-12,'PCA round trip');}
{const a=Array.from({length:20001},normal);near(E.mad(a),1,.03,'MAD of a normal curve');const b=a.slice();for(let i=0;i<4000;i++)b[i]=1e6;
  // With a fifth pushed far up, the exact value follows from the normal curve.
  near(E.mad(b),1.3828,.04,'MAD with a fifth spoiled');
  assert.equal(E.outliers([1,1.1,.9,1,1.05,50]).filter(Boolean).length,1);checks++;}
{// Derivatives against the exact ones.
  const [x,y]=E.Dual.seed([.7,1.3]),f=x.mul(y).sin().add(x.exp().div(y)).add(y.log().mul(x.sqrt())).sub(x.pow(3));
  near(f.d[0],1.3*Math.cos(.91)+Math.exp(.7)/1.3+Math.log(1.3)*.5/Math.sqrt(.7)-3*.49,1e-14,'Derivative x');
  near(f.d[1],.7*Math.cos(.91)-Math.exp(.7)/1.69+Math.sqrt(.7)/1.3,1e-14,'Derivative y');}
{// NIST StRD Misra1a, certified: b1 = 238.94212918, b2 = 5.5015643181e-4.
  const y=[10.07,14.73,17.94,23.93,29.61,35.18,40.02,44.82,50.76,55.05,61.01,66.40,75.47,81.78],x=[77.6,114.9,141.1,190.8,239.9,289,332.8,378.4,434.8,477.3,536.8,593.1,689.1,760];
  const r=p=>x.map((v,i)=>p[1].mul(-v).exp().mul(-1).add(1).mul(p[0]).sub(y[i]));
  for(const s of [[500,1e-4],[250,5e-4]]){const f=E.fit(r,s);near(f.p[0]/238.94212918,1,1e-7,'NIST b1');near(f.p[1]/5.5015643181e-4,1,1e-7,'NIST b2');near(f.sigma[0]/2.7070075241,1,1e-4,'NIST uncertainty b1');near(f.cost/.12455138894,1,1e-7,'NIST error');}}
{// Rosenbrock's valley, with and without derivatives.
  const f=E.fit(([a,b])=>[b.sub(a.mul(a)).mul(10),a.mul(-1).add(1)],[-1.2,1]);near(Math.hypot(f.p[0]-1,f.p[1]-1),0,1e-9,'Valley');
  const s=E.search(([a,b])=>100*(b-a*a)**2+(1-a)**2,[-1.2,1]);near(Math.hypot(s.p[0]-1,s.p[1]-1),0,1e-5,'Valley without derivatives');}
{// One point in five is nonsense. Plain least squares is pulled away, Huber is not.
  const pts=Array.from({length:200},(_,i)=>[i/100,3-2*i/100+.02*normal()+(i%5===0?8:0)]),r=([a,b])=>pts.map(([x,y])=>b.mul(x).add(a).sub(y));
  const plain=E.fit(r,[0,0]),strong=E.fit(r,[0,0],{huber:.03});
  assert.ok(Math.abs(plain.p[0]-3)>1);near(strong.p[0],3,.03,'Robust start');near(strong.p[1],-2,.03,'Robust slope');checks++;}
{// Bayes: known answer for one number, and the same answer from fit with a prior.
  const prior={mean:[10],cov:[[4]]},b=E.bayes([[1],[1]],[13,15],2,prior);near(b.mean[0],12.666666666666666,1e-12,'Bayes mean');near(b.cov[0][0],4/3,1e-12,'Bayes spread');
  const f=E.fit(([a])=>[a.sub(13).div(2),a.sub(15).div(2)],[0],{prior});near(f.p[0],b.mean[0],1e-9,'Fit with a prior');near(f.cov[0][0],4/3,1e-9,'Fit spread');
  // A direction the data cannot see keeps the uncertainty of the prior.
  const g=E.fit(([a,c])=>[a.add(c.mul(0)).sub(1)],[0,0],{prior:{mean:[0,5],cov:[[1,0],[0,9]]}});near(g.sigma[1],3,1e-9,'Unseen stays uncertain');near(g.p[1],5,1e-9,'Unseen stays at the prior');
  assert.match(E.fit(([a,c])=>[a.add(c.mul(0)).sub(1)],[0,0]).why,/not determined/);checks++;}
{// Stated uncertainty must be honest: the truth lies within two sigma 95 times in 100.
  let hit=0;for(let k=0;k<600;k++){const d=Array.from({length:30},(_,i)=>2*Math.exp(-i/10)+.05*normal()),f=E.fit(([a,b])=>d.map((y,i)=>b.mul(-i).exp().mul(a).sub(y)),[1,.2]);if(Math.abs(f.p[0]-2)<2.048*f.sigma[0])hit++;}
  near(hit/600,.95,.03,'Honest uncertainty');}
console.log(checks+' statistics and fitting answers match.');

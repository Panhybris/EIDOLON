// Light in the words of a photographer: a colour, a warmth in kelvin and a brightness in stops,
// all kept in the three numbers that the film word has.
export const channels=c=>[['red','green','blue'],['redWatts','greenWatts','blueWatts']].find(n=>n.every(f=>c.info.fields.includes(f)))||null;
const sr=v=>v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055,ln=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
export const hexOf=rgb=>{const m=Math.max(...rgb,1e-9);return '#'+rgb.map(v=>Math.round(255*sr(Math.max(0,v/m))).toString(16).padStart(2,'0')).join('');};
export const tintOf=hex=>{const c=[1,3,5].map(i=>ln(parseInt(hex.slice(i,i+2),16)/255)),m=Math.max(...c);return m>0?c.map(v=>v/m):[1,1,1];};
// The colour of a glowing body: Planck's law seen through the CIE curves, as the sums of bells in Wyman, Sloan and Shirley, 2013.
const bell=(x,m,a,b)=>Math.exp(-.5*((x-m)/(x<m?a:b))**2),known=new Map();
export function warm(kelvin){
  const k=Math.round(kelvin);if(known.has(k))return known.get(k);let X=0,Y=0,Z=0;
  for(let l=380;l<=780;l+=5){const e=(l/560)**-5/(Math.exp(1.4387769e7/(l*k))-1);X+=e*(1.056*bell(l,599.8,37.9,31)+.362*bell(l,442,16,26.7)-.065*bell(l,501.1,20.4,26.2));Y+=e*(.821*bell(l,568.8,46.9,40.5)+.286*bell(l,530.9,16.3,31.1));Z+=e*(1.217*bell(l,437,11.8,36)+.681*bell(l,459,26,13.8));}
  const c=[3.2406*X-1.5372*Y-.4986*Z,-.9689*X+1.8758*Y+.0415*Z,.0557*X-.204*Y+1.057*Z].map(v=>Math.max(0,v)),m=Math.max(...c),r=c.map(v=>v/m);if(known.size<4000)known.set(k,r);return r;
}
// The warmth of a colour, or nothing when no glowing body has this colour.
export function kelvinOf(rgb){const m=Math.max(...rgb);if(!(m>0))return null;const c=rgb.map(v=>v/m);let best=null,off=1;for(let i=0;i<=90;i++){const k=1000*20**(i/90),w=warm(k),d=Math.hypot(...w.map((v,j)=>v-c[j]));if(d<off){off=d;best=k;}}return off<.07?Math.round(best/50)*50:null;}

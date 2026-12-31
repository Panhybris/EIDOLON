'use strict';
// Display code values for fast review of rendered PNGs. This is a relative,
// full-range luma histogram, independent of display brightness or calibration.
const {read}=require('../png');
function scope(files){
  const hist=Array.from({length:256},()=>0);
  let dark=0,bright=0,anyClip=0,pixels=0,sum=0;
  for(const file of files) {
    const {w,h,rgb}=read(file);
    pixels+=w*h;
    for(let i=0;i<rgb.length;i+=3){
      const r=rgb[i],g=rgb[i+1],b=rgb[i+2];
      const y=Math.round(.2126*r+.7152*g+.0722*b);
      hist[y]++;sum+=y;
      if(y<=4)dark++;
      if(y>=251)bright++;
      if(r===255||g===255||b===255)anyClip++;
    }
  }
  if(!pixels)throw Error('Provide at least one PNG');
  function percentile(p){
    let left=p*pixels;
    for(let i=0;i<256;i++)if((left-=hist[i])<=0)return i;
  }
  return {frames:files.length,pixels,mean:sum/pixels,p01:percentile(.01),p05:percentile(.05),
    median:percentile(.5),p95:percentile(.95),p99:percentile(.99),nearBlackPct:dark*100/pixels,
    nearWhitePct:bright*100/pixels,channel255Pct:anyClip*100/pixels,histogram:hist};
}
module.exports=scope;

'use strict';
// The colour of a glowing body of a given warmth. Planck's law gives how much it
// sends at every wavelength. The colour bands of air.js, which come from the CIE
// curves, turn that into red, green and blue. White is light of equal energy at
// all wavelengths, which a body at about 5450 degrees comes closest to. So the
// camera is balanced for daylight, as most film is.
const {bands}=require('./air');
function glow(kelvin){
  const c=[0,0,0];
  for(let k=0;k<bands.length;k++){
    const l=(380+10*k)*1e-9,power=Math.pow(l*1e9/560,-5)*(Math.exp(1.438777e-2/(560e-9*kelvin))-1)/Math.expm1(1.438777e-2/(l*kelvin));
    for(let i=0;i<3;i++)c[i]+=bands[k][i]*power;
  }
  return c;
}
const shine=c=>.2126*c[0]+.7152*c[1]+.0722*c[2];
// Brightness one. A candle is redder than any screen can show. Blue below zero becomes zero.
function colour(kelvin){
  const c=glow(kelvin).map(x=>Math.max(0,x)),y=shine(c);
  return c.map(x=>x/y);
}
module.exports={colour,glow,shine};

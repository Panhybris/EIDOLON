'use strict';
// Settings for solid bodies that fall, slide, roll, bounce and stack.
// The look-ahead distance must stay tiny. A larger one feels the floor before
// the body reaches it, and the bounce is lost at some step rates.
const RATE=1920;
const steps=fps=>Math.ceil(RATE/fps);
function world(R,fps){
  const w=new R.World({x:0,y:-9.81,z:0}),p=w.integrationParameters;
  w.timestep=1/(steps(fps)*fps);
  w.numSolverIterations=8;
  p.contact_natural_frequency=480;
  p.normalizedAllowedLinearError=1e-4;
  p.normalizedPredictionDistance=2e-5;
  return w;
}
module.exports={world,steps};

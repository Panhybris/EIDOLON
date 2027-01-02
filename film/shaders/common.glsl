#extension GL_EXT_ray_query : require
#extension GL_EXT_buffer_reference : require
#extension GL_EXT_buffer_reference_uvec2 : require
#extension GL_EXT_scalar_block_layout : require
#extension GL_GOOGLE_include_directive : enable
struct Frame { vec3 cam; float time; vec3 right; float lens; vec3 up; float focus; vec3 fwd; float aperture; int W,H,spp,seed; vec3 keyDir; float keySoft; vec3 keyCol; float fog; vec3 skyLow; float fogHeight; vec3 skyHigh; int nLamps; float exposure,bloom,grain,vignette; int frame,people,set_,bounces; vec3 fogCol; float wet; vec3 boxA; float stainOn; vec3 boxB; float rain; float bend; float clay; uvec2 glowList,glowDensity; int nGlow,nSplat; uvec2 dust;
#ifdef GLASS
  uvec2 shots,clouds;
#ifdef LIGHTS
  uvec2 lantern;
#endif
#endif
};
struct Inst { uvec2 vtx, idx, att; float tint; uint seed; int kind, who; vec4 surface, finish; };
struct Vtx { vec3 p; uint n; };
struct Lamp { vec3 p; float r; vec3 c; float spare; };
layout(buffer_reference, scalar) readonly buffer VBuf { Vtx v[]; };
layout(buffer_reference, scalar) readonly buffer IBuf { uint i[]; };
// Glowing objects as lights: running total of power, the object, and the
// running total of triangle area inside its mesh.
layout(buffer_reference, scalar) readonly buffer FBuf { float f[]; };
struct Glow { float upTo; uint object, triangles; uvec2 areas; vec3 x,y,z,at; };
layout(buffer_reference, scalar) readonly buffer GBuf { Glow g[]; };
layout(buffer_reference, scalar) readonly buffer WBuf { vec4 v[]; };
// Soft blobs: centre and opacity, three rows of the map to a unit sphere,
// then red, green and blue with their change along x, y and z.
struct Blob { vec4 at,a,b,c,red,green,blue; };
layout(buffer_reference, scalar) readonly buffer PBuf { Blob b[]; };
// Dust in the air: two moments of a grid of bytes and the share between them.
struct Cloud { vec3 low; float cell; vec3 tint; float lean; ivec3 size; float mixed; vec2 peak; uvec2 a,b; };
layout(buffer_reference, scalar) readonly buffer CBuf { Cloud c; };
layout(buffer_reference, scalar) writeonly buffer OBuf { vec4 v[]; };
layout(scalar, binding=1) readonly buffer B1 { Frame F; };
layout(scalar, binding=2) readonly buffer B2 { Inst inst[]; };
layout(scalar, binding=3) readonly buffer B3 { vec4 Uall[]; };   // every person's numbers
layout(scalar, binding=4) readonly buffer B4 { Lamp lamps[]; };
layout(scalar, binding=5) buffer B5 { vec4 acc[]; };             // summed light
layout(scalar, binding=6) buffer B6 { vec4 aux[]; };             // summed normal, depth
layout(scalar, binding=7) buffer B7 { vec4 aux2[]; };            // summed colour of the first surface
layout(scalar, binding=8) buffer B8 { uint outp[]; };
layout(scalar, binding=9) buffer B9 { vec4 pyr[]; };
layout(scalar, binding=10) buffer B10 { uint count[]; };
layout(scalar, binding=11) buffer B11 { ivec4 blocks[]; };
layout(scalar, binding=12) readonly buffer B12 { float stain[]; }; // blood on each part of each person: 13 parts of 24x64x24 cells
layout(scalar, binding=13) readonly buffer B13 { float pool[]; };  // blood on the floor, metres deep
layout(buffer_reference, scalar) readonly buffer U32Buf { uint d[]; };
struct LiveExtra {
  vec4 prevCam;       // xyz = prev eye, w = prev lens
  vec4 prevRight;     // xyz = prev right, w = resetTemporal (1=reset)
  vec4 prevUp;        // xyz = prev up, w = hasHdriSky (1=use Uall)
  vec4 prevFwd;       // xyz = prev fwd, w = cloudCover
  vec4 sunDir;        // xyz = normalized sun dir, w = sunIntensity
  vec4 sunCol;        // rgb = linear sun tint, w = fogDensity
  vec4 ocean;         // x = levelY, y = waveH, z = foam, w = time
  vec4 wakes[4];      // xy = world xz, z = yaw rad, w = speed (packed beam in extra)
  vec4 wakeMeta[4];   // x = beam width, y = type (0=skiff,1=ship), z = length, w = active
  vec4 spots[4];      // xyz = origin, w = range
  vec4 spotDirs[4];   // xyz = normalized dir, w = cosHalfAngle
  vec4 spotCols[4];   // rgb = color, w = intensity
  vec4 partPos[64];   // xyz = world pos, w = radius
  vec4 partCol[64];   // rgb = linear color/emission, w = signed alpha (<0 = additive fire/spark/muzzle)
  ivec4 partMeta;     // x = activeCount, y = enableGI (1=on), z = spare, w = spare
  vec4 lensOpt;       // x = fisheye, y = vignetteBoost, z = chroma, w = wireframeOn
};
layout(scalar, binding=14) buffer B14 { vec4 prevAcc[]; };
layout(scalar, binding=15) readonly buffer B15 { LiveExtra L; };
const float PI=3.14159265359, TAU=6.28318530718;
uint hash(uint x){ x^=x>>16; x*=0x7feb352dU; x^=x>>15; x*=0x846ca68bU; return x^(x>>16); }
float r01(uint u){ return float(hash(u)>>8)*(1./16777216.); }
float sat(float v){ return clamp(v,0.,1.); }
float sq(float a){ return a*a; }
vec3 basis(vec3 n,vec3 l){ float s=n.z>=0.?1.:-1.,a=-1./(s+n.z),b=n.x*n.y*a; return l.x*vec3(1.+s*n.x*n.x*a,s*b,-s*n.x)+l.y*vec3(b,s+n.y*n.y*a,-n.y)+l.z*n; }

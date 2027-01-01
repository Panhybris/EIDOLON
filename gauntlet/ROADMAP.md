# Roadmap

Everything the owner asked for on 2026-12-31, in seven briefs. The last brief sets the order: foundations first, one tested step at a time.

- **Tested**: a check in `test/` or `gauntlet/` compares it with an exact answer or a measurement.
- **Partly**: it works, but a piece or an exact check is missing. The note says which.
- **Planned**: no code yet.
- **Left out**: a reason is given.

Nothing moves to "tested" without its check.

## 1. Foundations

| Part | State | Note |
| --- | --- | --- |
| Language, compiler to WebAssembly, runtime | Tested | `tools/eid.js test`, `test/game_lang.js` |
| Repeatable random numbers and results | Tested | Same seed, same picture |
| Principal components, singular values, Mahalanobis distance, median deviation, normal distributions | Tested | `estimate.js`, `test/estimate.js` |
| Bayes, uncertainty of a fit, priors | Tested | Stated uncertainty holds the truth 95 times in 100 |
| Levenberg-Marquardt, automatic derivatives, search without derivatives, outlier rejection | Tested | Certified NIST data to 7 digits |
| Compensated sums, condition numbers | Tested | Precision is not chosen automatically |
| L-BFGS, Adam, CMA-ES, Bayesian optimisation, Sobol sensitivity, Pareto search | Planned | |
| Units checked by the compiler | Tested | `units.js`, `test/units.js`, 400 random formulas and 400 wrong mixes. Not yet for struct fields and object properties |
| One shared world state for light, motion and matter | Partly | Solids, water and pictures share poses. No heat, stress or wetness yet |
| Typed middle layer, SSA, loop and kernel fusion, vector code | Planned | |
| Conjugate gradients | Tested | Used by breaking |
| Multigrid, GMRES, implicit steps | Planned | |

## 2. Light and camera

| Part | State | Note |
| --- | --- | --- |
| Path tracing, aimed light rays, weighing of several methods, random path ending | Tested | |
| Glass, measured metals, thin films, colour splitting, absorption | Tested | |
| GGX with Smith shadowing, energy kept after many bounces | Tested | |
| Lens blur, film response | Tested | |
| Gaussian splats | Tested | |
| Low-discrepancy sampling | Partly | In use, no check of its own |
| SiHTIR lamps in live games | Partly | Measured in one still room |
| Local contrast, edge-aware sharpening, adaptive edge smoothing | Partly | Judged by eye |
| Clean-up of grain, reuse over time | Partly | Game budget round is at 4.8% error |
| Fog, beams, Henyey-Greenstein | Partly | No exact check |
| Motion blur | Partly | 16 looks per frame |
| Skin, light under a surface | Partly | No exact check |
| Brushed metal, Beckmann, wet and dirty surfaces | Planned | |
| Photon maps, caustics from lamps and sun through glass and clear water | Tested | Round Focused light, 1.1%. Not in the live view |
| Two-way paths, VCM, Metropolis, path guiding, manifold methods | Planned | |
| Full spectrum everywhere, polarisation, fluorescence, diffraction | Planned | |
| Overcast sky, CIE law | Tested | `test/weather.js`, within 2% |
| Clear sky: Rayleigh, haze, ozone, many bounces | Tested | `studio_day`, `test/air.js`, 1% from random paths. Haze uses Henyey-Greenstein, not full Mie |
| The sun's round disc, at true size and brightness | Tested | `studio_day`, `test/air.js --gpu`, light within 1.3%. Not flattened near the horizon |
| Lamp reflections on metal and gloss | Tested | Gauntlet round Lamp reflections, 0.3% |
| Clouds with volume | Partly | `studio_clouds`, `test/clouds.js`. Light within 2.0% of an exact count; unbiased ratio tracking (sun bias -0.28%), 5-octave crisp cumulus edges + matte view-aligned denoise guide (5.38x cleaner belly at 64 spp, 1280x720). Shapes are puff on puff, not grown by air. Not in live view; render time grew on thick clouds |
| Humidity | Planned | |
| Sensor noise, colour fringes, rolling shutter, vignetting check, ACES | Planned | |
| PSNR, SSIM, Delta E | Planned | LPIPS needs a download |
| ReSTIR | Left out | Patented. The owner wants to sell safely. SiHTIR does this job |

## 3. Shapes

| Part | State | Note |
| --- | --- | --- |
| Triangle meshes, turned shapes, cracked rock, waves | Partly | Wave heights tested |
| NURBS, distance fields, solid geometry, remeshing, subdivision, surface reconstruction | Planned | |
| Erosion, L-systems, reaction-diffusion, growth | Planned | |

## 4. Solids

| Part | State | Note |
| --- | --- | --- |
| Falling, bouncing, sliding, rolling, collisions, stacks, fast bodies against thin walls | Tested | `test/forces.js`, 126 answers. Engine: Rapier, Apache-2.0 |
| Floating, tilting, righting, sinking, extra water mass | Tested | `studio_float`, `test/floating.js` |
| The body pushes the water back, wetness after leaving it | Tested | `studio_wake`, `wake.js`, `test/wake.js` (10/10). Shallow-water Arakawa-C wake: wave speed 2.000 vs 1.981 m/s (0.96%), exact volume conservation, symmetry 2.3e-15, 2-way radiation damping (-81.3%), exponential drying & optical wetness darkening |
| Moving and turning platforms | Planned | |
| Breaking by stress and strength | See section 6 | |
| Soft bodies, cloth, ropes, hair | Partly | `studio_cloth`, `studio_soft`, `test/soft.js` (14/14). XPBD cloth (Hooke's law within 0.6%, sphere drape zero penetration, wind) + Stable Neo-Hookean tetrahedral soft bodies (volume err 2.49%, minDetF 0.726, momentum conserved). Ropes, hair strands, and cloth self-collision still planned |
| Heat, melting, freezing, evaporation | Planned | |

## 5. Water and air

| Part | State | Note |
| --- | --- | --- |
| Navier-Stokes with smoothed particles: pressure, viscosity, walls, momentum | Tested | `fluid.js`, `test/fluid.js`. Not yet a scene function |
| Single drops: fall, drag, trembling, break-up, mass, momentum | Tested | `drops.js`, `test/drops.js`. Fall speed is good to 8% |
| Ripples and sparkles of a windy sea | Partly | Same picture on every computer. How far the tilts spread is chosen by eye, wider than measured at sea |
| Spray from breaking crests and hulls | Partly | `studio_spray`. Flight is tested. How many drops leave a crest is a guess |
| Surface tension in the particle fluid | Left out for now | Three formulas failed the trembling-drop check |
| Sticking, joining, contact angle, soaking | Planned | |
| FLIP, APIC, MPM, lattice Boltzmann, turbulence models, oil and blood | Planned | |

## 6. Breaking

| Part | State | Note |
| --- | --- | --- |
| Stress in beams and columns, breaking force, mass and momentum of the pieces | Tested | `studio_masonry`, `test/breaking.js` |
| Walls that crack, topple and shatter on landing | Partly | No picture-by-picture check against a real test |
| Irregular pieces of brick, concrete and glass | Tested | Shapes match measured rock fragments. `test/breaking.js`. Not compared with a filmed brick |
| Hard, fast blows that punch a hole | Tested | Matches the stress wave in a bar within 1%. No picture-by-picture check against a real test |
| Dust and visible mortar | Tested | Light and fall match theory. `test/dust.js`. The amount of dust per crack is an estimate |
| Bending metal, splinters | Planned | `studio_fracture` is an older animation, not physics |

## 7. People

| Part | State | Note |
| --- | --- | --- |
| Statistics for shapes | Tested | The maths only |
| Heads and faces from anatomy, ageing, asymmetry | Planned | Needs licensed scans. No numbers will be invented |
| Muscles, walking, balance, expressions, eyes, hair, clothes | Planned | |
| Faces rebuilt from photos | Planned | Only with permission of the person shown |

## 8. Fitting scenes to photos

| Part | State | Note |
| --- | --- | --- |
| Fitting engine | Tested | |
| Camera, light and material from photos, differentiable renderer | Planned | |
| Learned helpers | Planned | Always optional |

## Order from here

1. Units in the compiler. Done.
2. Irregular pieces. Done. Hard blows that punch through. Done. Dust and mortar. Done.
3. Light through glass with a caustic round. Done. Ripple strength of windy seas set on purpose. Done. Clouds with volume v2 (ratio tracking, finer edges, clean denoising). Done.
4. Soft bodies and cloth. Done (`studio_cloth`, `studio_soft`). Water that is pushed back and wetness. Done (`studio_wake`). Next: item 5 (head from licensed scans, skin round, eyes).
5. A head from licensed scans, skin round, eyes.
6. Muscles and walking.
7. Fitting from photos.

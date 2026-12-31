# Roadmap

Two briefs from the owner, 2026-12-31: photoreal light and materials, and one physics for solids, fluids and destruction. This page says what is true today. "Tested" means a check in `test/` or `gauntlet/` compares it with an exact answer. Nothing moves to "tested" without that check.

## Light and materials

| Part | State |
| --- | --- |
| Path tracing, aimed light rays, several sampling methods weighed together, random path ending | Tested |
| Energy kept by rough metal, gloss, varnish, matte | Tested |
| GGX surfaces, Fresnel for glass and measured metals, thin films, colour splitting in glass, absorption in glass | Tested |
| Lens blur, film response | Tested |
| Lamps with shadows in live games (SiHTIR) | Working. Measured, no gauntlet round yet |
| Gaussian splats | Tested |
| Detail around the subject: local contrast, sharpening, edge smoothing | Working. Judged by eye only |
| Skin, scattering under a surface | Partly. No exact check |
| Fog and beams, Henyey-Greenstein | Working. No exact check |
| Rayleigh and Mie sky, humidity | Not started |
| Photon mapping, two-way path tracing, caustics by light rays | Not started |
| Brushed metal (direction-dependent shine) | Not started |
| Rolling shutter, colour fringes, sensor response | Not started |
| PSNR, SSIM and LPIPS against photographs | Not started. LPIPS needs a download |

## Solids

| Part | State |
| --- | --- |
| Fall, bounce, slide, hold on a slope, roll, collide, fast objects against thin walls, stacks | Tested |
| Broad phase, narrow phase, contact memory, impulse solver, sleeping | From Rapier (Apache-2.0) |
| Floating objects | Simple. Follows the water, no forces |
| Moving and turning platforms | Not started |
| Breaking by stress, material strength, new fragments with true mass | Not started. `studio_fracture` is an animation of a breaking planet |
| Extended position-based dynamics | Left out for now. Check patents first |

## Fluids and surfaces

| Part | State |
| --- | --- |
| Waves, foam where waves fold, rain rings | Working. Wave height tested |
| Smoothed particle fluid, surface tension, viscosity | Not started |
| Droplets that break up, join and stick | Not started |
| Wet marks, dirt and dust that stay on an object | Not started |

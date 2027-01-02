# Third-party components

The repository includes source, a lockfile and rendered examples. Install packages separately. Keep the notices when redistributing the corresponding materials.

The [dependency inventory](dependencies.json) identifies the reviewed Studio archives, development tools and platform inputs. Run `node tools/audit-dependencies.js` to check the pinned direct and transitive packages and notices. [Release review](docs/COMMERCIAL-REVIEW.md) describes the scope and unresolved checks.

## Compiler measurements and optional build tools

The project owner supplied the EIDOLON speed prompt and speed lab for local comparisons. The [speed report](docs/SPEED-LAB.md) includes measurements from those probes. The archive, scripts and supplied third-party measurements are excluded from the repository. The compiler changes, local workload programs and benchmark harness were written for this project.

The numerical compiler, loop optimizations, benchmark and native command-line driver are written for this project. The following tools are installed separately. No third-party tool binaries or benchmark executables are in the repository.

- [WABT 1.0.39](https://github.com/WebAssembly/wabt/releases/tag/1.0.39) supplies wasm2c and its C runtime. Copyright 2018 WebAssembly Community Group participants, Apache-2.0. The optional native executable includes that runtime. Include the [license](licenses/Apache-2.0.txt) and applicable upstream notices with distributions.
- [Zig 0.14.1](https://ziglang.org/download/) supplies the C and C++ toolchain used for native tests and measurements. The Zig distribution includes its own license and separate compiler, platform and runtime notices. Review the notices for the chosen target when distributing linked binaries.
- [Node.js 24.19.0](https://github.com/nodejs/node/blob/v24.19.0/LICENSE) runs the build tools and the standard Wasm desktop launcher. Native Film games use an original C interface and the existing .NET host. No Node SDK or Node runtime is linked or packaged. The [runtime notices](licenses/native-runtime.txt) retain Node attribution for earlier builds alongside Zig and Windows component notices.
- [MinGW-w64](https://github.com/mingw-w64/mingw-w64/blob/master/COPYING) is part of the existing Windows toolchain. Its general ZPL-2.1 notice has component-specific exceptions. Check the linked objects for each release. No authorization to bundle the whole toolchain is implied.

## @dimforge/rapier3d-compat 0.19.3 (Apache-2.0)

[Package source](https://registry.npmjs.org/@dimforge/rapier3d-compat/-/rapier3d-compat-0.19.3.tgz)

Rapier JavaScript bindings and WASM are installed separately. See [Rapier](https://github.com/dimforge/rapier.js) and licenses/Apache-2.0.txt.

## three 0.180.0 (MIT)

[Package source](https://registry.npmjs.org/three/-/three-0.180.0.tgz)

The MIT License

Copyright © 2010-2025 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.


## opentype.js 1.3.4 (MIT)

[Package source](https://registry.npmjs.org/opentype.js/-/opentype.js-1.3.4.tgz)

The MIT License (MIT)

Copyright (c) 2020 Frederik De Bleser

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of
the Software, and to permit persons to whom the Software is furnished to do so,
subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.


## tiny-inflate 1.0.3 (MIT)

[Package source](https://registry.npmjs.org/tiny-inflate/-/tiny-inflate-1.0.3.tgz)

MIT License

Copyright (c) 2015-present Devon Govett

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.


## string.prototype.codepointat 0.2.1 (MIT)

[Package source](https://registry.npmjs.org/string.prototype.codepointat/-/string.prototype.codepointat-0.2.1.tgz)

Copyright Mathias Bynens <https://mathiasbynens.be/>

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.


## Generated Vulkan declarations

The C# declarations in film/src/Vk.cs adapt the C interface in vulkan_core.h. Copyright 2015–2026 The Khronos Group Inc. The [current header](https://github.com/KhronosGroup/Vulkan-Headers/blob/main/include/vulkan/vulkan_core.h) offers Apache-2.0 or MIT. The Apache license is reproduced here. The exact input header revision was not recorded. Keep the applicable notices with redistributions.

## External tools

Node.js, .NET, glslc, GPU drivers, system fonts and FFmpeg are installed separately. No executable, video codec, font file or third-party project checkout is included. Check the actual binary, font and codec terms for your deployment.

If you sell a product made with EIDOLON:

- Do not put FFmpeg inside it. Many FFmpeg builds use GPL parts such as x264. Making a video with it and selling the video is allowed by its licence. H.264 also has a patent pool with its own terms for some paid uses.
- Lettering uses Arial Bold on Windows unless you pass another font. Choose a font under the SIL Open Font License if the letter shapes ship inside a product.
- Keep this file and `licenses/` with it. MIT and Apache-2.0 ask for their notices to travel along. Exported web games carry the four files of three.js 0.180.0 that they need, and its text in [licenses/three.txt](licenses/three.txt). Desktop games start with a small program of .NET, MIT, in [licenses/dotnet.txt](licenses/dotnet.txt).

## Left out on purpose

- ReSTIR (reservoir resampling reused between pixels and pictures) is not included. NVIDIA is the listed owner of [US 12,423,906](https://patents.google.com/patent/US12423906), and related patents such as [US 11,816,781](https://patents.justia.com/patent/11816781) are granted. The live view uses plain importance sampling instead.
- The [original Gaussian splatting program](https://github.com/graphdeco-inria/gaussian-splatting) is for non-commercial use only. None of it is used. Our reader and renderer were written from the paper. Captures made by other people have their own licences.
## Intermission and human movement

- The source mesh is Dan Ulrich's **Body Female - Realistic** in [Human Base Meshes 1.4.1](https://www.blender.org/download/demo-files/) by Blender Studio and the community, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The optional male variant uses **Body Male - Realistic**, also credited to Dan Ulrich under CC0 in the file. `film/people/female.body` and `film/people/male.body` are adapted copies of both bodies, packed by `tools/pack_body.py`, with a smooth form in place of what the clothes cover. The reviewed `human_base_meshes_bundle.blend` has SHA-256 `d1049baddcb24d01d6ba60a21f0ee7bffc39a982b6fcf3241c7f21e83598489f`. The final film uses the female model. EIDOLON fits the face, eyes, clothing and limbs, supplies skin weights and facial deformations, and generates the groom and the entire performance. The source bundle is external.
- The [glTF 2.0 animation specification, Appendix C](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#interpolation-cubic) defines the sampler format and evaluation rules. The controller, stride tables, joint solver, blend shapes, camera path and contact effects are project work. No external motion data, recordings, model weights, sound library or score are included.
- The strand solver in `film/src/Sway.cs` credits Baraff (1996) for chains of constraints, Ryckaert, Ciccotti and Berendsen (1977) for SHAKE, and Han and Harada (2012) for hair style preservation. These are method references.
- The eye and head coordination in `film/tools/studio/alive.js` credits Flash and Hogan (1985), Flash and Henis (1991), Bahill, Clark and Stark (1975), Carpenter (1988), Guitton and Volle (1987), Stahl (1999) and Evinger and colleagues (1991, 1994). The project implements the timing and pose calculations locally.
- The local asset and movie tools use [Blender](https://www.blender.org/about/license/), [Python](https://docs.python.org/3/license.html), [NumPy](https://numpy.org/doc/stable/license.html), [SciPy](https://github.com/scipy/scipy/blob/main/LICENSE.txt) and, for checks only, [Numba](https://github.com/numba/numba/blob/main/LICENSE) and [Pillow](https://github.com/python-pillow/Pillow/blob/main/LICENSE), and the installed [FFmpeg](https://ffmpeg.org/legal.html) with libx264. None of those binaries is included in this change. Check the actual build and relevant codec rights before distributing an encoder. The existing Studio dependencies keep their notices above.
- The visual study used Louis Le Prince, [Man Walking Around a Corner](https://commons.wikimedia.org/wiki/File:Man_Walking_Around_A_Corner.gif) (1888, subsequent copy), listed as [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). This was a viewing reference only. The recording, extracted frames and any derived animation data are excluded from the project and film.

See [the reproduction and review notes](docs/HUMAN_MOTION.md) for what was measured, limitations, and outstanding patent questions.

## Material and lighting references

The [ambientCG CC0 terms](https://docs.ambientcg.com/license/) apply to the following source assets. Wood058, Wood092, Cardboard005, Rock054, Fabric085 and Leather037 supplied the colour and roughness statistics used to fit the six built-in material models. The dusk environment includes the upper hemisphere from EveningSkyHDRI043B at 2K, converted to planar 16-bit floating point. Each JSON file records its input and hash. These inputs are third-party contributions.

- [Wood058](https://ambientcg.com/view?id=Wood058)
- [Wood092](https://ambientcg.com/view?id=Wood092)
- [Cardboard005](https://ambientcg.com/view?id=Cardboard005)
- [Rock054](https://ambientcg.com/view?id=Rock054)
- [Fabric085](https://ambientcg.com/view?id=Fabric085)
- [Leather037](https://ambientcg.com/view?id=Leather037)
- [EveningSkyHDRI043B](https://ambientcg.com/view?id=EveningSkyHDRI043B)

## Optical constants

`film/tools/studio/materials/metals.json` holds the refractive index and absorption of six metals from the [refractiveindex.info database](https://github.com/polyanskiy/refractiveindex.info-database), released under CC0 1.0. The original measurements are Johnson and Christy (1972, 1974) and Rakic (1995). Each entry names its paper.

## Ideas from skills

The working method in [gauntlet/PROMPT.md](gauntlet/PROMPT.md) and the craft rules in [gauntlet/CRAFT.md](gauntlet/CRAFT.md) use ideas and starting values from public skills for AI agents. They are written in our own words. No code and no text was copied. The list with versions and licences (MIT and Apache-2.0) is at the end of [gauntlet/CRAFT.md](gauntlet/CRAFT.md#where-this-comes-from). The limits for flashes, contrast and letter size are cited from the [Web Content Accessibility Guidelines 2.2](https://www.w3.org/TR/WCAG22/) of the W3C.

## Code that follows other programs

Parts of our code were written after the source of these programs, step by step. Their licences allow that and the sale of it. They ask for their notice, which stands in `licenses/` and travels with every game that is built.

- Light in hair: the functions in `film/shaders/hair.glsl` follow `src/materials/hair.cpp` of [pbrt-v3](https://github.com/mmp/pbrt-v3), BSD 2-Clause, copyright 1998-2015 Matt Pharr, Greg Humphreys and Wenzel Jakob. Text: [licenses/pbrt-v3.txt](licenses/pbrt-v3.txt).
- Rigid bodies in games: `lib/physics.eid` follows the solver of [Box2D](https://github.com/erincatto/box2d), version 3, MIT, copyright 2022 Erin Catto. Text: [licenses/box2d.txt](licenses/box2d.txt).

## Published methods

These are formulas implemented from papers. No code was copied, except where the next part says so.

- Colour matching curves: Wyman, Sloan and Shirley, *Simple Analytic Approximations to the CIE XYZ Color Matching Functions*, JCGT 2(2), 2013.
- Reflectance at grazing angles: Kutz, Hasan and Edmondson, *Novel aspects of the Adobe Standard Material*, 2021.
- Light lost and returned by rough surfaces: Heitz, *Understanding the Masking-Shadowing Function in Microfacet-Based BRDFs*, JCGT 3(2), 2014. Heitz, *Sampling the GGX Distribution of Visible Normals*, JCGT 7(4), 2018. Turquin, *Practical multiple scattering compensation for microfacet models*, 2019. Kulla and Conty, *Revisiting Physically Based Shading at Imageworks*, 2017.
- The multipliers in the integer hash of `film/shaders/common.glsl` and `film/src/Geo.cs` come from [hash-prospector](https://github.com/skeeto/hash-prospector), released into the public domain under the Unlicense.
- Sea: Gerstner, *Theorie der Wellen*, 1809. Tessendorf, *Simulating Ocean Water*, 2001, for the folding measure that places foam. Cox and Munk, *Measurement of the Roughness of the Sea Surface from Photographs of the Sun's Glitter*, 1954.
- Sparkle: Yan et al., *Rendering Glints on High-Resolution Normal-Mapped Specular Surfaces*, 2014. Deliot and Belcour, *Real-Time Rendering of Glinty Appearances using Distributed Binomial Laws on Anisotropic Grids*, 2023. Only the idea of counting facets is used; the counting itself is our own.
- Rain: Atlas, Srivastava and Sekhon, *Doppler Radar Characteristics of Precipitation at Vertical Incidence*, 1973, for fall speeds. Garg and Nayar, *Vision and Rain*, 2007, for the brightness of a drop.
- Light beams in haze: Kulla and Fajardo, *Importance Sampling Techniques for Path Tracing in Participating Media*, 2012.
- Lamps in the live view: Shirley, Wang and Zimmerman, *Monte Carlo Techniques for Direct Lighting Calculations*, 1996.
- SiHTIR: Williams, *Casting Curved Shadows on Curved Surfaces*, 1978, for looking from the lamp; Chebyshev's inequality, 1867; Kahn and Marshall, *Methods of Reducing Sample Size in Monte Carlo Computations*, 1953, for adding the difference.
- The sun's darker edge: Eddington's linear law, I = 0.4 + 0.6 cos, from *The Internal Constitution of the Stars*, 1926. Formula only.
- Clear sky: sunlight, Rayleigh and ozone cross sections from Table 7-4 of *Atmospheric Ozone 1985*, NASA and WMO. Check formula: Bodhaine and others, *On Rayleigh Optical Depth Calculations*, 1999. Method: Chandrasekhar, *Radiative Transfer*, 1950.
- Twilight, moon and stars: density of the air from the *US Standard Atmosphere*, 1976, a work of the United States government. Brightness of the phases of the moon: Allen, *Astrophysical Quantities*, 1973. Shading of its face: the law of Lommel and Seeliger, 1887. The places of its dark plains are common knowledge. Its craters, the stars and the Milky Way are made by rule. Twilight is checked against Janiczek and DeYoung, *Computer Programs for Sun and Moon Illuminance*, US Naval Observatory Circular 171, 1987.
- Many lamps, and light from glowing bodies: Shirley, Wang and Zimmerman, *Monte Carlo Techniques for Direct Lighting Calculations*, 1996. Planck's law. The colours are checked against Wyman, Sloan and Shirley, *Simple Analytic Approximations to the CIE XYZ Color Matching Functions*, 2013.
- Brightness of an overcast sky: Moon and Spencer, *Illumination from a Non-uniform Sky*, 1942, the CIE overcast sky.
- Small waves in groups: Longuet-Higgins, *Statistical Properties of Wave Groups in a Random Sea State*, 1984. Slopes of a windy sea: Cox and Munk, 1954.
- Foam: Worley, *A Cellular Texture Basis Function*, 1996.
- Detail around the subject: Kuffler, 1953, for centre against surround in the eye; Tomasi and Manduchi, *Bilateral Filtering*, 1998.
- Particle liquid: Monaghan, *Simulating Free Surface Flows with SPH*, 1994; Wendland, 1995; Morris, Fox and Zhu, 1997; Molteni and Colagrossi, 2009; Adami, Hu and Adams, 2012; Fourtakas and others, 2019.
- Drops: Schiller and Naumann, 1933; O'Rourke and Amsden, 1987; Liu, Mather and Reitz, 1993; Mundo, Sommerfeld and Tropea, 1995. Checked against Gunn and Kinzer, 1949.
- Land: Perlin, *Improving Noise*, 2002; Musgrave, Kolb and Mace, *The Synthesis and Rendering of Eroded Fractal Terrains*, 1989; Musgrave, 1994, for unevenness that is calm in low places; Braun and Willett, *A very efficient O(n), implicit and parallel method to solve the stream power equation*, 2013; Barnes, Lehman and Mulla, *Priority-Flood*, 2014; Douglas and Peucker, 1973; Catmull and Rom, 1974; Worley, 1996; Hanika, *Hacking the Shadow Terminator*, 2021. Our own code. No patent on these methods is known to us.
- Floating: Archimedes; Lamb, *Hydrodynamics*, 1932.
- Breaking: Kawai, 1978; Hertz, 1882; Hestenes and Stiefel, 1952. Strengths are typical handbook values.
- Dust: Stokes, 1851; Stam, *Stable Fluids*, 1999 (US patent 6,266,071, listed as expired); Woodcock and others, 1965; Henyey and Greenstein, 1941; Kubelka and Munk, 1931; van de Hulst, 1980.
- Light through glass: Jensen, *Global Illumination using Photon Maps*, 1996.
- Clouds: Worley, *A Cellular Texture Basis Function*, 1996; Woodcock and others, 1965; Henyey and Greenstein, 1941; van de Hulst, 1980. Formulas only, no code copied.
- Statistics and fitting: Hestenes, 1958; Levenberg, 1944; Marquardt, 1963; Huber, 1964; Nelder and Mead, 1965; Neumaier, 1974; Nielsen, 1999. Checked with the public Misra1a data of the US standards institute NIST.
- Hair light: Marschner, Jensen, Cammarano, Worley and Hanrahan, *Light Scattering from Human Hair Fibers*, 2003. d'Eon, Francois, Hill, Letteri and Aubry, *An Energy-Conserving Hair Reflectance Model*, 2011. Chiang, Bitterli, Tappan and Burley, *A Practical and Controllable Hair and Fur Model for Production Path Tracing*, 2016.
- Skin light: Chiang, Kutz and Burley, *Practical and Controllable Subsurface Scattering for Production Path Tracing*, 2016.
- Colour of veins: Kienle, Lilge, Vitkin, Patterson, Wilson, Hibst and Steiner, *Why Do Veins Appear Blue?*, 1996, for the reason that red light is missing over a vein. The numbers are our own, judged by eye.
- Not used, because it is patented: cleaning a picture by measuring how light depends on lean and colour around a pixel (Disney, US 10,096,088). Our skin light is split into an even and a fine part before the filter instead.
- Body parts that follow joints: Baran and Popovic, *Automatic Rigging and Animation of 3D Characters*, 2007, for spreading the weights.
- Clothes: Baraff and Witkin, *Large Steps in Cloth Simulation*, 1998. Bergou, Wardetzky, Harmon, Zorin and Grinspun, *A Quadratic Bending Model for Inextensible Surfaces*, 2006. Ericson, *Real-Time Collision Detection*, 2005, for the nearest place on a triangle. Boubekeur and Alexa, *Phong Tessellation*, 2008. No patent search was made for these four. Volino and Magnenat-Thalmann, *Resolving Surface Collisions through Intersection Contour Minimization*, 2006, for the idea of shortening the line where cloth goes through cloth. The direction is our own derivation. A short web search found no patent on it. Pixar's patents on global intersection analysis describe another method, which is not used here.
- Gaussian splats: Kerbl, Kopanas, Leimkuehler and Drettakis, *3D Gaussian Splatting for Real-Time Radiance Field Rendering*, 2023, for the model and the file layout. Enderton, Sintorn, Shirley and Luebke, *Stochastic Transparency*, 2010, for blending without sorting.
- Sound: Bristow-Johnson, *Audio EQ Cookbook*, for the band-pass. Schroeder, *Natural Sounding Artificial Reverberation*, 1962.

`examples/paper_boat.eid` follows the three-shot brief of the [paper boat film](https://github.com/VikramjitSarkar/bloodshot-ai-movie-guide) made with Bloodshot. That page has no licence, so no code, text, picture, sound or footage from it is used here.

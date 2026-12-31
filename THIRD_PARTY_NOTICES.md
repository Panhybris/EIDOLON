# Third-party components

The repository includes source, a lockfile and rendered examples. Install packages separately. Keep the notices when redistributing the corresponding materials.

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

## Published methods

These are formulas implemented from papers. No code was copied.

- Colour matching curves: Wyman, Sloan and Shirley, *Simple Analytic Approximations to the CIE XYZ Color Matching Functions*, JCGT 2(2), 2013.
- Reflectance at grazing angles: Kutz, Hasan and Edmondson, *Novel aspects of the Adobe Standard Material*, 2021.
- Light lost and returned by rough surfaces: Heitz, *Understanding the Masking-Shadowing Function in Microfacet-Based BRDFs*, JCGT 3(2), 2014. Heitz, *Sampling the GGX Distribution of Visible Normals*, JCGT 7(4), 2018. Turquin, *Practical multiple scattering compensation for microfacet models*, 2019. Kulla and Conty, *Revisiting Physically Based Shading at Imageworks*, 2017.
- The multipliers in the integer hash of `film/shaders/common.glsl` and `film/src/Geo.cs` come from [hash-prospector](https://github.com/skeeto/hash-prospector), released into the public domain under the Unlicense.

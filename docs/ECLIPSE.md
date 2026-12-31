# Inside Eclipse

[Scene source](../examples/eclipse.eid) · [Executable checks](../test/eclipse.js) · [Handbook](HANDBOOK.md)

## Shot brief

> Create a four-second continuous macro shot of a tabletop brass orrery in a dark blue observatory. Start close to the toothed dial. Pull back on a slight arc as two brass meridians turn in opposite directions. A dark stone moon crosses a warm miniature sun near 2.2 seconds. Leave a thin glowing rim. A smaller blue glass planet bends the light below it. Reveal the stepped base, faint reflections on dark wood, soft distant lamps and drifting dust. Let the escapement tick twice a second. Build everything from code. Deliver 3840 × 2160 at 60 fps with no title or cut.

[The scene](../examples/eclipse.eid) implements this brief as one self-contained program. The [handbook](HANDBOOK.md) explains the camera, surface and animation functions.

## What the camera sees

| Frame | Time | Cue |
| ---: | ---: | --- |
| 0 | 0.000 s | Start close enough to crop the brass teeth. |
| 66 | 1.100 s | Separate the moving rings from the dial. |
| 132 | 2.200 s | The moon passes in front of the lamp. |
| 239 | 3.983 s | The base comes into view as the lens pulls away. |

Run `node test/eclipse.js` after installing the [scene dependencies](../README.md#start-with-node). The test projects the sun, moon and glass centers through all 240 camera poses. It checks the screen margins, frame-to-frame movement and depth ordering at conjunction. The reference run put the centers 11.58 pixels apart on frame 132. The test measures framing and timing. Judge the materials, reflections and motion in the finished clip.

## Lighting, focus and movement

Pass these options to `still`, `board` or `make`. Combine them by repeating `--set`.

| Option | Default | Effect |
| --- | ---: | --- |
| `--set haze=0` | 0.001 | Remove atmospheric scattering for a clean lighting check. |
| `--set contrast=1.28` | 1.46 | Soften the contrast around middle gray. |
| `--set bloom=0.1` | 0.061 | Increase the glow around bright sources. |
| `--set drive=-1` | 1 | Reverse the two bands while keeping the transit time. |
| `--set sun=bbddff` | ffb14f | Change the luminous sphere's tint. The surrounding lights keep their own colors. |
| `--set fstop=8` | 6.3 | Narrow the aperture to bring more of the mechanism into focus. |
| `--set rays=0` | 1.04 | Remove the thin lens rays while retaining bloom. Valid strengths run from 0 to 3. |
| `--set angle=30` | 13 | Rotate the six-ray pattern in degrees. |

```powershell
.\eid still examples/eclipse.eid 132 --size 1280x720 --out warm.png
.\eid still examples/eclipse.eid 132 --size 1280x720 --set sun=bbddff --set fstop=8 --out cool.png
.\eid studio proof examples/eclipse.eid --strict --out orbit.json
.\eid studio probe examples/eclipse.eid --picks 0,66,132,180,239 --out estimate.json
```

The shot uses 68 shared meshes, 1,197 instances, 375,044 triangles in the mesh library and eight lights. Each frame uses 48 samples per pixel distributed over six times inside a 180° shutter. Paths can reach seven bounces. The artist sets the orbits and the camera path in code. The renderer computes visibility, shadows, surface reflections and refraction. Its six-ray glare approximates a lens in image space.

The eight audible ticks come from damped impacts. The source position relative to the camera determines stereo placement, attenuation and travel delay. No recorded audio or music is required.

## Linear output

```powershell
.\eid still examples/eclipse.eid 132 --out eclipse.exr
.\eid studio plates examples/eclipse.eid --picks 0,132,239 --linear --out plates
```

The EXR contains linear scene radiance before the display transform. The plates command writes a display PNG and raw RGBA32F data per requested frame. Use a fresh output directory.

# EIDOLON

Write a film as a program. EIDOLON compiles typed `.eid` files to WebAssembly, builds 3D scenes from code and traces light with Vulkan. The same language runs calculations, processes data and tests its own functions.

[![Eclipse, a brass orrery in an observatory with a glowing sun and a blue glass satellite](media/eclipse.jpg)](docs/ECLIPSE.md)

**Eclipse** · Four seconds of clockwork at 3840 × 2160 and 60 fps  
[Read the shot brief](docs/ECLIPSE.md#shot-brief) · [Open the scene](examples/eclipse.eid) · [Check the orbit](test/eclipse.js) · [Read the handbook](docs/HANDBOOK.md)

A stone moon moves between the lens and a miniature sun. Two brass bands turn in opposite directions. A blue glass planet passes below the eclipse as the camera reveals the base of the instrument. The model, materials, movement and eight ticks of the clock are described in [one editable file](examples/eclipse.eid).

## Start with Node

Run the following from the repository root with Node.js 24. The math example fits a line to four measurements, runs a Fourier transform and checks the result of a Fresnel calculation.

```sh
node tools/eid.js run examples/lab.eid
node tools/eid.js test examples/lab.eid
node tools/eid.js help math
```

Check the Eclipse scene before rendering. Install the pinned scene packages and run the test. It checks all 240 frames for framing, motion and alignment.

```sh
npm ci --ignore-scripts --prefix film/tools/studio
node test/eclipse.js
```

## Build Studio on Windows

The 3D renderer uses the Windows Vulkan loader. Use a driver with Vulkan 1.2, hardware ray queries and acceleration structures. Install the [.NET 11 SDK](https://dotnet.microsoft.com/download/dotnet/11.0), [Vulkan SDK](https://vulkan.lunarg.com/sdk/home) with `glslc`, and [FFmpeg](https://ffmpeg.org/download.html) with `ffprobe`, libx264 and AAC on PATH. The build tool also accepts a full compiler path in `GLSLC`.

After the npm command above, open PowerShell in this directory.

```powershell
node tools/build-studio.js
.\eid new eclipse my-shot.eid
.\eid board my-shot.eid --size 640x360 --picks 0,75,132,239 --cols 2
.\eid still my-shot.eid 132 --size 1920x1080 --set angle=30
.\eid make my-shot.eid --out my-shot.mp4 --review my-shot.html
```

The last command renders the full UHD shot. Allow several GB of temporary space for frame images. Use `--size 1280x720` to preview the camera move. The [shot guide](docs/ECLIPSE.md) explains the eight controls and the render budget.

## Write a shot

Save this as `pearl.eid` and run `.\eid make pearl.eid`. Distances are in metres and time is in seconds.

```text
film "Pearl" 2s {
  sky(#273344)
  camera(0, -0.5, 1, 4)
  camera(2,  0.5, 1, 3.5)
  lamp(-2,3,2)
  paint(#5fa88e, roughness:0.23, clearcoat:0.6)
  ball(0,0,0,0.65)
}
```

| What you want to do | Where to start |
| --- | --- |
| Light glass, wood and ceramics | [Still life](examples/still_life.eid) |
| Animate a fracture and inspect contacts | [Breakthrough](examples/breakthrough.eid) |
| Assemble a timeline and mix sound | [Editing](docs/EDITING.md) |
| Read CSV, test a function or ship a Node program | [Development](docs/DEVELOPMENT.md) |
| Look up a camera or shader call | `.\eid help lens` or `.\eid help film` |

## Project scope

This repository contains the compiler, Node host, core libraries, Studio scene renderer, timeline, examples and tests. The film tools compile and render scene code locally.

Third-party components and material sources are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). No open-source license has been selected for the original EIDOLON code or the film.

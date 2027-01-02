# EIDOLON

Write films and native desktop 3D games as code. EIDOLON compiles typed `.eid` files to WebAssembly, builds and rigs 3D scenes from code, and traces light in real time and offline with **Vulkan 1.2 hardware ray tracing**.

[![Eclipse, a brass orrery in an observatory with a glowing sun and a blue glass satellite](media/eclipse.jpg)](docs/ECLIPSE.md)

**Eclipse** · Four seconds of clockwork at 3840 × 2160 and 60 fps  
[Read the shot brief](docs/ECLIPSE.md#shot-brief) · [Open the scene](examples/eclipse.eid) · [Check the orbit](test/eclipse.js) · [Read the handbook](docs/HANDBOOK.md)

A stone moon moves between the lens and a miniature sun. Two brass bands turn in opposite directions. A blue glass planet passes below the eclipse as the camera reveals the base of the instrument. The model, materials, movement and eight ticks of the clock are described in [one editable file](examples/eclipse.eid).

## Panstudio, the window

Code on one side, the true picture on the other, and both are one project: pull a lamp, and its number in the code changes while the film renderer draws the new light. [What it can do, and what not yet](docs/PANSTUDIO.md).

```sh
node tools/eid.js panstudio my-film.eid
```

## Building and upgrading a project

Run `node tools/eid.js sample my-market` with the [pinned Node version](toolchain.lock.json) to create and build a small working project. Try `node my-market/dist/app.cjs` to see its balance.

The [language rules and compatibility report](docs/LANGUAGE.md) and [project guide](docs/PROJECTS.md) cover save migrations, typed calls, releases, tracing and replay. The [host reference](docs/REFERENCE.md) shares its signatures with editor completion.

## Live 3D on the desktop

`eidolon-film.exe live` runs `.eid` games in a native Windows window with **Vulkan 1.2 ray queries** and a Win32 swapchain. It has no browser layer and no NuGet dependencies.

- **Rendering:** Gerstner ocean with wakes and foam, ray-traced reflections and sun shadows, Rayleigh/Mie sky and clouds, one-ray diffuse GI with contact AO, skin subsurface tint, GPU particles and a ClearType HUD.
- **Assets:** glTF 2.0 PBR materials (albedo, ORM, normal, emissive), skinning with up to eight joints a point, animation clips, Radiance `.hdr` skies and a Blender character baker ([bake_characters.py](tools/bake_characters.py)).
- **Language:** `struct` with defaults, `enum`, exhaustive `match`, XInput gamepad with rumble, 48 kHz audio buses with ducking and 3D panning.
- **Tools:** `eid play`, `eid build-game` (desktop folder, `--exe` single file or `--web` Three.js export) and `eid edit` (hot-reload Three.js viewer).
- **Measured:** 6.53 ms avg / 8.95 ms p95 at 1280 × 720, 1 spp, on an RTX 5050 Laptop GPU.

### Short test prompts

Save as `harbor.eid` and run `node tools/eid.js play harbor.eid`.

```eid
on start {
  live_begin(1280, 720, "Harbor", 1)
  live_sky(0.6, 0.3, 0.7, 0.25, 0.4, 1.0, "")
  live_ocean(0.0, 0.8, 6.0, 0.4, 0.5, 0.7)
  live_mesh_preset(1, "human", 1.8, 0.0, 0.0)
  live_material(1, "8a6a55", 0.55, 0.0, 0.0, 0.0, "skin", "", "")
  live_instance(1, 1, 1, 0.0, 0.0, 6.0, 0.0, 0.0, 0.0, 1.0, 1.0, 1.0)
  live_anim(1, "idle", 0.0, true)
  live_camera(0.0, 1.7, 0.0, 0.0, 1.5, 6.0, 50.0, 0.0, 6.0)
}
```

Prompts to try with an agent:

1. *"A person stands on a pier at golden hour. Slow orbit camera. WASD walks, the gamepad also works."*
2. *"Ten spheres fall onto a box floor. Space drops another. Show FPS in the top-right corner."*
3. *"Make a bake-human casual character walk in a circle while music ducks under footsteps."*

```powershell
node tools/eid.js play my-game.eid --size 1280x720 --spp 1
node tools/eid.js build-game my-game.eid dist/desktop --exe
node tools/eid.js build-game my-game.eid dist/web --web
node tools/eid.js edit my-game.eid --port 8130
node tools/eid.js bake-human --style casual --out assets/person.glb
```

[![A woman and a man in a dark studio, drawn by the film light, and the same woman shifting her weight](media/people.jpg)](docs/PEOPLE.md)

**People** · Grown hair, skin that lets light in, and clothes sewn from a pattern. They work in films; [games come next](docs/PEOPLE.md#where-the-game-version-stands). To go on from another computer, read [Carry on](docs/CONTINUE.md).

## A project that remembers

`eid changes` keeps the story of a project: what changed, why, what was tried and failed, and the test that proves it. The tool finds the changed files and runs the proof itself. It refuses an entry whose proof fails.

```powershell
node tools/eid.js changes                 # the last changes, and files nobody recorded
node tools/eid.js changes about skin      # why something is the way it is
node tools/eid.js changes prove units     # run old proofs again and name those that broke
node tools/eid.js changes todo hair       # what is still to build, from TODO.md
node tools/eid.js changes start           # begin a record for your own game
```

Read this project's own record in [CHANGE_JOURNAL.md](CHANGE_JOURNAL.md), or open `docs/CHANGES.html` for a page with pictures and search. Agents start with [AGENTS.md](AGENTS.md).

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

```eid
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
| Put a person in a film, with skin, hair and clothes | [People](docs/PEOPLE.md) |
| Assemble a timeline and mix sound | [Editing](docs/EDITING.md) |
| Read CSV, test a function or ship a Node program | [Development](docs/DEVELOPMENT.md) |
| Look up a camera or shader call | `.\eid help lens` or `.\eid help film` |

## Project scope

This repository contains the compiler, Node host, core libraries, Studio scene renderer, timeline, examples and tests. The film tools compile and render scene code locally.

On Windows x64, `node tools/eid.js build-game examples/citadel_slice.eid out/citadel --native --release` packages the game as `Play.exe` and `game.dll` with Film. Players need the matching .NET runtime and a compatible Vulkan driver. Node runs only on the build machine for this target.

See [native game builds, memory budgets and the compiler service](docs/COMPILER-LAB.md) for the Windows x64 game target, editor workflow, [native game and C++ results](docs/NATIVE-FILM-RESULTS.md), [earlier measurements](docs/OVERHAUL-MEASUREMENTS.md) and [distribution review](docs/COMMERCIAL-REVIEW.md).

Third-party components and material sources are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). No open-source license has been selected for the original EIDOLON code or the film.

# Carry on from another computer

Written on 1 January 2027, for the owner and for the next agent. Everything needed to go on is in this repository.

## Set up the other computer

1. Install [Git](https://git-scm.com/download/win), [Node.js 24](https://nodejs.org/), the [.NET 11 SDK](https://dotnet.microsoft.com/download/dotnet/11.0), the [Vulkan SDK](https://vulkan.lunarg.com/sdk/home), [Python 3.11 or newer](https://www.python.org/downloads/) and [FFmpeg](https://ffmpeg.org/download.html). All are free. The graphics card needs hardware ray tracing and a recent driver.
2. Open PowerShell in the folder that should hold the project, and run these one after another.

```powershell
git clone https://github.com/Panhybris/EIDOLON.git
```

```powershell
cd EIDOLON; npm ci --ignore-scripts --prefix film/tools/studio; python -m pip install numpy scipy numba pillow
```

```powershell
node tools/build-studio.js
```

```powershell
python tools/film_person.py film/people female film/people/woman.glb --fine .95 --drape film/people/drape_female.npy; node tools/eid.js studio frame film/people/woman.eid --frame 0 --size 400x600 --out woman.png
```

The last one builds the woman and draws her, in about a minute. If `woman.png` shows a person in a dark studio, everything works.

If the build cannot find `glslc`, set `GLSLC` to the full path of `glslc.exe` or `glslang.exe`. Set it in every window that builds. Without it an old light program can stay in use without a word.

3. Open the folder in Claude Code and type `/gauntlet`. In Codex say: **"Read gauntlet/PROMPT.md and go on."**
4. To work without stopping, say in the Claude desktop app: **"Set a local scheduled task in this folder, every 15 minutes, with the words /gauntlet."** Each run starts with a fresh memory, and one is skipped while the last still works. Keep the app open and the computer awake. `/gauntlet pause` stops it.

Before an agent makes its first commit there, set the e-mail of that copy to the private address that GitHub gives you (`git config user.email`), so that no personal address ends up in public.

## Where the work stands

| Part | State |
| --- | --- |
| People in films: skin, eyes, hair, hands, shoes, folding clothes, calm movement | Works. Faults are listed in [PEOPLE.md](PEOPLE.md#known-faults) |
| The same people in games | Begun. The small files are built and can be read. A game still shows the simpler body |
| Human movement for games | Works on the simpler body, see [HUMAN_MOTION.md](HUMAN_MOTION.md) |
| Sea, clouds, breaking walls, dust, light through glass, cut metal | Work in films. Games do not use most of them yet |
| The showcase film of 18.5 seconds | Finished. Its source and how it was rendered are in [examples/full-circle](../examples/full-circle/README.md) |
| Compiler, native games, packages | Work, see [COMPILER-LAB.md](COMPILER-LAB.md) |
| A face from a photo | Not begun |
| A mode for Windows calls and C | Planned, see [LOW-LEVEL-PLAN.md](LOW-LEVEL-PLAN.md) |

Unfinished work lives on other branches:

| Branch | What it holds |
| --- | --- |
| `smart-rays` | `--smart`: film rays go where the grain is. Finished and tested by itself, not joined with `main` |
| `wip/smart-rays-join` | The same, joined with the people, clothes and sea work. The clashes are solved and people keep their even rays, but it was not built or tested after that, and the watch is missing. Go on from here: join `main`, build, run `test/smart.js --gpu` |
| `wip/faster-rays` | Rays that start the next one at once. Untested |
| `low-level-mode` | First experiment that calls Windows and C |
| `codex/compiler-kernels-01a2cf0e` | Two compiler commits that are not in `main` by name. Compare before use |

`wip/smart-rays` and `wip/watch` are older copies of work that was saved since.

## What comes next, in order

The order that counts is in [gauntlet/PROMPT.md](../gauntlet/PROMPT.md#5-start-here-every-time). There the owner added flat and layered worlds, rules for contact, a character from a sheet of pictures, chemistry and the low-level add-on. This table is older. It stays because it names the best technique found for each of its steps.

The owner asked for films that look like photographs, games that use the same techniques without being told, and a result that beats Blood and Bloodshot. [TODO.md](../TODO.md) has every box.

| | Step | Best technique found | Proof |
| --- | --- | --- | --- |
| 1 | Real people in games | Movement and skinning on the card, a cheap skin light with one probe ray, grown hair with leading hairs, a coarse cloth net. [Full design](PEOPLE.md#where-the-game-version-stands) | The walk beside the film version, and under 16 ms a picture at 1280x720 |
| 2 | Every film technique in games by default | One set of light and material rules for both. Breaking walls, sea, clouds and glass light from the film code, in cheaper form | The example game shows all of them and a new game gets them without extra words |
| 3 | Words, defaults and the guide for agents | The film words for people in games too, good looks without settings, an example to copy | An agent that reads only the guide makes a good-looking game |
| 4 | A face from a photo | Marks on the photo, camera fitted, soft pulls on the head, skin colour taken from it. Only faces of people who agreed, in anything sold | The made face beside its photo |
| 5 | Movement from nature | Motion matching on recordings with a free licence, foot locking, balance with steps, active ragdoll | A planted foot slides under 5 mm |
| 6 | A clean and sharp picture in motion | True motion for every point, our own upscaling in time, guided cleaning | No trails, no shimmer, beside a picture with many samples |
| 7 | One physics for everything | One solver for stiff and soft things together, fracture patterns worked out beforehand | The wall, the splash and the cloth beside filmed ones |
| 8 | Proof beside real life | Real photographs and Blood's own scenes, judged blind | 20 people choose the better picture |

Sources behind these choices, read on 1 January 2027. Each needs its licence and patents checked before use.

- Hair on RTX 50 cards: [NVIDIA's article](https://developer.nvidia.com/blog/render-path-traced-hair-in-real-time-with-nvidia-geforce-rtx-50-series-gpus) says about twice as fast with a fifth of the memory. [Vulkan extension](https://docs.vulkan.org/features/latest/features/proposals/VK_NV_ray_tracing_linear_swept_spheres.html).
- Skin: [course from 2025](https://www.advances.realtimerendering.com/s2025/content/sss-siggraph-2025-advances-published.pdf), [random walks at Pixar](https://graphics.pixar.com/library/PathTracedSubsurface/paper.pdf).
- One solver: [augmented vertex block descent, 2025](https://graphics.cs.utah.edu/research/projects/avbd/).
- Breaking: [fracture modes](https://arxiv.org/pdf/2111.05249).
- Cleaning: [Open Image Denoise](https://github.com/RenderKit/oidn), Apache 2.0. It would be a download, so ask the owner first.
- Movement recordings: the CMU library may be used inside products that are sold, but not resold as data. AMASS and the Bandai Namco set are not for sale use. The licences of 100STYLE and LAFAN1 were not confirmed.

## Rules the owner set

- Everything added must be allowed in something that is sold. Write it in [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).
- Free tools on the own computer only. No paid services. Ask before any download.
- People are always shown dressed, in tests too.
- Movement is calm, fluid and human. Hair is free of grain. Hair and cloth must never be able to freeze the computer.
- Native desktop games, not web pages.
- Codex, Claude and others work at the same time. Use your own copy and branch, fetch before you push, join what is new, and never force a push.
- Send pictures as they come, in plain words, with the faults named. The owner does not read code.
- Push finished and tested work, after a look for private details: no personal e-mail address, no folder names of a person, nothing from other projects.

## Still open from this stretch

- The original EIDOLON code has no licence file. Choose one before selling.
- `film/tools/studio/soft.js` names extended position based dynamics (Macklin and others, 2016). Look for patents on it.
- No patent search was made for Phong tessellation and the quadratic bending of cloth.
- `test/people.js` checks the people files. It should grow: a white room, round hair against flat hair, and the numbers of swinging hair and cloth.

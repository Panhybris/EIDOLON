# Skills to use on EIDOLON

Written on 1 January 2027. A skill is a folder of instructions that Claude loads when a task fits it. The owner keeps 113 checked skills in two plugins on her Claude account: 95 in `handpicked-skills` (version 2.0.0) and the 18 for anime and cartoon in `anime-cartoon-skills` (version 1.0.0), with Superpowers and Anthropic's frontend-design beside it.

## The rule

1. Before each task, look at the skills you have. Use every one that fits the task, and say which you used.
2. A skill that is not there? Say so in one line and go on without it. Do not download or install one yourself.
3. Ask the owner first before anything that takes hours, starts many agents or sends something out. That covers `improve`, a figure by `anatomy`, a whole audit by `security-audit`, a film by `cinematic-blender-shots` or `cinematic-film`, a character by `blender-anime-reconstruction`, and every paid outside service. It also covers every download a skill asks for.
4. Skills are tools, not parts of EIDOLON. Do not copy their text, pictures, sounds or code into this repository. When a licence allows it and you do copy something, list it in [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md) first. Never copy the quotations in the `sw-` skills, the layout, camera or signs of the film in `cinematic-blender-shots`, or a sound that is not CC0. Never copy a named studio's characters, frames or logos, whatever a skill names as its look.
5. A skill never overrules [AGENTS.md](../AGENTS.md), the licence rule or the owner.

The skills are not in this repository. Their sources, versions, licences and every change made to them are in `CREDITS.md` inside each plugin.

## Which skill for which task

| Task | Skills |
|---|---|
| A real-looking picture: light, materials, skin, hair, cloth, water | `aaa-realism-persistence`, `game-visuals`, `scenario-maya-lookdev`, `scenario-maya-groom`, `3d-cloth-material`, `3d-ultra-realistic-water`, `control-camera-lenses` |
| Light programs (shaders) | `shader-programming`, `shader-art-coding` |
| People and assets in Blender | `blender-core` first, then `blender-sculpting`, `blender-retopology-uv`, `blender-character-rigging`, `blender-facial-shapekeys`, `blender-hair-grooming`, `blender-clothing`, `blender-simulation`, `blender-pbr-materials`, `blender-texture-baking`, `blender-animation`, `blender-weather-fx`, `blender-rendering`, `blender-export-pipelines`, `blender-asset-qa` |
| Film craft in Blender | `scenario-blender-expert`, `scenario-blender-previs-storyboard`, `scenario-blender-animation`, `scenario-blender-lighting-rendering`, `scenario-video-color-grade`, `cinematic-blender-shots` |
| An anime or cartoon look: bands, painted shadow, face shadows, hair shine, outlines | `anime-rendering-craft` first, then `three-anime-style`, `cel-toon-3d`, `painted-world-threejs` |
| Anime and cartoon people and scenes in Blender | `blender-stylized-npr`, `blender-anime-painterly`, `blender-anime-reconstruction`, `anime-3d-character`, `vrm-toon-render`, `scenario-blender-grease-pencil` |
| Anime and cartoon motion, and drawn effects | `cartoon-animation-craft` first, then `limited-animation`, `rng-vfx`, `lightning-energy-skill-vfx` |
| Cartoon figures, clay looks and story games | `2d-character-sketch`, `blender-claymation`, `claymation`, `visual-novel` |
| Films from code, and machines explained | `cinematic-film`, `teardown`, `anatomy` |
| Sound | `audio-design`, `author-game-foley`, `sound-studio` |
| How a game plays | `game-feel`, `camera-systems`, `level-design`, `physics-tuning`, `game-ai`, `procedural-gen`, `dialogue-systems`, `build-wayfinder-hud` |
| Story and dialogue | `sw-workflow`, `sw-premise-theme`, `sw-story-structure`, `sw-character-conflict`, `sw-scene-craft`, `sw-dialogue` |
| A fast engine in C# | `performance-optimization`, `vectorization`, `analyzing-dotnet-performance`, `dotnet-pinvoke`, `csharp-unsafe-code`, `benchmark-checklist` |
| Checking work before calling it done | `karpathy-guidelines`, `test-evidence`, `fable-judge`, `blast-radius`, `audit-decisions`, `screenshot-critique`, `compare-screenshots`, `security-audit`, `skill-scanner`, `who-said-that` |
| Planning and explaining to the owner | `grilling`, `socratic-tutor`, `eli5`, `simple-english`, `ketchup`, `bro`, `improve` |
| Screens, menus and the editor | `better-interface`, `better-layout`, `better-typography`, `better-colors`, `better-ui`, `better-motion`, `better-accessibility`, `better-writing`, `antialgorithm`, `get-prompt-from-image` |
| Papers and evidence | `medical-research-literature-reader-pro`, `scientific-critical-thinking`, `paper-to-claim-verifier`, `nature-paper-xray`, `imaging-data-commons` |
| Selling, and the law | `startup-positioning`, `reverse-engineer-marketing`, `eu-ai-act`, `cra-readiness`, `medical-device-software`, `iso-standards-readiness` |
| A Windows computer | `windows-agent-shell` |

## What to know about them

- All were read before they went in, and none was test-run. The 18 skills of `anime-cartoon-skills` were read by helper agents, searched by program and scanned; their longest program files were searched, not read line by line.
- `anime-rendering-craft` and `cartoon-animation-craft` were written for the owner, not copied. Their formulas are the usual ones and were not run.
- The anime skills name studios, films and games as the look they aim for. Learn the light, colour and timing. Never copy a character, a creature, a building, a frame or a logo, and never put such a name on an EIDOLON picture.
- Flashing pictures can cause seizures. Keep to three flashes a second at most and no saturated red flash. `cartoon-animation-craft` has the limits. A number from a skill is a starting point: measure in EIDOLON.
- `anatomy` holds no human anatomy. It draws machines that explain an idea.
- `scenario-maya-groom` and `scenario-maya-lookdev` are knowledge only. They hold the numbers for hair and skin and cannot control Maya.
- `sound-studio` searches CC0 sounds unless told otherwise. Only CC0 sounds, or CC BY sounds with the credit, may go into EIDOLON.
- `imaging-data-commons` gives real scans of real patients. Never try to identify a patient or rebuild a recognisable face from a scan.
- The law skills were right on 1 January 2027. Check a date or an article number against the official text before relying on it.

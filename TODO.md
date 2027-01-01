# What EIDOLON still needs

The one checklist of every technique and part, for the owner and for every agent. Checked against the code on 2027-01-01. Open [docs/TODO.html](docs/TODO.html) for the page with search.

`[ ]` is missing, `[~]` is half done, `[x]` is done. "Blood" means that Blood or its film studio Bloodshot has it. Their own pages were read on 2027-01-01.

Tick a box with `node tools/eid.js changes add ... --done L1.6`. It works only when the proof passes. `--begun L1.6` marks it half done. New boxes go to the end of their group, so that numbers never change. Before using a technique, check its licence and patents, because the owner wants to sell.

## First, in this order

1. Repair what got worse: clouds take 158 seconds a picture instead of 44 (F3.5), and live games stall at the start (L4).
2. People who really walk (P1), in place of the puppets in the Citadel level.
3. Real hair (P3), skin and eyes (P4).
4. The film physics in live games: falling, breaking, cloth, water (G1, G2, G3).
5. The film sky, clouds and sea in live games (L3).
6. A clean and sharp picture while everything moves (L1, L2).
7. Big worlds that load while you walk (W1).
8. A language that fits large games (C1, C2).
9. Sound that knows the room (S1), and an editor in the desktop engine (T3).
10. Playing together (N1).

## L. Light and the live picture

### L1 Light that bounces, in games

Done when the light of a room is within 5% of the film version at 60 pictures a second.

- [x] **L1.1** Ray queries on the graphics card: every shadow and reflection is a real ray.
- [x] **L1.2** Temporal reprojection: reuse the light of the last picture.
- [~] **L1.3** A-trous filter: clean grain without smearing edges. The exam "Game budget" fails at 4.9%.
- [~] **L1.4** SiHTIR lamps: many lamps with real shadows. Only a still room was measured.
- [ ] **L1.5** Radiance cache: store bounced light in the room and reuse it.
- [ ] **L1.6** Surfel light: small light patches on every surface.
- [ ] **L1.7** World-space probes (DDGI): bounced light for moving things.
- [ ] **L1.8** Light tree: find the lamps that matter among thousands.
- [ ] **L1.9** Light trees over time: the same with moving lamps.
- [ ] **L1.10** Specular reprojection: reflections that stay sharp while you move.
- [ ] **L1.11** Separate cleaning of matte light, shine and shadows.
- [ ] **L1.12** Adaptive sampling: more rays only where the picture is grainy.
- [ ] **L1.13** Spatiotemporal blue noise: grain the eye does not see.
- [ ] **L1.14** Variance-guided cleaning with a firefly check.

### L2 A sharp picture from a small one

Done when 4K at 60 pictures a second on the RTX 5050.

- [x] **L2.1** Jittered edge smoothing (TAA with Halton points).
- [~] **L2.2** Sharpening and local contrast. Judged by eye.
- [ ] **L2.3** Temporal upscaling (TAAU), our own.
- [ ] **L2.4** FSR 3 upscaling, free licence.
- [ ] **L2.5** DLSS and XeSS as an option, after reading the licence.
- [ ] **L2.6** Frame generation.
- [ ] **L2.7** Variable-rate shading: less work in dark and blurred corners.
- [ ] **L2.8** Dynamic resolution: the picture size follows the speed.

### L3 Sky, sea and air from the films, in games

Done when each costs under 2 ms at 1280x720.

- [ ] **L3.1** Sky tables (Bruneton, Hillaire) worked out once.
- [ ] **L3.2** Volume clouds at a quarter of the size, filled in over time. Blood has clouds for films.
- [ ] **L3.3** Froxel fog: light beams in a grid in front of the camera.
- [ ] **L3.4** Sea from wave spectra on the graphics card (Tessendorf). Blood.
- [ ] **L3.5** Caustics in games: light patterns under water.
- [ ] **L3.6** Wet ground and puddles that follow the rain.
- [ ] **L3.7** Aerial perspective: far hills turn blue.

### L4 Smooth from the first second

Done when no picture takes longer than 20 ms. Now up to 250 ms at the start.

- [ ] **L4.1** Shader warm-up before the first picture.
- [ ] **L4.2** Loading on a second thread.
- [ ] **L4.3** Pipeline cache on the disk.
- [ ] **L4.4** Memory plan: no new memory during play.
- [ ] **L4.5** Structures for rays built a little every picture.
- [ ] **L4.6** Two pictures prepared at once.

### L5 Detail without cost

Done when a scene with 100 million triangles at 60 pictures a second.

- [~] **L5.1** Simpler models far away (LOD). Only for people's calculations.
- [ ] **L5.2** Mesh simplification by smallest error (QEM).
- [ ] **L5.3** Meshlets and a cluster tree.
- [ ] **L5.4** Skipping what is hidden (Hi-Z occlusion).
- [ ] **L5.5** Drawing lists made by the graphics card.
- [ ] **L5.6** Compressed textures (BC7, BC5).
- [ ] **L5.7** Virtual textures: load only the part you see.
- [ ] **L5.8** Mip levels chosen by ray cones.
- [ ] **L5.9** Opacity micromaps: fast leaves and fences.

### L6 Living surroundings

Done when a forest edge with 1 million blades of grass at 60 pictures a second.

- [ ] **L6.1** Grass and leaves as instances in the wind.
- [ ] **L6.2** Light through leaves.
- [ ] **L6.3** Decals: bullet holes, blood, paint, tracks.
- [ ] **L6.4** Particles on the graphics card that hit the world. Blood has particles for films.
- [ ] **L6.5** Smoke and fire with volume. Blood, for films.
- [ ] **L6.6** Flow maps for rivers.
- [ ] **L6.7** Parallax: deep walls and floors without more triangles.
- [ ] **L6.8** Mirrors and windows you look through.
- [ ] **L6.9** Motion blur per object.
- [ ] **L6.10** Real lens blur in games.

### L7 Screens and cards

Done when one game file picks the right picture on five different computers.

- [x] **L7.1** Native window with its own swapchain.
- [x] **L7.2** Lens effects: curved edges, colour fringes, dark corners.
- [ ] **L7.3** HDR10 and scRGB output.
- [ ] **L7.4** Above 60 pictures a second, with VRR.
- [ ] **L7.5** A path for cards without ray tracing.
- [ ] **L7.6** AMD and Intel cards tested.
- [ ] **L7.7** Automatic quality setting.
- [ ] **L7.8** Night vision, heat vision, screens inside the world.

## F. Film light and materials

### F1 Light paths

Done when every round of the physics exam stays within its limit.

- [x] **F1.1** Path tracing with aimed light and random path ending.
- [x] **F1.2** Multiple importance sampling.
- [x] **F1.3** Photon maps: light through glass and clear water.
- [x] **F1.4** Glowing objects light the room.
- [~] **F1.5** Low-discrepancy points (Sobol, Owen). In use, not checked.
- [ ] **F1.6** Two-way paths (BDPT).
- [ ] **F1.7** Two-way paths joined with photons (VCM).
- [ ] **F1.8** Path guiding: learn where the light comes from.
- [ ] **F1.9** Metropolis light: hard keyhole scenes.
- [ ] **F1.10** Manifold walks: small lamps behind glass.
- [ ] **F1.11** Full spectrum (hero wavelength).
- [ ] **F1.12** Polarised light.
- [ ] **F1.13** Glow after light (fluorescence).
- [ ] **F1.14** Diffraction: colours on a disc or soap scum.
- [ ] **F1.15** Picture noise spread over several computers. Blood has a render farm.
- [ ] **F1.16** Cleaning by a trained network (OIDN, free). Blood.

### F2 Surfaces

Done when each surface matches a measured one within 2%.

- [x] **F2.1** Measured metals, glass, soap film.
- [x] **F2.2** Rough surfaces keep their light after many bounces.
- [x] **F2.3** Colour splitting and absorption in glass.
- [~] **F2.4** Brushed metal (anisotropic GGX).
- [ ] **F2.5** OpenPBR: one material for all programs. Blood.
- [ ] **F2.6** Clear coat, car paint, metal flakes.
- [ ] **F2.7** Cloth fibres and velvet (sheen, woven yarn). Blood.
- [ ] **F2.8** Layers: dust on paint on rust on steel.
- [ ] **F2.9** Scratches, fingerprints, edge wear.
- [ ] **F2.10** Wet and drying surfaces per spot. Now a whole object.
- [ ] **F2.11** Materials read from photographs.

### F3 Air, clouds and weather

Done when compared with a measured sky and real photographs.

- [x] **F3.1** Clear sky from air, ozone and haze.
- [x] **F3.2** Storm sky by the overcast law.
- [x] **F3.3** The sun's true size and brightness.
- [~] **F3.4** Clouds with volume. One picture went from 44 to 158 seconds, that must come back.
- [ ] **F3.5** Faster clouds: a coarse count first, then corrections.
- [ ] **F3.6** Clouds grown by rising air, not puff on puff.
- [ ] **F3.7** Full Mie scattering: halo, glory, fogbow.
- [ ] **F3.8** Rainbow, lightning that lights clouds.
- [ ] **F3.9** Snow, hail, sandstorm.
- [ ] **F3.10** Night sky: stars by catalogue, moon, aurora.

### F4 Water

Done when the slope of the waves matches a measured sea.

- [~] **F4.1** Windy sea. The ripples are chosen by eye.
- [x] **F4.2** Bodies push waves, waves rock bodies.
- [~] **F4.3** Spray from crests. The amount is a guess.
- [ ] **F4.4** Sea from measured spectra (JONSWAP, TMA).
- [ ] **F4.5** FLIP and APIC water: splashes, pouring, flooding. Blood.
- [ ] **F4.6** Sheets, drops and foam joined to the waves. Blood has splashes.
- [ ] **F4.7** Surface tension and contact angle.
- [ ] **F4.8** Breaking waves on a beach.
- [ ] **F4.9** Water that soaks into ground and cloth. Blood has wet films.
- [ ] **F4.10** Rivers and waterfalls.

### F5 Fire, smoke and matter that changes

Done when a flame and a melting ice cube match a filmed one.

- [ ] **F5.1** Smoke and fire solver with vortices. Blood.
- [ ] **F5.2** Black-body glow of flames.
- [ ] **F5.3** Explosions with a pressure wave.
- [ ] **F5.4** MPM: snow, sand, mud. Blood.
- [ ] **F5.5** Honey, lava, oil, blood: thick liquids.
- [ ] **F5.6** Heat flow, melting, freezing, boiling.
- [ ] **F5.7** Burning that eats material.
- [ ] **F5.8** Electric arcs. Blood.

### F6 Camera and finish

Done when a test chart through our camera matches a real camera.

- [x] **F6.1** Lens blur, film response, star glare.
- [~] **F6.2** Motion blur, 16 steps.
- [ ] **F6.3** Motion blur without steps.
- [ ] **F6.4** Rolling shutter, sensor grain.
- [ ] **F6.5** Real lens designs with their faults.
- [ ] **F6.6** Lens flares by real reflections.
- [ ] **F6.7** ACES and AgX colour. Blood has AgX.
- [ ] **F6.8** Keeping HDR to the last file.
- [ ] **F6.9** PSNR, SSIM and FLIP numbers for every comparison.

### F7 Scenes from photographs

Done when a photographed room is rebuilt and lit again.

- [x] **F7.1** Gaussian splats.
- [ ] **F7.2** Splats lit by our lamps.
- [ ] **F7.3** Camera found from photographs.
- [ ] **F7.4** Differentiable rendering: material and light found from photographs.
- [ ] **F7.5** Photograph to mesh.

## P. People and animals

### P1 Walking and moving

Done when a planted foot slides under 5 mm, 400 people walk at 60 pictures a second.

- [x] **P1.1** Skeleton and skinning from glTF.
- [x] **P1.2** Shared poses for crowds.
- [~] **P1.3** Gait phase and balance. Calculated, not on the visible crowd.
- [ ] **P1.4** Foot locking with two-bone IK on real ground.
- [ ] **P1.5** Motion matching: the best next step from recordings.
- [ ] **P1.6** Inertial blending between movements.
- [ ] **P1.7** Root motion: the body drives the speed.
- [ ] **P1.8** Turn, start, stop and lean.
- [ ] **P1.9** Full-body IK: look, reach, lean on a wall.
- [ ] **P1.10** Movements from licensed recordings (retargeting).
- [ ] **P1.11** Dual quaternions: no thin wrists and elbows.
- [ ] **P1.12** Pose correctives: knees and shoulders keep their shape.

### P2 Falling and fighting bodies

Done when a pushed person catches himself or falls like a filmed one.

- [ ] **P2.1** Ragdoll with joint limits.
- [ ] **P2.2** Active ragdoll: muscles hold the pose.
- [ ] **P2.3** Balance by capture point and steps.
- [ ] **P2.4** Hit reactions by place and force.
- [ ] **P2.5** Movement trained in simulation.

### P3 Hair and fur

Done when one head under 2 ms in a game.

- [ ] **P3.1** Strands grown from guides. Blood.
- [ ] **P3.2** Hair light (Marschner, Chiang). Blood.
- [ ] **P3.3** Strand movement (rods, PBD). Blood.
- [ ] **P3.4** Strand shadows.
- [ ] **P3.5** Simpler hair far away.
- [ ] **P3.6** Fur, feathers, beard, eyebrows, lashes.

### P4 Skin and eyes

Done when a close-up holds beside a photograph.

- [~] **P4.1** Light under the skin. Not measured.
- [ ] **P4.2** Random-walk light under the skin. Blood has light under surfaces.
- [ ] **P4.3** Pores and fine lines by region.
- [ ] **P4.4** Oil, sweat, goose bumps.
- [ ] **P4.5** Blood flow: blushing, pale, cold.
- [ ] **P4.6** Wrinkles that follow the expression.
- [ ] **P4.7** Eye: cornea, iris depth, wet edge, light patterns.
- [ ] **P4.8** Teeth, gums, tongue.
- [ ] **P4.9** Peach fuzz.

### P5 Faces and speech

Done when a stranger reads the feeling without sound.

- [~] **P5.1** FACS movements. 4 of about 50.
- [ ] **P5.2** Full FACS set with in-betweens.
- [ ] **P5.3** Lips from sound (visemes). Blood.
- [ ] **P5.4** Gaze, blinks and small eye jumps on the visible face.
- [ ] **P5.5** Breathing, tiredness, pain.
- [ ] **P5.6** Face capture from a webcam.

### P6 Clothes

Done when a coat folds and swings on a running body without passing through.

- [x] **P6.1** Cloth by XPBD in films.
- [ ] **P6.2** Cloth against a moving body.
- [ ] **P6.3** Cloth against itself. Blood.
- [ ] **P6.4** Vertex block descent: steady thick cloth. Blood.
- [ ] **P6.5** Clothes from sewing patterns.
- [ ] **P6.6** Cloth in games, far away simpler.
- [ ] **P6.7** Tearing, wet and dirty cloth.
- [ ] **P6.8** Belts, straps, buttons, armour plates.

### P7 Many different people

Done when 100 people side by side, no two alike, none square.

- [ ] **P7.1** Statistical body from licensed scans.
- [ ] **P7.2** Age, weight, muscle, disability.
- [ ] **P7.3** Statistical face from licensed scans.
- [ ] **P7.4** Hair, clothes and wear chosen by rules.
- [ ] **P7.5** Muscles and fat as soft bodies.
- [ ] **P7.6** Closing fingers around any object.
- [ ] **P7.7** 2,000 people at 60 pictures a second.

### P8 Animals

Done when a dog and a bird move like filmed ones.

- [ ] **P8.1** Four-legged gaits.
- [ ] **P8.2** Wings and flight.
- [ ] **P8.3** Fish, snakes, insects.
- [ ] **P8.4** Herds, flocks and swarms (boids).

## G. Physics

### G1 Solid things in games

Done when 1,000 bodies in 4 ms, same textbook answers as the films.

- [x] **G1.1** Falling, bouncing, sliding, stacking in films, 126 answers.
- [x] **G1.2** Floating and righting.
- [ ] **G1.3** The same engine in live games.
- [ ] **G1.4** Rough ground, slopes and stairs as real triangles.
- [ ] **G1.5** Convex parts from any model.
- [ ] **G1.6** Fast things never pass through walls (CCD) in games.
- [ ] **G1.7** Joints, hinges, springs, motors.
- [ ] **G1.8** Sleeping islands: resting things cost nothing.
- [ ] **G1.9** All cores used.
- [ ] **G1.10** Same result on every computer.

### G2 Breaking

Done when a filmed wall and ours break alike, picture by picture.

- [x] **G2.1** Stress, cracks, punch-through, rough pieces, dust in films.
- [ ] **G2.2** Breaking in games.
- [ ] **G2.3** Glass: star cracks and safety glass.
- [ ] **G2.4** Wood: splinters along the grain.
- [ ] **G2.5** Metal: bending and tearing (plasticity).
- [ ] **G2.6** Crack growth by energy (phase field, XFEM).
- [ ] **G2.7** Buildings that fall because a beam is gone.

### G3 Soft things

Done when a rope, a flag and a tyre match book answers.

- [x] **G3.1** Rubber bodies (stable Neo-Hookean) in films.
- [ ] **G3.2** Ropes, chains and cables (Cosserat rods). Blood has rods.
- [ ] **G3.3** Soft against soft. Blood.
- [ ] **G3.4** Solid things pushed back by cloth and rubber.
- [ ] **G3.5** Balloons and tyres with pressure. Blood has inflatables.
- [ ] **G3.6** Soft bodies in games.

### G4 The player's body

Done when a playground with every move, no stuck spot after one hour of a robot player.

- [x] **G4.1** Capsule player with fair jumps, moving platforms.
- [x] **G4.2** Camera that stops at walls, shake, hit-stop.
- [ ] **G4.3** Slopes, steps and curved ground.
- [ ] **G4.4** Climbing, vaulting, ladders.
- [ ] **G4.5** Swimming, diving.
- [ ] **G4.6** Crouching, crawling, leaning, sliding.
- [ ] **G4.7** Carrying, throwing, pushing.

### G5 Vehicles

Done when braking distance and turning circle match a real car.

- [ ] **G5.1** Cars with tyre curves (Pacejka). Blood has vehicles for films.
- [ ] **G5.2** Boats, aircraft, helicopters.
- [ ] **G5.3** Bicycles, horses, trains.

### G6 Weapons and air

Done when bullet drop matches a printed table.

- [ ] **G6.1** Bullet flight with drag and wind.
- [ ] **G6.2** Ricochet and going through by material.
- [ ] **G6.3** Armour and wounds by place.
- [ ] **G6.4** Wind field shared by smoke, cloth, leaves and bullets.
- [ ] **G6.5** Fire spread.

## W. Worlds

### W1 Big worlds

Done when 10 km walked without a stall above 20 ms.

- [ ] **W1.1** Chunks that load while you walk.
- [ ] **W1.2** Floating origin: no shaking far from the centre.
- [ ] **W1.3** Loading order by importance.
- [ ] **W1.4** Far world as one simple picture.
- [ ] **W1.5** A world that remembers changes.

### W2 Made by rules

Done when two seeds give two believable places.

- [ ] **W2.1** Noise land with real slopes.
- [ ] **W2.2** Erosion by water and heat.
- [ ] **W2.3** Rivers, lakes and coasts.
- [ ] **W2.4** Wave function collapse: rooms and towns.
- [ ] **W2.5** Shape grammars: houses inside and out.
- [ ] **W2.6** Plants by growth rules (L-systems, space colonisation). Blood has trees.
- [ ] **W2.7** Placing by nature: moss in shade, stones by rivers.
- [ ] **W2.8** Caves and digging (dual contouring).
- [ ] **W2.9** Roads and bridges.

### W3 Time and weather

Done when one day runs by itself and looks right at every hour.

- [ ] **W3.1** Day and night with the real path of the sun.
- [ ] **W3.2** Seasons.
- [ ] **W3.3** Weather that moves over the land.
- [ ] **W3.4** Snow that piles up and melts.

## A. Thinking characters

### A1 Finding the way

Done when 200 characters in a house with three floors, none stuck.

- [x] **A1.1** A* on a flat grid, smoothed.
- [~] **A1.2** Groups that avoid each other. Too simple for narrow doors.
- [ ] **A1.3** Navigation mesh made from any building (Recast way).
- [ ] **A1.4** Floors, stairs, lifts, doors, jumps.
- [ ] **A1.5** Large maps in two levels (HPA*).
- [ ] **A1.6** Flow fields for huge crowds.
- [ ] **A1.7** Avoiding by speed (ORCA).
- [ ] **A1.8** Paths repaired when the world changes (D* Lite).

### A2 Deciding

Done when a robot squad surprises a human tester.

- [x] **A2.1** State machine with calm switching.
- [~] **A2.2** Seeing and hearing.
- [ ] **A2.3** Behaviour trees.
- [ ] **A2.4** Utility: weigh several wishes.
- [ ] **A2.5** Plans (GOAP, HTN).
- [ ] **A2.6** Cover, flanking, retreat.
- [ ] **A2.7** Group orders.
- [ ] **A2.8** Memory and rumours.
- [ ] **A2.9** Daily life with needs.
- [ ] **A2.10** Difficulty that adapts.
- [ ] **A2.11** Small trained networks (reinforcement learning).
- [ ] **A2.12** Talking characters with a local language model, optional.

## R. Game rules and feeling

### R1 Rules

Done when a one-hour game made only from these parts.

- [x] **R1.1** Attack, block time, armour, stamina, items.
- [x] **R1.2** Check that a player can never get stuck.
- [~] **R1.3** Saving. Slots, old saves after an update and a safe copy are missing.
- [ ] **R1.4** Weapons: aim, recoil, reload, spread.
- [ ] **R1.5** Combos, parry, lock-on.
- [ ] **R1.6** Talks with choices (like Ink).
- [ ] **R1.7** Quests and story steps.
- [ ] **R1.8** Levels, skills, shops, crafting.
- [ ] **R1.9** Scenes where the camera takes over.
- [ ] **R1.10** Photo mode and replay.
- [ ] **R1.11** Achievements.
- [ ] **R1.12** Tutorials that watch the player.

### R2 Ready starting games

Done when each starts with one command and is fun for ten minutes.

- [~] **R2.1** Action adventure. The Citadel level, its look is still simple.
- [ ] **R2.2** Shooter.
- [ ] **R2.3** Racing.
- [ ] **R2.4** Platform.
- [ ] **R2.5** Puzzle.
- [ ] **R2.6** Strategy.
- [ ] **R2.7** Role playing.
- [ ] **R2.8** Horror.

## U. Screens and controls

### U1 Menus

Done when the same menu works with mouse, gamepad and touch on any screen.

- [~] **U1.1** Game screens as a stack, drawn boxes and text.
- [ ] **U1.2** Layout by rules (flex, anchors).
- [ ] **U1.3** Sharp letters at any size (MSDF).
- [ ] **U1.4** Joined and right-to-left letters (HarfBuzz).
- [ ] **U1.5** Buttons, lists, sliders, text fields, drag and drop.
- [ ] **U1.6** Animated menus.
- [ ] **U1.7** Map, compass, markers.

### U2 Controls and comfort

Done when a player with one hand and no sound can finish the game.

- [x] **U2.1** Keyboard, mouse, gamepad with rumble.
- [ ] **U2.2** Keys the player can change.
- [ ] **U2.3** Sound, picture and language settings.
- [ ] **U2.4** Subtitles, colour blindness, large text, less shaking.
- [ ] **U2.5** Touch, gyro, steering wheel, eye tracking.
- [ ] **U2.6** Virtual reality (OpenXR).

## S. Sound

### S1 Sound in the room

Done when eyes closed, a tester points to the source within 10 degrees.

- [x] **S1.1** Left and right, distance, volume by group, ducking.
- [ ] **S1.2** Ears by measurement (HRTF).
- [ ] **S1.3** Echo from the real room (ray-traced sound).
- [ ] **S1.4** Muffled behind walls and around corners.
- [ ] **S1.5** Doppler: a passing car.
- [ ] **S1.6** Air that swallows high tones.

### S2 Sound that is made

Done when a tester cannot tell made steps from recorded ones.

- [~] **S2.1** Rain, wind, sea, thunder, strings and bells are made in code, for films.
- [ ] **S2.2** Hits by material (modal sound).
- [ ] **S2.3** Steps, cloth, scratching and rolling.
- [ ] **S2.4** Engines and weapons.
- [ ] **S2.5** Voices with a free local speaker, optional.
- [ ] **S2.6** Music in layers that follows the action.
- [ ] **S2.7** Music that changes only on the beat.
- [ ] **S2.8** OGG, MP3, FLAC files. Blood has FLAC.
- [ ] **S2.9** Long music straight from the disk.

## C. The language

### C1 Large programs

Done when a 100,000-line game checks in 0.2 seconds after one change.

- [x] **C1.1** Compiler to WebAssembly, effects found by itself.
- [x] **C1.2** Units checked. Blood has none that we found.
- [~] **C1.3** Units on fields and properties.
- [ ] **C1.4** Generic types. Blood.
- [ ] **C1.5** Traits: shared behaviour. Blood.
- [ ] **C1.6** Sum types with complete matching.
- [ ] **C1.7** Closures: pass work as a value.
- [ ] **C1.8** Modules with private parts, packages with fixed versions. Blood.
- [ ] **C1.9** Errors as values that cannot be forgotten. Blood.
- [ ] **C1.10** Ownership check before running. Blood.
- [ ] **C1.11** Checking only what changed (incremental). Blood.
- [ ] **C1.12** Macros or code that runs while compiling.
- [ ] **C1.13** A fixed promise after version 1.

### C2 Fast programs

Done when three fair tasks beat Blood on the same computer.

- [x] **C2.1** Handles that notice a deleted thing.
- [x] **C2.2** Work on several cores for shared loops.
- [~] **C2.3** Typed middle layer (SSA).
- [~] **C2.4** Loop joining and moving.
- [~] **C2.5** Vector code (SIMD).
- [ ] **C2.6** Archetype ECS: 100,000 things in 2 ms.
- [ ] **C2.7** Waiting without stopping (coroutines).
- [ ] **C2.8** Structured concurrency. Blood.
- [ ] **C2.9** Job graph with work stealing.
- [~] **C2.10** Native code instead of WebAssembly. Blood.
- [ ] **C2.11** Game code that runs on the graphics card.
- [ ] **C2.12** Memory arenas per picture.

### C3 Finding mistakes

Done when a beginner repairs ten planted mistakes without help.

- [x] **C3.1** Random tests, replay of a failure, fuzzing.
- [x] **C3.2** Editor help (language server).
- [~] **C3.3** Messages that name the repair. Only common mistakes.
- [ ] **C3.4** Stop at a line, step, look at values.
- [ ] **C3.5** Going back in time while debugging.
- [ ] **C3.6** Time and memory view per picture. Blood has a profiler.
- [ ] **C3.7** Tidy code by itself (formatter).
- [ ] **C3.8** Warnings for risky code. Blood has a linter.
- [ ] **C3.9** Proof of contracts by a solver (SMT).
- [ ] **C3.10** Model checking of parallel code. Blood.
- [ ] **C3.11** Change a running game without losing your place.

## M. Mathematics

### M1 Solving and fitting

Done when certified answers to 7 digits.

- [x] **M1.1** Least squares, Levenberg-Marquardt, automatic derivatives.
- [x] **M1.2** Bayes, outlier rejection, principal components, singular values.
- [x] **M1.3** Fourier transform, compensated sums, conjugate gradients.
- [ ] **M1.4** Multigrid.
- [ ] **M1.5** GMRES and sparse direct solvers.
- [ ] **M1.6** Implicit steps for stiff systems.
- [ ] **M1.7** L-BFGS, Adam, CMA-ES.
- [ ] **M1.8** Bayesian optimisation, sensitivity, Pareto search.
- [ ] **M1.9** Kalman filter.
- [ ] **M1.10** Interval arithmetic: answers with a guaranteed error.
- [ ] **M1.11** Wavelets, splines, geometric algebra.

## T. Tools

### T1 Making shapes and textures

Done when a chair, a sword and a house made without another program.

- [~] **T1.1** Turned shapes, boxes, cracked rock.
- [ ] **T1.2** Curves, sweeps and lofts. Blood.
- [ ] **T1.3** Cut and join solids (booleans). Blood.
- [ ] **T1.4** Sculpting with distance fields. Blood.
- [ ] **T1.5** Smooth subdivision. Blood.
- [ ] **T1.6** NURBS.
- [ ] **T1.7** Remeshing and automatic UV.
- [ ] **T1.8** Baking detail into textures. Blood.
- [ ] **T1.9** Textures by rules (16-bit). Blood.

### T2 Files in and out

Done when a round trip through Blender loses nothing.

- [x] **T2.1** glTF models with bones and face movements.
- [ ] **T2.2** All glTF extras (KHR materials, Draco, meshopt). Blood has the materials.
- [ ] **T2.3** Saving as glTF. Blood.
- [ ] **T2.4** FBX, OBJ, USD.
- [ ] **T2.5** KTX2 textures.
- [ ] **T2.6** Movement files (BVH).

### T3 The editor

Done when a level is built without typing a line.

- [~] **T3.1** Simple editor in the browser.
- [ ] **T3.2** Editor in the desktop engine: pick, move, turn, undo.
- [ ] **T3.3** Changes written back into the code.
- [ ] **T3.4** Node pictures for movement, thinking and materials.
- [ ] **T3.5** Timeline for scenes and talks.
- [ ] **T3.6** Painting land, grass and light.
- [ ] **T3.7** Two people edit together.

### T4 Shipping

Done when a stranger installs, plays and updates without help.

- [x] **T4.1** One folder that runs without other programs.
- [ ] **T4.2** Installer with icon and signature.
- [ ] **T4.3** Small updates.
- [ ] **T4.4** Crash reports the player agrees to.
- [ ] **T4.5** Protected files and parts made by players.
- [ ] **T4.6** Steam, Steam Deck, Epic, itch.

### T5 Memory of the project

Done when no change without a reason and a proof.

- [x] **T5.1** Record of every change, with proof that is run. Blood has none.
- [x] **T5.2** This list, ticked by the record. Done 2027-01-01.
- [ ] **T5.3** Every picture compared with the last approved one.
- [ ] **T5.4** All tests on GitHub after every change. Blood.
- [ ] **T5.5** A robot player that tests all night.
- [ ] **T5.6** The manual made from the code.

## V. Cutting films

### V1 Editing

Done when one film cut, mixed and delivered only with EIDOLON.

- [x] **V1.1** Layers, masks, speed changes, colour tables.
- [x] **V1.2** Loudness to broadcast level, H.264, HEVC, ProRes, EXR.
- [ ] **V1.3** Following a point or a wall in real footage. Blood.
- [ ] **V1.4** Green screen with clean edges.
- [ ] **V1.5** Camera solved from footage: our objects in a real street.
- [ ] **V1.6** Curves for movement, motion blur on text.
- [ ] **V1.7** Subtitle files. Blood.
- [ ] **V1.8** Film with a see-through background. Blood.
- [ ] **V1.9** AV1. Blood.
- [ ] **V1.10** HDR film.
- [ ] **V1.11** Cutting on the beat. Blood has a beat grid.
- [ ] **V1.12** Notes from others at the exact second.

## N. Playing together

### N1 Network

Done when smooth with 100 ms delay and 2% loss.

- [ ] **N1.1** Connection that survives loss (QUIC, WebRTC). Blood has QUIC.
- [ ] **N1.2** One fair server.
- [ ] **N1.3** Own movement at once, corrected later (prediction).
- [ ] **N1.4** Others shown smoothly (interpolation).
- [ ] **N1.5** Hits judged by what you saw (lag compensation).
- [ ] **N1.6** Only changes are sent (delta, quantised).
- [ ] **N1.7** Only what is near is sent.
- [ ] **N1.8** Rollback for fighting games.
- [ ] **N1.9** Friends, rooms, coming back.
- [ ] **N1.10** Split screen.
- [ ] **N1.11** Protection against cheating and floods.
- [ ] **N1.12** Hundreds in one world.

## X. Other computers

### X1 Platforms

Done when the same test passes on each.

- [x] **X1.1** Windows, native.
- [ ] **X1.2** Linux. Blood.
- [ ] **X1.3** Mac through Metal. Blood.
- [ ] **X1.4** Android and iPhone. Blood has Android libraries.
- [ ] **X1.5** Steam Deck.
- [ ] **X1.6** Consoles, needs a contract with the maker.
- [ ] **X1.7** Browser with WebGPU, last.

## Q. Proof that it is good

### Q1 Against the others

Done when measured, never claimed.

- [x] **Q1.1** Physics exam for the picture, 20 of 21 rounds.
- [ ] **Q1.2** Same scene in EIDOLON, Blood and Unreal: time, memory, picture.
- [ ] **Q1.3** Real film beside ours: wall, splash, brick, walking person.
- [ ] **Q1.4** Blind test: 20 people choose the better picture.
- [ ] **Q1.5** One finished small game.
- [ ] **Q1.6** One finished short film with people and speech.
- [ ] **Q1.7** A week of play without a crash or growing memory.
- [ ] **Q1.8** A beginner makes a game in one hour.
- [ ] **Q1.9** Licence and patent check for every technique used.

## Left out on purpose

- ReSTIR is patented. SiHTIR does that job.
- Body numbers without a licensed source. They would be invented.
- Anything that costs money or credits to use.

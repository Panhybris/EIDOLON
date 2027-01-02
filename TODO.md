# What EIDOLON still needs

The one checklist of every technique and part, for the owner and for every agent. Checked against the code on 2027-01-01. Open [docs/TODO.html](docs/TODO.html) for the page with search.

`[ ]` is missing, `[~]` is half done, `[x]` is done. "Blood" means that Blood or its film studio Bloodshot has it. Their own pages were read on 2027-01-01.

Tick a box with `node tools/eid.js changes add ... --done L1.6`. It works only when the proof passes. `--begun L1.6` marks it half done. New boxes go to the end of their group, so that numbers never change. Before using a technique, check its licence and patents, because the owner wants to sell.

## First, in this order

1. Panstudio, phase by phase (E1 to E56). The owner put it first on 2 January 2027: first the builder, then the characters made with it.
2. Repair what got worse and join finished work: clouds take 158 seconds a picture instead of 44 (F3.5), live games stall at the start (L4), the branch `smart-rays` waits.
3. Nothing passes through anything (G7).
4. Flat and layered worlds on the screen, as games and as films (D1 to D4).
5. People who really walk, with real skin, eyes, face, hair and clothes (P1 to P6), in place of the puppets in the Citadel level.
6. The film techniques in live games: light, sky, sea, breaking, cloth (L1 to L6, G1 to G3).
7. A character from a sheet of pictures (P10).
8. The living body and chemistry in every world (P9, H1).
9. Short words, good defaults and a guide, also for large games (C1, Q1.8).
10. The low-level add-on, more memory, faster programs (C4, C2).
11. Sound that knows the room (S1, S2), big worlds (W1 to W3), the editor in the desktop engine (T3), playing together (N1).

What each step must show before the next one begins is in [gauntlet/PROMPT.md](gauntlet/PROMPT.md#5-start-here-every-time).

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
- [ ] **F2.12** Brass, steel, chrome and nickel as measured metals, like gold and copper.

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
- [ ] **F3.11** The horizon is one level line. In `gauntlet/pictures/2026-12-31-clouds.jpg` the sea ends in a corner that bends by 1.1 degrees (measured by one judge).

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

## D. Drawn and layered worlds

### D1 Flat games on the screen

Done when The Room as a flat game runs at 60 pictures a second, and 10,000 moving sprites take 4 ms at 1920x1080.

- [ ] **D1.1** A desktop window for flat games: `sprite`, `map`, `paint`, `layer`, `light` and `particles` are drawn. Today they only calculate.
- [ ] **D1.2** Flat pictures and clips without a screen, for tests and for the jury.
- [ ] **D1.3** Sharp lines and letters at every size: drawn from their outline.
- [ ] **D1.4** Pixel pictures that stay whole: one pixel size in a picture, no shimmer while the camera moves.
- [ ] **D1.5** Flat lamps: soft shadows from every solid outline, light that bounces from walls.
- [ ] **D1.6** Bump pictures on drawings: a lamp shapes a drawn face.
- [ ] **D1.7** Tiles that join by themselves, without a repeat on one screen.
- [ ] **D1.8** Flat rain, water, wind and smoke that share one weather with the drawing.
- [ ] **D1.9** Flat pictures in the light exam, with a known right answer.
- [ ] **D1.10** Ten thousand moving sprites drawn in one go.

### D2 Drawn people

Done when The Walk in 2D passes a fresh jury, and the same person is known from every drawn side.

- [ ] **D2.1** Bones inside a drawing: no seam at elbow and knee.
- [ ] **D2.2** Drawn sides that turn without a jump: front, three quarter, side, back.
- [ ] **D2.3** Faces and mouths from the same feelings and sounds as the deep face.
- [ ] **D2.4** Squash that keeps the volume.
- [ ] **D2.5** Movement drawn on ones, twos and threes, without sliding feet.
- [ ] **D2.6** Never frozen: breath, blink and sway, each with its own beat.
- [ ] **D2.7** Lines that swell and thin, steady from picture to picture.
- [ ] **D2.8** Styles: ink, pencil, watercolour, flat colour, paper cut, pixel. One word changes the style and nothing else.
- [ ] **D2.9** Pictures between two drawings, with the arcs kept.
- [ ] **D2.10** Drawn hair and clothes that follow the same wind as deep ones.
- [ ] **D2.11** One word gives a film another style: anime, cartoon, painting, pencil. The same scene, other light, lines and colours.
- [ ] **D2.12** People with the proportions of anime and cartoon: large eyes, small nose, simple hair in few big locks.

### D3 Between flat and deep

Done when a drawn figure walks through a deep lit room and nobody finds the edge of the paper.

- [ ] **D3.1** Layers at their true distance, with focus, mist and shadow between them.
- [ ] **D3.2** Drawn figures in a deep room: they take its light, throw a shadow and get wet.
- [ ] **D3.3** In front and behind, right in every picture, also for an arm that reaches past a table.
- [ ] **D3.4** Deep worlds played from the side, from above or at a slant, with the laws in that plane.
- [ ] **D3.5** Deep people shown as ink or paint: lines from the true shape, strokes that stay on the surface.
- [ ] **D3.6** One camera for all: from a flat page into a deep room without a cut.

### D4 Flat and layered films

Done when one `.eid` file makes the same scene as a flat film, a layered film and a game.

- [ ] **D4.1** The flat words in films. Today a flat film shows only cards, discs, titles and clips.
- [ ] **D4.2** Drawn acting on a timeline: poses, holds and timing beside the sound.
- [ ] **D4.3** A camera over layers: each distance moves at its true speed.
- [ ] **D4.4** Flat, layered and deep shots in one film, with one colour and one grain.
- [ ] **D4.5** Film and game from one file.
- [ ] **D4.6** Flat films with the FFmpeg that people already have. Version 6 stops today.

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
- [~] **P1.11** Dual quaternions: no thin wrists and elbows.
- [ ] **P1.12** Pose correctives: knees and shoulders keep their shape.
- [x] **P1.13** Skin that never tears: each point follows up to eight joints, and a joint fades out before another takes its place. Done 2027-01-01.
- [ ] **P1.14** The baked simple figures: their bones stop at hard lines on the body, so neighbours still differ by 11%.

### P2 Falling and fighting bodies

Done when a pushed person catches himself or falls like a filmed one.

- [ ] **P2.1** Ragdoll with joint limits.
- [ ] **P2.2** Active ragdoll: muscles hold the pose.
- [ ] **P2.3** Balance by capture point and steps.
- [ ] **P2.4** Hit reactions by place and force.
- [ ] **P2.5** Movement trained in simulation.

### P3 Hair and fur

Done when one head under 2 ms in a game.

- [~] **P3.1** Strands grown from guides. Blood.
- [~] **P3.2** Hair light (Marschner, Chiang). Blood.
- [~] **P3.3** Strand movement (rods, PBD). Blood.
- [~] **P3.4** Strand shadows.
- [ ] **P3.5** Simpler hair far away.
- [~] **P3.6** Fur, feathers, beard, eyebrows, lashes.
- [x] **P3.7** No stray hairs across the throat and the front of the shirt. Done 2027-01-01.
- [x] **P3.8** Small locks inside each big one, so that long hair does not hang like a curtain. Done 2027-01-01.
- [ ] **P3.12** Very messy hair (`mess` 3) keeps clear of the throat and does not bend sharply.
- [x] **P3.13** Short hair covers the skin evenly, without tufts. Done 2027-01-01.
- [x] **P3.9** Long hair lies on the shirt as it hangs, also when she turns and nods. Done 2027-01-01.
- [ ] **P3.10** Hair longer than 60 cm lies on hips and trousers. Today the body that it feels ends at the waist, and 17 of 100 hairs of 80 cm sink in.
- [ ] **P3.11** After a nod the hair falls back from the shoulders instead of standing out to the sides.
- [ ] **P3.14** Locks drawn over a picture go around the ear, not across it.

### P4 Skin and eyes

Done when a close-up holds beside a photograph.

- [~] **P4.1** Light under the skin. Not measured.
- [~] **P4.2** Random-walk light under the skin. Blood has light under surfaces.
- [~] **P4.3** Pores and fine lines by region.
- [~] **P4.4** Oil, sweat, goose bumps.
- [ ] **P4.5** Blood flow: blushing, pale, cold.
- [ ] **P4.6** Wrinkles that follow the expression.
- [~] **P4.7** Eye: cornea, iris depth, wet edge, light patterns.
- [ ] **P4.8** Teeth, gums, tongue.
- [~] **P4.9** Peach fuzz.
- [x] **P4.10** Veins on hands and arms, by anatomy, no two arms alike. Done 2027-01-01.
- [ ] **P4.11** Veins on the face: temples, eyelids, sides of the nose. They fill and empty with warmth, effort and the height of the hand.
- [x] **P4.12** Fine lines of the skin survive the noise filter of the picture. Done 2027-01-01.
- [~] **P4.13** Pores of the face deep enough to be seen from 40 cm. Even without the filter they hardly show today.

### P5 Faces and speech

Done when a stranger reads the feeling without sound.

- [~] **P5.1** FACS movements. 4 of about 50.
- [ ] **P5.2** Full FACS set with in-betweens.
- [ ] **P5.3** Lips from sound (visemes). Blood.
- [~] **P5.4** Gaze, blinks and small eye jumps on the visible face.
- [ ] **P5.5** Breathing, tiredness, pain.
- [ ] **P5.6** Face capture from a webcam.

### P6 Clothes

Done when a coat folds and swings on a running body without passing through.

- [x] **P6.1** Cloth by XPBD in films.
- [~] **P6.2** Cloth against a moving body.
- [~] **P6.3** Cloth against itself. Blood.
- [ ] **P6.4** Vertex block descent: steady thick cloth. Blood.
- [~] **P6.5** Clothes from sewing patterns.
- [~] **P6.6** Cloth in games, far away simpler.
- [ ] **P6.7** Tearing, wet and dirty cloth.
- [~] **P6.8** Belts, straps, buttons, armour plates.
- [ ] **P6.9** A soft change under the arms of a shirt. Today it holds on to the side, and 3 mm further on to the arm.
- [~] **P6.10** A shirt does not go through itself under the arms.
- [x] **P6.11** No skin comes through the shirt when the arms go up and down, also fast. Done 2027-01-01.
- [ ] **P6.12** Skin that is always covered is not drawn. Today a strip on her back is drawn under the shirt, because the cloth hangs more than 24 mm away there.
- [x] **P6.13** A hoodie with hood, cuffs and band, and loose trousers gathered at the ankle, from patterns. Done 2027-01-02.
- [ ] **P6.14** Drawstrings, a front pocket, and a hem that does not go into the waistband under it.
- [x] **P6.15** The window of Panstudio shows clothes, bowls and other open shapes from inside too. Done 2027-01-02.
- [x] **P6.16** No shadow stripes on the lit inner side of an open bowl in the quick view of Panstudio. Done 2027-01-02.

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
- [ ] **P8.5** Monsters: bodies put together from parts that do not belong to one animal, with joints, skin, horns and teeth that fit.

### P9 The living body

Done when a physician examines The Walk after a sprint and finds no mistake.

- [ ] **P9.1** One clock for heart, breath, sweat, pupils and tiredness, in flat worlds (`lib/human.eid`).
- [ ] **P9.2** The same clock in films and 3D games. Today film people only breathe, blink and look around.
- [ ] **P9.3** A pulse you can see, at the neck and in the colour of the skin.
- [ ] **P9.4** Pressed skin turns pale and fills again in the right time.
- [ ] **P9.5** Breath that moves chest, belly, shoulders and the cloth above them, and calms down slowly.
- [ ] **P9.6** Blinks by situation: about 17 a minute at rest, 26 when talking, 4.5 when reading. Today always about 15.
- [ ] **P9.7** Eye jumps at the right speed: near 500 degrees a second at most. Today 667 in the first millisecond.
- [ ] **P9.8** Joint ranges by age and sex, which nothing may leave.
- [ ] **P9.9** A body moved by muscles in 3D. Flat worlds have one that stands, walks and catches itself (`lib/body.eid`).
- [ ] **P9.10** Muscles that swell when they work, and partners that let go.
- [ ] **P9.11** Shivering, trembling, fever, fright and pain, seen in the whole body.
- [ ] **P9.12** Wounds and bruises that change over days.
- [ ] **P9.13** A check-up by itself: every value of a person beside the table of normal values.

### P10 A character from a sheet

Done when the best friend names the person in two seconds, in 2D, 2.5D and 3D.

- [ ] **P10.1** Reading the sheet: every view, its side, size and camera, and what is missing.
- [ ] **P10.2** Mirrored pictures found by a mark that exists on one side only.
- [ ] **P10.3** Shape from all views at once: outlines within 1% of the height, face within 2 mm.
- [ ] **P10.4** Colour without the light of the photograph.
- [ ] **P10.5** Hair, beard, glasses, jewellery and clothes as parts of their own.
- [x] **P10.12** A person described in a small file: clothes, bare feet, face, brows, hair colour, jewellery. Done 2027-01-02.
- [~] **P10.13** The face found from marks on one picture, and from several pictures of one sheet together.
- [ ] **P10.6** The person as a short `.eid` file that anyone can change.
- [ ] **P10.7** One person in three forms: deep, layered and drawn.
- [ ] **P10.8** Guessed parts are marked as guessed.
- [ ] **P10.9** The likeness test with six made characters.
- [ ] **P10.10** Pictures of people are read by EIDOLON itself, without the internet. They never reach GitHub, and a test fails if git would take one.
- [ ] **P10.11** An invented person with known sizes, rebuilt from its own pictures, to measure the error before any real person is made.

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

### G7 Nothing passes through anything

Done when every case in the contact table of `gauntlet/PROMPT.md` is inside its limit, in all six worlds.

- [~] **G7.1** The overlap meter: runs over any film or game and names the deepest overlap, both things and the picture.
- [x] **G7.2** Floors, walls and ground of any size in flat games. Done 2027-01-01.
- [x] **G7.3** Thin and fast things in films: coins, rods and balls, still or spinning, through a 2 mm sheet. Done 2027-01-01.
- [ ] **G7.4** Thin and fast things in flat games. Today grazing shots at 10,000 points a second go through 28 times in 100.
- [ ] **G7.5** Coins and rods among the solid things of `lib/solid.eid`. Today 3 of 40 go through.
- [ ] **G7.6** Hair that feels arms, hands, thighs and clothes.
- [ ] **G7.7** Clothes on skin in every pose of The Hug.
- [ ] **G7.8** Cloth on itself and on other cloth, in every shown picture.
- [ ] **G7.9** Hands that hold: pads flatten, gap and overlap under 1 mm.
- [ ] **G7.10** People on people: hug, handshake, a crowd in a doorway.
- [ ] **G7.11** Feet on stairs, slopes, cobbles and moving platforms.
- [ ] **G7.12** Held things, weapons and the camera never inside a wall.
- [ ] **G7.13** Water, rain, smoke, light and sound only through openings.
- [ ] **G7.14** Flat contact along the drawn outline, within 1 pixel.
- [ ] **G7.15** In front and behind in layered worlds.
- [ ] **G7.16** The same contact 10 km from the middle of the world.
- [ ] **G7.17** Pieces of a broken wall on a thin sheet, in films.
- [x] **G7.18** Lists that run full say so or grow. Today only 1,024 of 1,100 ropes in a flat game exist, without a message. Contacts and waves have such a limit too. Done 2027-01-02.
- [x] **G7.19** One too many never takes the place of another: people of `human_create`, a crowd, actors, agents, and boxes and walkers in 3D. Before, person 33 got the number of person 32 without a word, and box 257 in 3D was a ghost. Done 2027-01-02.
- [ ] **G7.20** The lists for lights (256) and drawn shapes (49,152) of a flat picture say when they are full. A picture puts the memory of the game back after drawing, so the host must remember that it was said. Rooms, doors (64) and screens (8) of `gameplay` and features of `lib/solid.eid` are silent too.
- [x] **G7.21** Lists of the language grow by themselves, and a finished game gets more room while it is played, as in development. Done 2027-01-02.
- [ ] **G7.22** A native game (`--native`) grows too. Today it has one size: a full list says so, and no more objects are made.

## H. Chemistry and heat

### H1 Matter that reacts

Done when The Kitchen boils at 100 °C at sea level and every atom is counted, in all six worlds.

- [x] **H1.1** Reactions that keep every atom, in flat worlds. A wrong equation is refused and the right one is offered. Done 2027-01-01.
- [x] **H1.2** Heat of acid and base and of burning fuels within 5% of the textbook, in flat worlds. Done 2027-01-01.
- [ ] **H1.3** Boiling: water stays at 100 °C until it is steam, and boils earlier on a mountain. Today it reaches 155 °C and stays liquid.
- [ ] **H1.4** Dissolving: streaks, edges first, faster when warm, and a limit.
- [ ] **H1.5** Flames coloured by air and soot, which light the room and go out without air.
- [ ] **H1.6** Rust and patina where water stays.
- [ ] **H1.7** Chemistry in 3D films and games. Today only flat worlds have it.
- [ ] **H1.8** Chemistry you hear: hiss, crackle and bubbling from the same event.
- [ ] **H1.9** A closed pot, a fire with too little water, ten times too strong: the cases that break it.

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

## E. Panstudio

Panstudio is the window of EIDOLON. The owner chose the name. The three orders from 2 January 2027 stand word for word in [docs/STUDIO_ORDER.md](docs/STUDIO_ORDER.md), [docs/STUDIO_ORDER_2.md](docs/STUDIO_ORDER_2.md) and [docs/STUDIO_ORDER_3.md](docs/STUDIO_ORDER_3.md), and every point of them is in a box here. Code and picture are the same project: whatever one does, the other shows. Half done means that the engine or the language can do a part of it already, but not yet from Panstudio.

### E1 Phase 1: code and picture are one

Done when a film is opened, changed by code and by hand, undone, saved and opened again, and comes out the same from the command line.

- [ ] **E1.1** `eid panstudio FOLDER` or `FILE.eid` opens it in its own window.
- [ ] **E1.2** One project for all three ways of working: code only, by hand, and both mixed. One compiler, one execution engine, one scene representation, one animation architecture, one simulation architecture, one project format, one authoritative editing history.
- [ ] **E1.3** Live code execution: the picture follows every change of the code. Hot reloading, live parameter updates, live parameter evaluation.
- [ ] **E1.4** A mistake is shown in its place. Compilation errors preserve the last valid preview.
- [ ] **E1.5** Scene hierarchy: a list of everything in the scene, with the line that made it.
- [ ] **E1.6** Object-to-source navigation: selecting a rendered object locates its source code and lights it up.
- [ ] **E1.7** Source-to-object selection, code-to-visual translation: the cursor in the code lights up what it made.
- [ ] **E1.8** Persistent object identities, persistent component identities, source location mapping: what is chosen stays chosen while the code around it changes.
- [ ] **E1.9** Property inspector with interactive parameter sliders and fields for everything chosen, made from the language's own word list, with defaults.
- [ ] **E1.10** Visual transform handles, interactive viewport manipulation: moving, turning and sizing in the picture changes the numbers in the code. Visual-to-code translation, automatic code generation.
- [ ] **E1.11** Syntax-tree-aware editing: comments, formatting, functions, loops, expressions and variables survive a change by hand.
- [ ] **E1.12** Generator parameters: for things made by a loop or a formula the input is shown and changed, never replaced by thousands of fixed numbers.
- [ ] **E1.13** Individual instance overrides: one object out of a loop gets its own exception, written in the code. Non-destructive overrides.
- [ ] **E1.14** Shared prototype definitions: one pattern, many copies, with local deformation layers and animation overrides for single ones.
- [ ] **E1.15** Editable numeric literals: dragging a number to change, for example, character height. Clicking a colour literal opens a colour picker.
- [ ] **E1.16** Vector editors and rotation controls beside the code, moved in the picture.
- [ ] **E1.17** Opening a curve editor beside an animation function. Editable skeleton controllers beside the code.
- [ ] **E1.18** Unified undo and redo for code and picture. Transactional edits: a change happens whole or not at all.
- [ ] **E1.19** Code-difference preview before a large change by hand.
- [ ] **E1.20** When several parameters could give the same change, the choices are shown side by side.
- [ ] **E1.21** Save and reload give the same scene. Autosave and crash recovery.
- [ ] **E1.22** A change from another editor is seen without losing work.
- [ ] **E1.23** Incremental compilation, reactive dependencies, automatic dependency invalidation: only what changed is worked out again. A new colour sends no shapes.
- [ ] **E1.24** Long work never stops the window, shows its progress, and can be cancelled.
- [ ] **E1.25** The true picture from the film renderer, next to the quick view.
- [ ] **E1.26** Source-aware refactoring: rename or pull apart code from the picture.
- [ ] **E1.27** Visual debugging: the picture shows what the code is doing at this moment.
- [ ] **E1.28** Untrusted projects cannot silently execute privileged actions: no reading, writing or sending without being asked.
- [ ] **E1.29** Every film made so far opens, plays, can be changed by hand and is rendered in Panstudio: 3D films, the old ones with long names, and cut films.

### E2 Phase 1: a good place to write code

Done when somebody writes a film in Panstudio without looking anything up.

- [ ] **E2.1** Integrated EIDOLON code editor beside the live viewport: syntax highlighting, line numbers, automatic indentation, search.
- [ ] **E2.2** Semantic highlighting, semantic syntax highlighting: own names, functions and film words look different.
- [~] **E2.3** Intelligent autocomplete, parameter suggestions, function signature assistance. The language server has them.
- [~] **E2.4** Inline documentation for every word. `eid brief` and the handbook have the texts.
- [~] **E2.5** Live compiler diagnostics, live diagnostics with a repair to click. The language server has them.
- [ ] **E2.6** Code formatting, automatic formatting.
- [~] **E2.7** Symbol navigation, go to definition, find references, rename symbol, refactoring. In the language server in part.
- [ ] **E2.8** Code folding, multiple cursors.
- [ ] **E2.9** Project-wide search.
- [ ] **E2.10** Templates and snippets, project templates. `eid new` has nine starts for the command line.
- [ ] **E2.11** Integrated terminal.
- [~] **E2.12** Breakpoints, conditional breakpoints, step-through debugging. `eid trace` and the game debugger have parts.
- [ ] **E2.13** Variable inspection, call stack inspection, watch expressions.
- [ ] **E2.14** Execution profiling, memory profiling, performance warnings beside the code. Inspect the execution cost of an expression.
- [ ] **E2.15** Dependency visualisation: what hangs on what.
- [ ] **E2.16** Git integration, code history, project history.
- [x] **E2.17** Language server support, so that other editors know EIDOLON too. See C3.2.
- [ ] **E2.18** Drag numeric literals to change values, edit colours through inline colour pickers, edit vectors through viewport handles.
- [ ] **E2.19** Preview materials beside their definitions.
- [ ] **E2.20** Preview animation curves beside functions, display mathematical functions as interactive graphs.
- [ ] **E2.21** Inspect geometry generated by individual expressions.
- [ ] **E2.22** Scrub time while inspecting evaluated variables: scrubbing animation time shows the evaluated values.
- [ ] **E2.23** Preview individual functions in isolated scenes, run a chosen piece of code by itself.
- [ ] **E2.24** Clicking a bone name in the code highlights it on the character.

### E3 Phase 1: the window

Done when every panel can be moved, and somebody new finds their way in ten minutes.

- [ ] **E3.1** Resizable layouts: panels change size, hide and fill the window, and the layout is remembered.
- [ ] **E3.2** Panels move to other places. Detachable panels, multiple monitors.
- [ ] **E3.3** Multiple simultaneous viewports.
- [ ] **E3.4** Workspaces for code and programming, character design, 2D drawing, 3D modelling, sculpting, rigging, animation and materials. Changing them keeps everything.
- [ ] **E3.5** Workspaces for physics and simulation, environment and world creation, cinematography, compositing, audio, game development, debugging and rendering.
- [ ] **E3.6** Custom workspaces, defined through code.
- [ ] **E3.7** Fullscreen creative modes.
- [ ] **E3.8** Keyboard-driven navigation, custom keyboard shortcuts.
- [ ] **E3.9** Searchable command palette.
- [ ] **E3.10** Contextual radial menus.
- [ ] **E3.11** Pressure-sensitive tablet input, touch and pen support where available.
- [ ] **E3.12** High-DPI rendering: sharp on every screen.
- [ ] **E3.13** Accessible themes, adjustable interface density.
- [ ] **E3.14** Context-sensitive documentation: help for what is chosen.
- [ ] **E3.15** Interactive onboarding, lessons inside Panstudio.
- [ ] **E3.16** Panels for console, debugger, profiler and render queue.
- [ ] **E3.17** The true picture of the film renderer stands live in the window, also from a free point of view, and gets finer by itself while nothing moves.

### E4 Phase 1: projects and files

Done when a film of ten files is moved to another computer and opens without a change.

- [ ] **E4.1** Project management with a project folder: characters, models, animations, materials, scenes, cameras, assets, cache, renders. Caches stay apart from what people wrote.
- [~] **E4.2** Reusable modules. `use "file.eid"` shares code.
- [ ] **E4.3** Asset references with relative paths, portable projects.
- [ ] **E4.4** Linked characters, character instances, prefabs: one file used in many scenes.
- [ ] **E4.5** Asset versioning, dependency tracking, missing asset detection.
- [ ] **E4.6** Asset previews: a picture of every file. Asset libraries of ready parts.
- [ ] **E4.7** Automatic backups, incremental saving.
- [ ] **E4.8** Content-addressed caches.
- [~] **E4.9** Project migration to newer versions. `eid upgrade` does it for code.

### E5 Phase 1: everything also from the command line

Done when each thing in Panstudio has its command, and both give the same picture.

- [~] **E5.1** `eid new`, `check`, `still`, `make`, `board`. They exist for films. Headless execution, headless rendering.
- [ ] **E5.2** `eid new film MyFilm`, `eid run`, `eid preview`, `eid render` with frames a second and size.
- [ ] **E5.3** `eid export` to other formats, `eid animate`, `eid simulate`, `eid profile`.
- [x] **E5.4** `eid test` and `eid build`.
- [ ] **E5.5** Batch rendering, batch processing.
- [ ] **E5.6** Automated asset generation, character variation generation: hundreds of variants from one file.
- [ ] **E5.7** Distributed rendering on several computers.
- [~] **E5.8** Automated testing, automated production testing, continuous integration. Tests exist for the language.
- [~] **E5.9** Reproducible builds. `eid release` and `diff-release` compare them.

### E6 Phase 2: words for everything that is made

Done when each of the examples in the orders compiles, runs, and shows what it says.

- [ ] **E6.1** `character Aria { ... }`: style, height, build, face, hair, rig, breathing and balance in words. Characters, emotions, actions.
- [ ] **E6.2** `animate Aria { at 0s walk_to(table) ... }`: animations as a list of moments.
- [ ] **E6.3** `world Garden { ... }`: terrain, season, weather, trees and sunlight in words. Environments.
- [ ] **E6.4** `camera MainCamera { lens = 50mm, focus = Aria.eyes ... }`: cameras and lights by name.
- [ ] **E6.5** `render { duration, resolution, fps, motion_blur }`: rendering and compositing in the file itself.
- [~] **E6.6** Projects, scenes and objects as things with names. Films and games have blocks.
- [ ] **E6.7** Geometry, meshes and curves as values of the language.
- [ ] **E6.8** Drawings and layers as values of the language.
- [ ] **E6.9** Bones, rigs and constraints as values of the language.
- [~] **E6.10** Materials, textures and lights. Words exist for films.
- [~] **E6.11** Physics, particles and audio. Words exist.
- [~] **E6.12** Units for distance, mass, time, rotation, velocity, force, light and lenses. Most exist, light and lenses do not.
- [ ] **E6.13** High words and low mathematics in one file, side by side.

### E7 Phase 2: shapes

Done when a chair is built by hand and by code, and both files give the same chair.

- [~] **E7.1** Primitive geometry, primitive modelling from a menu. The language has box, ball, lathe, plate, facet and more.
- [ ] **E7.2** Polygon modelling, mesh editing: vertex editing, edge editing, face editing. Vertex manipulation, edge manipulation, face manipulation.
- [ ] **E7.3** Extrusion, insetting, bevels, edge loops, bridging, welding.
- [ ] **E7.4** Choices stay right when the net changes: a geometry kernel that remembers what was chosen.
- [ ] **E7.5** Subdivision surfaces.
- [ ] **E7.6** Boolean operations: join, cut and intersect.
- [ ] **E7.7** Symmetry, mirroring, arrays, instancing.
- [ ] **E7.8** Curve deformation, lattice deformation.
- [~] **E7.9** Bézier curves, NURBS, parametric surfaces. Outlines with arcs exist.
- [ ] **E7.10** Signed distance fields, voxel modelling.
- [ ] **E7.11** Mixed shapes from polygons, implicit surfaces, curves, volumes and point clouds.
- [~] **E7.12** Procedural geometry: shapes from functions, loops and formulas. The language can, Panstudio shows the inputs.
- [ ] **E7.13** Retopology, remeshing, mesh optimisation, mesh repair.
- [ ] **E7.14** UV unwrapping.
- [ ] **E7.15** Non-destructive modifier stacks: each step can be changed later.

### E8 Phase 2: drawing

Done when a scene is drawn with a pen in Panstudio and comes out the same from code.

- [ ] **E8.1** Freehand drawing with pressure-sensitive brushes and brush stabilisation.
- [~] **E8.2** Vector drawing, vector illustration, Bézier paths, editable strokes, line thickness. Lines and areas can be painted from a file.
- [ ] **E8.3** Raster drawing.
- [ ] **E8.4** Pencil simulation, ink simulation, watercolour brushes.
- [ ] **E8.5** Procedural brushes, custom procedural brushes.
- [ ] **E8.6** Automatic filling, closed-region filling, automatic colouring, gradient painting, texture painting.
- [ ] **E8.7** Masks, layers, layer groups, clipping, blend modes.
- [ ] **E8.8** Pixel art.
- [ ] **E8.9** Perspective guides, symmetry drawing.
- [~] **E8.10** Automatic vectorisation: a picture becomes clean lines and colours. Begun for the command line.
- [ ] **E8.11** Drawing transformations.
- [ ] **E8.12** Drawing in three-dimensional space: on geometry, bones, surfaces, cameras and places in the world.
- [ ] **E8.13** Drawings made by rule can be changed by hand, and every stroke has its code.

### E9 Phase 2: materials

Done when glass, skin, cloth and a drawn material are made in Panstudio and look the same in the film.

- [~] **E9.1** Physically based materials, metals, glass, water. In films.
- [~] **E9.2** Skin shading, subsurface scattering, hair shading, fabric shading. In films.
- [ ] **E9.3** Procedural textures, noise functions as words.
- [~] **E9.4** Normal mapping, displacement. In the renderer in part.
- [ ] **E9.5** Texture painting, texture baking, UV manipulation.
- [~] **E9.6** Layered materials. Paint, glaze and coat exist.
- [ ] **E9.7** Toon shading, cel shading, halftones, cross-hatching, dynamic outlines, painterly shading as materials.
- [ ] **E9.8** Shader programming in EIDOLON for films. Games have it.
- [ ] **E9.9** Live material preview with diagnostic views and the time it costs.

### E10 Phase 2: styles

Done when one person is shown in thirteen styles by changing one word, and each looks good to the owner.

- [~] **E10.1** Photorealism, photorealistic 3D, realistic 3D, realistic animation.
- [ ] **E10.2** Stylised 3D, clay-like characters, clay-like animation, stop-motion aesthetics, low-poly models.
- [~] **E10.3** Anime, manga, chibi, cel shading. Begun, not good enough.
- [~] **E10.4** Western cartoons, comic books, graphic novels. Begun, not good enough.
- [ ] **E10.5** Traditional 2D, hand-drawn animation, vector illustration, hybrid 2D and 3D.
- [~] **E10.6** Watercolour, pencil, ink, oil painting, paper cutout, pixel art. Begun, not good enough.
- [ ] **E10.7** Abstract representations.
- [ ] **E10.8** Own styles as code: proportions, body proportions, shape language, facial representation, facial construction.
- [ ] **E10.9** Own styles as code: outline thickness, line thickness, colour palettes, brushwork, surface detail, texture response.
- [ ] **E10.10** Own styles as code: shadow bands, shadow shapes, lighting response.
- [ ] **E10.11** Own styles as code: artistic exaggeration, animation cadence, deformation behaviour.
- [ ] **E10.12** Temporal consistency: nothing flickers that should stay.
- [ ] **E10.13** Style-specific corrections by hand, where a style alone is not enough.
- [ ] **E10.14** Cross-style conversion: the same character and performance stays recognisable in every style.

### E11 Phase 2: blocks and wires

Done when a material and a shape are built from blocks, and the code beside them reads well.

- [ ] **E11.1** Visual node systems: node graphs for geometry, materials and compositing.
- [ ] **E11.2** Node graphs for animation, rigging, character behaviour and facial expressions.
- [ ] **E11.3** Node graphs for physics, particles, cameras, lighting, audio and procedural environments.
- [ ] **E11.4** Each block is an EIDOLON operation with its line of code, and own functions become blocks.
- [ ] **E11.5** Typed connections, clear messages, and a look at every step in between.

### E12 Phase 2: mathematics that can be seen

Done when a formula is typed and its curve, surface or field stands in the picture.

- [ ] **E12.1** Parametric curves, parametric surfaces.
- [ ] **E12.2** Vector fields, scalar fields.
- [ ] **E12.3** Differential equations, wave simulation.
- [ ] **E12.4** Particle systems, fractals, procedural patterns.
- [ ] **E12.5** Physical constraints as formulas.
- [ ] **E12.6** Interactive mathematical graphs with live values.
- [ ] **E12.7** A formula can drive geometry, character movement, materials, lighting, cameras, sound parameters, simulations and environmental generation.

### E13 Phase 3: characters

Done when a woman, an old sailor and a horned monster are made from nothing in Panstudio, in three styles each.

- [~] **E13.1** Direct EIDOLON code, handwritten code for a character. Today a small text file for [tools/film_person.py](tools/film_person.py).
- [ ] **E13.2** Character customisation by interactive character parameters, interactive sliders: the body follows at once.
- [ ] **E13.3** Procedural generation of characters, custom character templates, custom templates.
- [ ] **E13.4** Manual modelling, manual polygon modelling and digital sculpting of a character.
- [~] **E13.5** Original drawings, character sheets, character turnaround sheets as a start. See P10.
- [~] **E13.6** Authorised reference photographs, authorised photographs as a start. See P10.
- [ ] **E13.7** Existing licensed meshes, measurements and 3D scans as a start.
- [ ] **E13.8** Separate layers, each for itself: identity, anatomy, proportions, geometry, skeleton, muscles, skin, facial appearance, hair, clothing, materials.
- [ ] **E13.9** Separate layers, each for itself: personality, behaviour, emotional state, movement style, artistic representation.
- [~] **E13.10** Height, weight, body proportions, skeletal structure, bone structure, muscle distribution, body fat distribution. Shares of the body can be changed in the small text file.
- [~] **E13.11** Facial structure, skull shape, skull geometry, eyes, nose, lips, jaw, ears. Only by fitting a picture today.
- [ ] **E13.12** Age-related characteristics, age-related features, facial asymmetry, natural asymmetry.
- [~] **E13.13** Skin, skin characteristics, hands, feet, hair, clothing, accessories.
- [ ] **E13.14** Creature anatomy, fantasy characteristics, fantasy anatomy: horns, wings, tails, more arms.
- [ ] **E13.15** A new body size changes the skeleton, the clothes, the collisions and the steps with it.
- [ ] **E13.16** One character many times and in many projects, each moving for itself.
- [ ] **E13.17** The own sheet of pictures lies half see-through over the figure, from the front, the side and the back, so that every line can be pulled to where it is drawn.

### E14 Phase 3: people from pictures

Done when two people from authorised photographs are recognised by those who know them, from every side.

- [~] **E14.1** Single-image fitting, landmark fitting, camera calibration. See P10.13.
- [~] **E14.2** Multi-view reconstruction from several pictures. Begun.
- [ ] **E14.3** Photogrammetry, silhouette matching, parametric body fitting.
- [ ] **E14.4** Non-rigid geometry registration, surface correspondence, deformation transfer.
- [ ] **E14.5** Inverse rendering, texture reconstruction.
- [ ] **E14.6** Face, body, skin, hair, clothing, skeleton proportions and artistic style can be swapped one by one, and the performance stays.
- [ ] **E14.7** Advanced character reconstruction that keeps the face itself apart from how it moves.
- [ ] **E14.8** What was only guessed is shown as guessed.
- [ ] **E14.9** Panstudio asks for the right to use a likeness, a recording or a model before it takes it.

### E15 Phase 3: bones

Done when a person, a dog, a crane and a paper puppet are rigged in Panstudio.

- [x] **E15.1** Bone creation, bone hierarchies, skeleton hierarchies, manual rigging. Done 2027-01-02.
- [~] **E15.2** Automatic rigging, automatic skinning, automatic skin binding.
- [x] **E15.3** Forward kinematics, inverse kinematics. In the language. Done 2027-01-02.
- [~] **E15.4** Full-body IK, spline IK.
- [~] **E15.5** Bone constraints, joint constraints, joint limits, twist bones.
- [x] **E15.6** Weight painting. Done 2027-01-02.
- [~] **E15.7** Dual quaternion skinning. See P1.11.
- [ ] **E15.8** Corrective deformation, corrective blendshapes, pose-space deformation, shape keys.
- [ ] **E15.9** Muscle simulation, muscle deformation, physics-driven bones.
- [~] **E15.10** Facial controllers, finger controllers, custom rig controls.
- [~] **E15.11** Animation retargeting. See P1.
- [ ] **E15.12** Cutout rigs, cutout animation, drawing substitution, dynamic drawing order, dynamic layer ordering.
- [ ] **E15.13** Puppet deformation, triangular mesh deformation, curve-based bones, deformation pins.
- [ ] **E15.14** Free-form deformation and lattice deformation of drawings.
- [ ] **E15.15** View-dependent deformation, 2.5D head rotation.
- [~] **E15.16** Humans, animals, creatures, robots, machines, vehicles and unconventional bodies, with own rules in code.

### E16 Phase 3: bodies that move by themselves

Done when somebody walks, runs, stops, turns, climbs and lands on uneven ground, and no planted foot slides 5 mm.

- [~] **E16.1** Motion matching, inertialisation, inertial transitions. Calculated in [lib/human.eid](lib/human.eid), not on visible people.
- [ ] **E16.2** Root motion, stride warping, orientation warping, distance matching.
- [~] **E16.3** Foot locking, predictive foot placement, phase-aware transitions, contact-aware movement. In `tools/motion.js` in part.
- [~] **E16.4** Centre-of-mass tracking, capture-point balance recovery, balance recovery. Calculated, not on visible people.
- [ ] **E16.5** Anticipatory postural adjustments, active ragdolls.
- [~] **E16.6** Joint torque estimation, muscle activation, fatigue. Calculated, not on visible people.
- [ ] **E16.7** Ground reaction forces, impact absorption, momentum conservation.
- [ ] **E16.8** Walking, running, sprinting, stopping, pivoting, sidestepping, crouching, climbing, jumping and landing with the right steps of a gait, on still and moving ground.
- [~] **E16.9** Coordinated gaze, blinking, saccades, breathing, postural sway. In films.
- [ ] **E16.10** Finger relaxation, facial asymmetry, muscle tension, emotional expression, physical effort, delayed reactions.
- [ ] **E16.11** Movement answers to intention, urgency, personality, emotion, age, health and tiredness.
- [ ] **E16.12** Motion capture, performance capture, motion retargeting.
- [ ] **E16.13** Animation state machines, animation blending, additive animation.

### E17 Phase 3: faces that act

Done when a face speaks a sentence in two languages, sad and glad, and stays the same person.

- [~] **E17.1** Anatomically meaningful facial actions, blendshape animation. See P5.1.
- [ ] **E17.2** Muscle-based facial deformation, facial bones, jaw articulation.
- [~] **E17.3** Eye convergence, eyelid contact. In films in part.
- [ ] **E17.4** Tongue articulation, lip deformation.
- [ ] **E17.5** Microexpressions, natural asymmetry, facial tension, dynamic wrinkles.
- [ ] **E17.6** Emotion blending, emotional acting, and feelings that grow over a whole scene.
- [ ] **E17.7** Facial animation, facial performance capture.
- [ ] **E17.8** Phoneme and viseme mapping, multilingual lip synchronisation, automatic lip synchronisation, coarticulation.
- [~] **E17.9** 2D expression substitution, anime mouth animation. Begun for drawn faces.
- [ ] **E17.10** A performance moves from one character to another.

### E18 Phase 3: timeline and curves

Done when a walk is written in code, changed on the timeline, and the code shows the change.

- [ ] **E18.1** Timeline with play, stop, scrub and preview ranges.
- [~] **E18.2** Timeline-generated keyframes, keyframe animation, automatic keyframing: a key from the picture or the timeline is written into the code.
- [~] **E18.3** Dope sheet, frame snapping.
- [~] **E18.4** Graph editor, curve editor, keyframe handles.
- [~] **E18.5** Linear interpolation, cubic Hermite interpolation. Keys run straight or smooth.
- [ ] **E18.6** Stepped interpolation, Bézier interpolation, quaternion interpolation.
- [ ] **E18.7** Custom mathematical curves, user-defined easing functions, physically based damping.
- [ ] **E18.8** Every property can be animated, not only place, turn and size.
- [ ] **E18.9** Exposure sheet, frame-by-frame animation, drawing substitution.
- [ ] **E18.10** Onion skinning, ghost poses, motion paths.
- [~] **E18.11** Pose library, pose libraries, pose-to-pose animation.
- [ ] **E18.12** Animation layers, animation masks, nonlinear animation, animation clips, loop editing.
- [ ] **E18.13** Time stretching, speed ramping, subframe editing, animation baking.
- [~] **E18.14** Audio waveform display, audio waveforms under the timeline. Sound exists, the picture of it does not.
- [ ] **E18.15** Procedural animation, procedural movement, path animation, constraint animation, physics-based animation on one timeline.
- [~] **E18.16** A command chosen in the code shows its place on the timeline.

### E19 Phase 3: cartoon and anime movement

Done when a ball and a person each have a funny and a serious version of the same move.

- [ ] **E19.1** Squash and stretch, elastic deformation, rubber-hose movement.
- [ ] **E19.2** Anticipation, exaggeration, comedic timing.
- [ ] **E19.3** Follow-through, overlapping action, secondary movement, motion arcs.
- [ ] **E19.4** Smear frames, impact frames, speed lines, hand-drawn effects.
- [ ] **E19.5** Limited animation, animation on ones, twos and threes. Held drawings are meant, repeated poses by accident are found.
- [ ] **E19.6** Expression substitution.
- [ ] **E19.7** Stylised perspective, dynamic silhouette changes, dynamic silhouettes, shapes that depend on the camera.
- [ ] **E19.8** Controlled line boil.
- [ ] **E19.9** Stylised hair dynamics, stylised hair motion.
- [ ] **E19.10** Artist-defined shadow shapes, artist-defined shadows.
- [ ] **E19.11** One slider from real physics to full exaggeration.

### E20 Phase 4: sculpting

Done when a head is pushed out of a ball with a pen at 60 pictures a second.

- [~] **E20.1** Draw, clay, inflate, crease, flatten, smooth, pinch, grab.
- [ ] **E20.2** Elastic deformation, surface relaxation, surface projection, masking.
- [ ] **E20.3** Symmetry, symmetrical sculpting, pressure sensitivity, pressure-sensitive brushes.
- [ ] **E20.4** Custom brushes, brush falloff, custom brush falloff, texture-based brushes.
- [~] **E20.5** Dynamic topology, voxel remeshing, multiresolution sculpting.
- [~] **E20.6** Sculpting layers, non-destructive deformation.
- [x] **E20.7** Every stroke can be recorded, replayed, changed and written in code. Large shapes stay in small files beside it. Done 2027-01-02.
- [ ] **E20.8** Anatomy on every level: overall silhouette, skeletal structure, muscle groups, soft tissue, facial structure.
- [ ] **E20.9** Fine levels: skin folds, wrinkles, microscopic surface detail.

### E21 Phase 4: hair, clothes, and what follows a movement

Done when a braided woman in a long dress turns fast, and nothing goes through anything.

- [~] **E21.1** Strand-based grooming, procedural hair, clumping. In films. See P3.
- [ ] **E21.2** Curve-based hairstyles, hair sculpting, hair cards, braiding.
- [~] **E21.3** Wind response, hair collision, hair inertia. In films.
- [ ] **E21.4** Stylised hair groups.
- [~] **E21.5** Editable garment patterns, virtual sewing, cloth simulation. Clothes are sewn from patterns in code. See P6.
- [ ] **E21.6** Automatic fitting to another body.
- [ ] **E21.7** Fabric painting, stitching, wrinkle generation, fabric tension.
- [~] **E21.8** Clothing layers, clothing collisions, accessory attachment.
- [ ] **E21.9** Muscle bulging, skin sliding, soft tissue that settles a little later.

### E22 Phase 4: physics

Done when a falling wall is set up by hand, seen with its forces, kept, and played back exactly.

- [~] **E22.1** Rigid bodies, collisions, gravity, constraints, springs from Panstudio. The engine has them.
- [~] **E22.2** Soft bodies, cloth, hair, muscles. The engine has them in part.
- [~] **E22.3** Fluids, smoke, fire. See F4 and F5.
- [~] **E22.4** Destruction, fracturing. In films.
- [~] **E22.5** Wind, custom force fields. Wind exists.
- [~] **E22.6** Character biomechanics, active ragdolls in the same simulation. Calculated only.
- [ ] **E22.7** See collision geometry, contact points, simulation errors.
- [ ] **E22.8** See force vectors, forces, velocities, acceleration, momentum.
- [ ] **E22.9** See centre of mass, joint torque, muscle activation.
- [ ] **E22.10** Own experiments from equations and code.
- [~] **E22.11** Steps of the physics stay apart from pictures a second. In films.
- [ ] **E22.12** Deterministic simulation caches, baking, reproducible playback.

### E23 Phase 4: worlds

Done when a valley with a town is made by rule, one house is changed by hand, and the rest stays.

- [ ] **E23.1** Terrain generation, terrain sculpting, erosion, mountains.
- [~] **E23.2** Rivers, oceans. A sea exists in films.
- [ ] **E23.3** Vegetation, forest ecosystems.
- [ ] **E23.4** Procedural buildings, architectural constraints, interiors.
- [ ] **E23.5** Roads, cities.
- [~] **E23.6** Weather, day and night cycles, atmospheric scattering, volumetric clouds. In films.
- [ ] **E23.7** Seasons.
- [~] **E23.8** Environmental destruction. Walls break in films.
- [ ] **E23.9** Everything by rule comes out the same from the same seed, and single things can be changed.
- [ ] **E23.10** Large worlds: only what is near and seen is loaded, drawn many times at once, and simpler far away.

### E24 Phase 4: film

Done when a scene with four shots is filmed, lit, graded and put together in Panstudio.

- [~] **E24.1** Programmable cameras, lens simulation, depth of field, focus pulling, exposure. In films.
- [ ] **E24.2** Camera rigs, camera rails, tracking shots, dolly movements, crane movements.
- [~] **E24.3** Handheld movement, camera shake. In films in part.
- [~] **E24.4** Motion blur, shutter integration, also for moving skin. See F6.2.
- [~] **E24.5** Volumetric lighting, cinematic lighting, advanced lighting. In films.
- [~] **E24.6** Colour grading. In films.
- [~] **E24.7** Shot sequencing, scene transitions, multilayer compositing. `eid film` has them.
- [ ] **E24.8** Storyboarding.
- [ ] **E24.9** Render passes.
- [ ] **E24.10** Render queues with progress, pause and cancel.
- [ ] **E24.11** Director view, camera view and technical view side by side.
- [ ] **E24.12** Flat and deep characters in one scene.
- [ ] **E24.13** Make the film with full control: up to 8192 points wide, as many light samples as wanted, H.264, HEVC, FFV1 without loss, single PNG and EXR pictures.

### E25 Phase 5: from the wish back to the code

Done when a house is pulled higher, and floors, windows and columns are changed the way an architect would.

- [ ] **E25.1** Inverse procedural modelling: pull the result, and the rule changes its numbers.
- [ ] **E25.2** Constraint solving, numerical optimisation, sensitivity analysis.
- [ ] **E25.3** Differentiable parameters, automatic differentiation where appropriate.
- [ ] **E25.4** Geometric fitting: a silhouette is drawn, and the body fits itself to it.
- [ ] **E25.5** Inverse kinematics and inverse dynamics: pull a hand to a glass, and shoulder, back, balance and feet go along.
- [ ] **E25.6** Inverse lighting, inverse material fitting.
- [ ] **E25.7** Lock values, say what matters most, and compare several answers.
- [ ] **E25.8** When a wish is impossible, it says why.

### E26 Phase 5: acting from an intention

Done when the eight examples of the order are played by one character and can each be changed by hand.

- [ ] **E26.1** Walk carefully across a slippery surface. Recover from losing balance.
- [ ] **E26.2** Reach for an object while maintaining eye contact. Attempt to catch a falling glass.
- [ ] **E26.3** Carry a heavy box while becoming fatigued. Sit down with visible exhaustion.
- [ ] **E26.4** Enter a room cautiously. React to an unexpected sound.
- [ ] **E26.5** An intention becomes a plan that can be edited: contacts, gaze, body and curves, from motion planning, constraint solving and procedural animation.
- [ ] **E26.6** Physical simulation, reusable motion libraries, behaviour systems and user-authored animation work together in it.
- [ ] **E26.7** Sliders for confidence, hesitation, urgency, energy, physical effort and emotional intensity.
- [ ] **E26.8** Sliders for movement precision, reaction delay, personality and exaggeration.
- [ ] **E26.9** It works without the internet and gives the same result again.

### E27 Phase 5: shaping movement in space and time

Done when the arc of a jump is pulled higher with the mouse, and the feet still land where they should.

- [ ] **E27.1** Grab a character's motion trajectory, bend the path of a hand through space, sculpt the arc of a jump.
- [ ] **E27.2** Draw the desired path of an action. Adjust momentum interactively.
- [ ] **E27.3** Modify the timing of individual body parts, paint movement intensity across a timeline.
- [ ] **E27.4** Change a future pose while preserving earlier contacts. Define regions where movement must remain unchanged.
- [ ] **E27.5** Edit multiple animation frames simultaneously, apply gradual timing changes across selected regions. Temporal falloff.
- [ ] **E27.6** Motion trajectory optimisation, spacetime constraints, contact preservation.
- [ ] **E27.7** Pose interpolation, motion warping, trajectory smoothing, retiming, inertial transitions.
- [ ] **E27.8** See past, present and future poses at once.

### E28 Phase 5: physics that follows a director

Done when a thrown coin lands in the chosen cup, and the help it got is shown.

- [ ] **E28.1** A falling object must land inside a selected area. An explosion should avoid damaging selected objects.
- [ ] **E28.2** A character must reach a position at a particular time.
- [ ] **E28.3** A cloth garment should preserve a desired silhouette. A particle effect should form a particular shape.
- [ ] **E28.4** Choose strict physical behaviour, physically plausible artistic control or fully stylised behaviour.
- [ ] **E28.5** Every false force and broken rule is shown.

### E29 Phase 5: help with the camera

Done when three good camera answers are offered for one scene, each with its reason.

- [ ] **E29.1** Automatic subject framing, composition analysis, rule-of-thirds guides, headroom control.
- [ ] **E29.2** Eye-line matching, screen direction preservation, continuity checking, lighting continuity.
- [ ] **E29.3** Character visibility, subject tracking, automatic focus tracking, camera collision avoidance.
- [ ] **E29.4** Camera path optimisation, shot duration analysis.
- [ ] **E29.5** Follow the character while preserving facial visibility. Keep both characters visible during dialogue.
- [ ] **E29.6** Reveal the environment gradually. Emphasise the character's emotional reaction. Maintain focus on the object being manipulated.
- [ ] **E29.7** Several cameras to choose from, with reasons, and important choices can be locked.

### E30 Phase 5: one score for the whole film

Done when the moment a glass is picked up is moved, and sound, camera and light move with it.

- [ ] **E30.1** Moments with names: character enters, door opens, character notices object, emotional reaction, glass is picked up, camera changes, character sits.
- [ ] **E30.2** Absolute timing, relative timing, event-based timing, contact-based timing.
- [ ] **E30.3** Audio synchronisation.
- [ ] **E30.4** Minimum and maximum duration constraints, adjustable pacing.
- [ ] **E30.5** Shot-level timing, character-specific timing.
- [ ] **E30.6** Conflicts are shown, and locked moments stay.

### E31 Phase 5: why did this happen

Done when somebody clicks a foot that slides and is shown the line of code behind it.

- [~] **E31.1** Execution recording, deterministic replay, variable history. `eid record`, `playback` and `trace` for programs.
- [ ] **E31.2** State snapshots, simulation checkpoints: go on from the nearest good moment after a change.
- [ ] **E31.3** Frame-by-frame inspection, animation history, event history.
- [ ] **E31.4** Object creation history, modification history, dependency tracing.
- [ ] **E31.5** Why did this foot slide? Why did the hand miss the glass? Why did the character accelerate?
- [ ] **E31.6** Why is this object invisible? Which code created this geometry? Which material caused this rendering artefact?
- [ ] **E31.7** Which dependency invalidated this simulation? Why did this frame take longer to render?

### E32 Phase 5: several versions at once

Done when the character of version A moves like B in the light of C, seen by the camera of D.

- [ ] **E32.1** Branches for character designs, facial appearances, animations, materials, lighting setups, camera movements, environments and entire cinematic sequences.
- [ ] **E32.2** Versions side by side, playing together.
- [ ] **E32.3** Take single things from each version into one, and clear messages when they do not fit.
- [ ] **E32.4** Versions share files instead of copying them.

### E33 Phase 5: learning from an example

Done when somebody builds three windows by hand, and gets a window maker with five sliders.

- [ ] **E33.1** Operation recording.
- [ ] **E33.2** Parameter extraction, pattern recognition, geometric relationship detection.
- [ ] **E33.3** Reusable function generation, editable procedural templates: the result is code that people can read.
- [ ] **E33.4** Explicit user approval of inferred rules.

### E34 Phase 5: optional help that thinks

Done when everything works without it, without the internet, and nothing leaves the computer unasked.

- [~] **E34.1** Explaining compiler errors. Many messages name the repair already.
- [ ] **E34.2** Generating editable EIDOLON code, creating procedural geometry.
- [ ] **E34.3** Suggesting animation corrections, detecting rigging problems, identifying mesh defects.
- [ ] **E34.4** Estimating camera movement, assisting material creation.
- [ ] **E34.5** Organising assets, explaining performance bottlenecks.
- [ ] **E34.6** Generating alternative creative solutions.
- [ ] **E34.7** It asks before anything private is sent, and the rights of every model are checked.

### E35 Phase 6: tools made by users

Done when a user builds a tool for Panstudio in EIDOLON, and a stranger's tool cannot do harm.

- [~] **E35.1** Own editor panels, parameter inspectors, buttons, sliders, colour pickers.
- [ ] **E35.2** Own transform handles, viewport overlays, brushes.
- [ ] **E35.3** Own modifiers, animation controllers, mathematical operators, procedural generators.
- [ ] **E35.4** Own material nodes, geometry nodes, importers, exporters.
- [ ] **E35.5** Own project templates, keyboard shortcuts, automation scripts.
- [ ] **E35.6** Custom editor extensions have a documented way in, with versions, permissions and limits.

### E36 Phase 6: working together

Done when two people change one film at the same time, one of them without the internet for an hour.

- [ ] **E36.1** Shared project editing, offline editing, synchronisation after reconnecting.
- [ ] **E36.2** Object-level change tracking, source-level change tracking, scene versioning.
- [ ] **E36.3** Conflict detection, selective merging, asset locking where necessary.
- [ ] **E36.4** Review annotations, shot review, shared animation previews.
- [ ] **E36.5** Role-based permissions.

### E37 Phase 6: files in and out

Done when a character goes to another program and back and stays the same, or the loss is named.

- [~] **E37.1** glTF and GLB with bones, materials, movement and size. See T2.
- [ ] **E37.2** USD, OBJ, PLY, STL, Alembic.
- [ ] **E37.3** BVH, VRM, motion capture data.
- [~] **E37.4** PNG, OpenEXR, image sequences, audio formats, video formats. Films write them.
- [ ] **E37.5** SVG, vector animation, OpenRaster, layered artwork.
- [ ] **E37.6** A clear message about everything that was lost on the way.

### E38 Phase 7: a fast engine below it all

Done when a film with 10,000 things answers a change in 100 ms.

- [ ] **E38.1** One way from the code through the syntax tree, the checks and the scene graph to the picture, with documented connections.
- [~] **E38.2** Incremental compilation, selective reevaluation, dependency-based invalidation.
- [ ] **E38.3** Asynchronous execution, parallel execution, parallel evaluation, cancellation, non-blocking interface updates.
- [~] **E38.4** SIMD optimisation, GPU acceleration, compute shaders. In the language and the renderer.
- [ ] **E38.5** Memory arenas, reusable buffers, resource budgeting.
- [ ] **E38.6** Geometry caching, material caching, shader caching, simulation caching.
- [ ] **E38.7** Production optimisation: adaptive preview quality, progressive rendering, level of detail, background asset loading.

### E39 Phase 7: seeing what costs time

Done when the slowest thing of a scene is found with two clicks.

- [ ] **E39.1** CPU usage, GPU usage, memory consumption, VRAM consumption while working.
- [ ] **E39.2** Compilation latency, geometry evaluation, animation evaluation, simulation processing.
- [ ] **E39.3** Shader execution, frame rendering, asset loading, cache effectiveness.
- [ ] **E39.4** Click an expensive thing and see why it is expensive, with a way out.
- [ ] **E39.5** A budget for the quick view that puts people in front and what the camera looks at first. The film itself stays exact.

### E40 Phase 7: measured against others

Done when the numbers stand in a table with the computer they were measured on, also where EIDOLON is slower.

- [ ] **E40.1** Application startup time, project loading time, project file size, memory consumption.
- [ ] **E40.2** Geometry editing latency, material editing latency, animation playback performance.
- [ ] **E40.3** Character creation time, rigging time, animation authoring time.
- [ ] **E40.4** Simulation speed, rendering time.
- [ ] **E40.5** Number of operations required. Time required to revise an existing scene, to create multiple variations, to automate repetitive work, to identify and correct problems.
- [ ] **E40.6** Responsive 60 fps interaction on defined reference scenes. Efficient handling of thousands of instances.
- [ ] **E40.7** Simple parameter edits visible within 50 ms. Small incremental code changes visible within 100 ms.
- [ ] **E40.8** No interface freezes during background rendering. Immediate cancellation of cancellable background work.
- [ ] **E40.9** Planted foot drift below 5 mm. Stable animation at 24, 30 and 60 fps output.
- [ ] **E40.10** Deterministic procedural generation. Consistent headless and Panstudio (Studio) rendering.
- [ ] **E40.11** Everything in the handbook of Blender has an answer here. A table says for each part: as good, better, or still missing.

### E41 Phase 7: tests for everything

Done when each box above that is ticked has its test, and all run in one command.

- [~] **E41.1** Compiler correctness, cross-platform compatibility, memory consumption, frame processing time.
- [ ] **E41.2** Bidirectional editing: code changes update the viewport, and viewport changes update editable source definitions.
- [ ] **E41.3** Source preservation: source formatting and comments survive visual editing. Procedural functions survive interactive manipulation.
- [ ] **E41.4** Undo and redo restore both code and visual state. External editor changes are detected without losing work.
- [ ] **E41.5** Saving and reopening reproduces the same scene. Asset persistence, project recovery.
- [ ] **E41.6** Native EIDOLON code creates visible geometry. Procedural geometry, topology consistency.
- [ ] **E41.7** Timeline playback matches headless execution. Animation keyframes correspond to source definitions.
- [ ] **E41.8** Visual and command-line renders agree within tolerance. 2D and 3D characters coexist correctly.
- [ ] **E41.9** Large projects remain responsive, memory usage remains bounded, rendering can be cancelled safely.
- [ ] **E41.10** Character deformation is visible and anatomically coherent. Character generation, skeletal deformation, bone length preservation, joint-limit violations.
- [ ] **E41.11** Foot sliding, ground penetration, balance recovery, hand-object separation.
- [ ] **E41.12** Facial identity consistency, clothing penetration.
- [ ] **E41.13** Animation discontinuities, incorrect acceleration, temporal consistency, intentional animation holds.
- [ ] **E41.14** Material correctness, rendering stability.
- [ ] **E41.15** Extension permissions.
- [ ] **E41.16** Reference renders, difference images, diagnostic overlays, geometry measurements, motion graphs.
- [ ] **E41.17** Automated regression tests, performance reports, regression reports, playable demonstration videos.

### E42 Phase 7: everything may be sold

Done when a lawyer finds one page with every open question.

- [~] **E42.1** For every foreign part: source, author, version, licence, attribution, modifications. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- [~] **E42.2** Commercial permissions, redistribution permissions, patent considerations, model and dataset provenance.
- [ ] **E42.3** Own look, icons, brushes, templates, characters and demonstration assets.
- [ ] **E42.4** Fonts, codecs, binaries and what the parts themselves bring along.
- [ ] **E42.5** A release list with trademark, design, copyright, privacy and patent questions for the United States and the European Union.

### E43 Phase 7: the demonstration

Done when the film of 15 seconds is made from an empty project in Panstudio, closed, rendered again without it, and both are alike.

- [ ] **E43.1** An empty project: the character in code, in the live picture, changed by hand, with the change in the code.
- [ ] **E43.2** Face and body sculpted, clothes and hair made, skeleton made, animated in code, changed on the timeline and in space and time.
- [ ] **E43.3** A second character, drawn, moves together with the first.
- [ ] **E43.4** A world by rule, physics, light for a film, several cameras, versions compared, one mistake found with the question why.
- [ ] **E43.5** Walking, stopping, turning, emotional reaction, picking up a glass, sitting, standing, running, stumbling, recovering balance.
- [ ] **E43.6** In photorealistic 3D, stylised cinematic 3D, anime, traditional 2D, western cartoon, manga, comic book.
- [ ] **E43.7** In chibi, pixel art, watercolour, pencil illustration, cel-shaded 3D, hybrid 2D and 3D.
- [ ] **E43.8** Handed over: the working Panstudio application with its functional code editor and visual viewport, integrated compiler and runtime improvements.
- [ ] **E43.9** Handed over: complete example projects, native language documentation, interactive tutorials, performance benchmarks, playable cinematic demonstrations, commercial dependency and provenance records.

### E44 Always, in every phase

Done never. These are looked at again with each new part, before it is called done.

- [~] **E44.1** Before every part: inspect the latest GitHub version, read existing architecture and documentation, inspect all previous implementations, inspect the existing development roadmap.
- [~] **E44.2** Before every part: review existing compiler and runtime capabilities, the existing Studio implementation, human.eid and all character systems, the renderer, animation and physics engines.
- [ ] **E44.3** Identify incomplete, disconnected and duplicated systems. Establish measurable performance and visual baselines.
- [ ] **E44.4** Everything supported is programmable. Creative operations remain editable. Visual changes remain traceable.
- [ ] **E44.5** Procedural generation remains reproducible. Artistic decisions remain under user control.
- [ ] **E44.6** Expensive operations remain measurable. Every performance claim requires evidence.
- [ ] **E44.7** Core production functionality works offline. Every major feature produces a visible result.
- [ ] **E44.8** No button without a function, no picture that only pretends, no example that works by itself only.

### E45 Pictures: what exists already is used and told truthfully

Done when a picture from a film keeps its bright light and its see-through edges on the whole way to the finished file.

- [ ] **E45.1** Check the latest shared revision and active worktrees before editing.
- [ ] **E45.2** Work in an isolated branch.
- [ ] **E45.3** Preserve the existing film tools, language, scene model, asset system and concurrent work.
- [ ] **E45.4** Studio grading already exposes contrast, saturation, warmth, vignette and grain. Trace the finishing defaults and preserve explicit zero values.
- [ ] **E45.5** Studio stills and plates expose pre-display scene radiance. The current plate writer sets alpha to one. Add real foreground coverage before using that channel for cutouts.
- [ ] **E45.6** The timeline export documentation describes an EXR path that linearises an 8-bit composite. Trace the full path and preserve floating-point inputs through compositing and export.
- [ ] **E45.7** Label legacy behaviour accurately.
- [ ] **E45.8** The current scopes measure encoded PNG luma. Keep that view and add separate scene-linear and display diagnostics.

### E46 Pictures: a document in which everything can be taken back

Done when a picture with twelve edits is opened again next week, one edit in the middle is changed, and the original file is still the same, byte for byte.

- [x] **E46.1** Keep originals immutable. Done 2027-01-02.
- [ ] **E46.2** Store versioned operations, linked assets, editable masks and sparse brush strokes.
- [ ] **E46.3** Save large pixel data in referenced, content-addressed tiles.
- [ ] **E46.4** Give each operation a stable identity, input dependencies, parameters, working colour space, coordinate system, optional mask and time range.
- [~] **E46.5** Allow reordering, grouping, bypassing, duplicating, freezing and revising edits.
- [ ] **E46.6** Support pixel, vector, text, adjustment, fill, linked document, live render, material and procedural layers.
- [ ] **E46.7** Include groups, clipping, channel masks, layer styles, transform origins, lockable properties and reusable templates.
- [x] **E46.8** Implement opacity, blend ranges and blend modes including normal, multiply, screen, overlay, soft light, difference, luminosity and colour. Done 2027-01-02.
- [x] **E46.9** Document the blend space for each operation. Done 2027-01-02.
- [x] **E46.10** Test transparency and group isolation. Done 2027-01-02.
- [ ] **E46.11** Let the layer stack and node graph edit the same document.
- [ ] **E46.12** Represent operations that cannot be shown in a simple stack as expandable graph groups.
- [ ] **E46.13** Preserve arbitrary handwritten functions.
- [~] **E46.14** Provide snapshots, virtual copies, a split before-and-after view and history branches.
- [ ] **E46.15** Show which edits two versions share.

### E47 Pictures: RAW files and colour

Done when a RAW file is developed, looks the same on a calibrated screen and in print, and nothing that was brighter than white is lost on the way.

- [ ] **E47.1** Implement sensor black and white levels, bad-pixel correction, demosaicing, white balance, tint, camera profiles, chromatic aberration, lens distortion, vignetting and highlight reconstruction.
- [ ] **E47.2** Report supported cameras and distinguish estimated detail from recorded detail.
- [~] **E47.3** Provide exposure in stops, per-channel curves, black and white points, shadows, highlights, local contrast, texture, clarity, haze control, vibrance, HSL ranges, colour wheels, split toning, monochrome mixing and editable lookup tables.
- [x] **E47.4** Implement a floating-point working pipeline. Done 2027-01-02.
- [x] **E47.5** Preserve scene radiance above one. Done 2027-01-02.
- [ ] **E47.6** Track input profiles, working primaries, transfer functions and the output transform.
- [ ] **E47.7** Handle photographic RAW, display-referred images, linear renders and non-colour data separately.
- [x] **E47.8** Composite in linear light by default. Done 2027-01-02.
- [ ] **E47.9** Use defined alpha conventions.
- [ ] **E47.10** Filter premultiplied colours and handle zero alpha safely.
- [x] **E47.11** Apply the intended display or print transform once. Done 2027-01-02.
- [~] **E47.12** Provide RGB histograms, waveform, vectorscope, false colour, clipping previews, sampled pixel values and gamut warnings.
- [ ] **E47.13** Support calibrated monitor previews, ICC soft proofing, paper and ink simulation and output sharpening.
- [ ] **E47.14** Support SDR and HDR delivery with explicit output profiles, tone mapping and metadata.
- [ ] **E47.15** Preserve an editable high-dynamic-range master.

### E48 Pictures: precise selections and masks

Done when hair in front of a bright window is cut out, and no light rim is left.

- [~] **E48.1** Support rectangular and elliptical regions, freehand and polygonal lassos, Bézier paths, magnetic edges, flood fill, channels, adjustable brushes and linear and radial gradients.
- [~] **E48.2** Build masks from hue, saturation, luminance, texture, depth, normals and object or material identity.
- [x] **E48.3** Combine them with union, intersection, subtraction and inversion. Done 2027-01-02.
- [x] **E48.4** Let artists sample the image before a chosen edit to prevent selection feedback. Done 2027-01-02.
- [~] **E48.5** Implement feathering, grow and shrink, guided edge refinement, spill suppression and foreground colour estimation.
- [ ] **E48.6** Include trimap-based matting for hair, fur, veils, glass and motion-softened boundaries.
- [ ] **E48.7** Offer optional assisted selections for subjects, skin, clothing, sky and backgrounds.
- [ ] **E48.8** Preserve manual corrections and expose uncertain areas.
- [ ] **E48.9** Provide fully manual alternatives.
- [x] **E48.10** Support linked masks that can drive several adjustments. Done 2027-01-02.
- [~] **E48.11** Show a mask alone, as an overlay or against black, white and checkerboard backgrounds.

### E49 Pictures: painting, repairing and reshaping

Done when a scratch across a face is gone, and the pores are still there.

- [ ] **E49.1** Implement pressure and tilt brushes with spacing, flow, opacity, falloff, stabilisation, texture, symmetry, blend behaviour and editable stroke paths.
- [~] **E49.2** Implement cloning with an aligned source, healing through texture transfer and local colour matching, gradient-domain blending, patch search, exemplar-based filling, dust removal and restoration of scratched images.
- [ ] **E49.3** Add local dodge and burn, multiscale wavelet retouching, texture-preserving colour correction and adjustable skin-tone uniformity.
- [ ] **E49.4** Keep pore detail, facial structure and deliberate asymmetry under artist control.
- [~] **E49.5** Add non-destructive crop, straightening, keystone correction, perspective matching, mesh warps, pin deformation and a brush-driven displacement field.
- [ ] **E49.6** Include protected regions and an editable deformation grid.
- [ ] **E49.7** Implement noise profiling, separate luminance and chroma reduction, edge-aware smoothing, sharpening, deconvolution with an explicit blur model, grain matching and selective blur.
- [ ] **E49.8** Support repair-source overlays and a difference view.
- [ ] **E49.9** Label synthesised or inferred image regions and preserve the original source.

### E50 Pictures: graphic design and putting photographs together

Done when a poster with a cut-out person looks as if the person had stood there.

- [ ] **E50.1** Provide multiple canvases, guides, grids, snapping, alignment, distribution, reusable components and linked variants for posters, thumbnails, covers, contact sheets and film titles.
- [~] **E50.2** Add editable typography with shaping, kerning, tracking, leading, text on paths, paragraph styles, font fallback and vector outlines.
- [ ] **E50.3** Check font embedding and redistribution rights separately.
- [~] **E50.4** Support vector shapes, editable paths, boolean operations, gradients, patterns, fills, strokes, shadows, inner lighting, bevels and displacement maps.
- [ ] **E50.5** Match inserted subjects to a background through perspective, focal length, horizon, contact shadows, lighting direction, colour, grain and depth of field.
- [ ] **E50.6** Provide perspective and cylindrical projections, editable panorama seams and non-destructive cropping.
- [ ] **E50.7** Keep alignment transforms inspectable.

### E51 Pictures: computational photography and taking pictures

Done when nine pictures with different exposure and focus become one.

- [ ] **E51.1** Combine exposure brackets with alignment, deghosting, radiance recovery and tone mapping.
- [ ] **E51.2** Offer exposure fusion as a separate output.
- [ ] **E51.3** Implement focus stacking with registration, local sharpness estimates, multiscale blending and editable source masks.
- [ ] **E51.4** Account for focus breathing.
- [ ] **E51.5** Support panoramas with feature correspondence, robust alignment, lens models, exposure compensation, seam optimisation and multiband blending.
- [ ] **E51.6** Add aligned burst denoising, median removal of moving distractions, long-exposure simulation and optional multiframe resolution enhancement.
- [ ] **E51.7** Show failures near motion and occlusion.
- [ ] **E51.8** Offer a local library with ratings, flags, keywords, metadata search, lens and camera filters, duplicate detection, sidecars, synchronised edits and offline proxies.
- [ ] **E51.9** Add watched folders and optional tethered capture for supported devices.
- [ ] **E51.10** Support live framing overlays, focus checks, automatic naming and applying the previous shot's settings.
- [ ] **E51.11** Provide reusable exports for web, print, film, transparent assets, texture sets and image sequences.
- [ ] **E51.12** Let users choose size, colour profile, bit depth, metadata, sharpening, naming and destination for each.

### E52 Pictures: edits that live on characters and moving scenes

Done when a jacket gets another colour once, and keeps it through a turn, behind a pillar and from a second camera.

- [ ] **E52.1** An edit that lives on: image or screen. For example: vignette, title or border. Stays in the frame.
- [ ] **E52.2** An edit that lives on: tracked photographic region. For example: repair on imported footage. Follows a tracked plane or deforming region, with confidence and manual keyframes.
- [ ] **E52.3** An edit that lives on: 2D layer or stroke. For example: recolour a drawn sleeve. Follows its layer, deformation mesh or drawing replacement map.
- [ ] **E52.4** An edit that lives on: object or material. For example: change a jacket's colour. Uses persistent identity and per-pixel coverage across shots.
- [ ] **E52.5** An edit that lives on: mesh surface. For example: paint a small costume repair. Uses UVs or triangle coordinates on a stable rest mesh and follows skinning.
- [ ] **E52.6** An edit that lives on: world space. For example: local fog or light effect. Remains anchored in the environment as cameras move.
- [ ] **E52.7** Render coverage-aware selections for overlapping objects, fine hair, transparent edges, motion blur and defocus.
- [ ] **E52.8** Export optional depth, normals, position, UV, motion vectors, albedo, direct light, indirect light, specular, emission and shadow passes with documented units and spaces.
- [ ] **E52.9** Grade the visible pixels for one shot.
- [ ] **E52.10** Change a material or texture and rerender so reflections, shadows and other views respond.
- [ ] **E52.11** Animate the change over a chosen interval with editable curves.
- [ ] **E52.12** Preview the difference.
- [ ] **E52.13** Flag topology changes, missing correspondence and ambiguous material instances.
- [ ] **E52.14** Offer rebinding or a frozen copy.
- [ ] **E52.15** For a flat photograph, mark any estimated depth or lighting and allow manual correction.

### E53 Pictures: every operation as code

Done when all four scenarios run from the code, from the window and from the command line, with the same picture.

- [x] **E53.1** Use the real EIDOLON grammar. Done 2027-01-02.
- [x] **E53.2** Load a portrait with its embedded profile. Done 2027-01-02.
- [x] **E53.3** Create a face mask using a painted region intersected with a colour range. Done 2027-01-02.
- [x] **E53.4** Add 0.4 stops locally. Done 2027-01-02.
- [x] **E53.5** Export a full-size master and an sRGB preview. Done 2027-01-02.
- [ ] **E53.6** Select a jacket by actor instance and material.
- [ ] **E53.7** Adjust hue while preserving texture.
- [ ] **E53.8** Apply a surface repair.
- [ ] **E53.9** Scrub the shot and switch cameras.
- [ ] **E53.10** Create a reusable treatment from the edit stack.
- [ ] **E53.11** Expose warmth, contrast and grain as parameters.
- [ ] **E53.12** Apply it to a folder of photos, a texture preview and a film sequence.
- [x] **E53.13** Select one pixel. Done 2027-01-02.
- [x] **E53.14** Trace its source file or render samples, mask coverage and value before and after each operation. Done 2027-01-02.
- [x] **E53.15** Jump to the responsible source expression. Done 2027-01-02.
- [x] **E53.16** Selecting a layer highlights its source. Done 2027-01-02.
- [x] **E53.17** Editing a literal updates the viewport. Done 2027-01-02.
- [ ] **E53.18** A brush stroke creates an editable stroke asset referenced from source.
- [ ] **E53.19** When a parameter is computed, expose its inputs or add a named override.
- [ ] **E53.20** Preserve comments, functions and loops.
- [ ] **E53.21** Provide a split workspace with a central image, filmstrip, layers, mask preview, curves, scopes, source editor and optional timeline.
- [ ] **E53.22** Keep keyboard shortcuts, pen controls, zoom to actual pixels, full-resolution crops and a distraction-free canvas available.

### E54 Pictures: large projects, private pictures, and what may be sold

Done when a photograph of 50 million points answers to the brush at once, and no place of taking leaves the house unasked.

- [~] **E54.1** Use tiled evaluation, image pyramids, bounded caches, background decoding, GPU acceleration where measured, a deterministic CPU reference and explicit task cancellation.
- [ ] **E54.2** Account for filter borders, global statistics and temporal dependencies when invalidating tiles.
- [x] **E54.3** Recompute affected regions on local brush edits. Done 2027-01-02.
- [x] **E54.4** Test across tile boundaries and compare preview crops with the final export at matching scale. Done 2027-01-02.
- [x] **E54.5** Keep imported media local by default. Done 2027-01-02.
- [~] **E54.6** Offer a metadata preview and removal of GPS, embedded thumbnails and identifying camera details on export.
- [x] **E54.7** Make external processing opt-in. Done 2027-01-02.
- [ ] **E54.8** Implement original controls, presets, icons, brushes and code.
- [ ] **E54.9** Check commercial use, redistribution and attribution separately for codecs, RAW decoders, profiles, fonts, libraries, weights, datasets and samples.
- [ ] **E54.10** Record versions, sources and licence evidence.
- [ ] **E54.11** Review relevant patents before release.

### E55 Pictures: built in stages, each one proven

Done when the four finished projects open, can be changed, and come out the same from the command line.

- [~] **E55.1** First working release.
- [x] **E55.2** Load a tagged image and a linear render. Done 2027-01-02.
- [~] **E55.3** Implement crop, exposure, curves, brush masks, adjustment layers, source editing, undo, save, reopen and headless export.
- [ ] **E55.4** Demonstrate matching results from Studio and code.
- [x] **E55.5** Preserve HDR precision before building additional effects. Done 2027-01-02.
- [ ] **E55.6** Second release.
- [ ] **E55.7** Add RAW development, selection refinement, healing, colour management, graphic design, batch processing and print output.
- [ ] **E55.8** Third release.
- [ ] **E55.9** Add surface-bound edits, tracking, render passes, computational photography, capture tools and cross-shot controls.
- [x] **E55.10** Send a synthetic float ramp containing 0.18, 1, 2 and 8 through a neutral composite, save and reload. Done 2027-01-02.
- [x] **E55.11** Report measured error and verify that the bright samples remain distinct. Done 2027-01-02.
- [x] **E55.12** A one-stop exposure increase should double scene-linear RGB before display mapping. Done 2027-01-02.
- [~] **E55.13** Compare tiled and untiled filters, CPU and GPU results, and Studio and CLI renders against declared tolerances.
- [~] **E55.14** Test antialiased edges over black and white, zero alpha and partial transparency.
- [x] **E55.15** Verify that the original file stays byte-identical. Done 2027-01-02.
- [ ] **E55.16** Test edit history, undo, branch comparison, missing inputs, cancellation, save and reopen.
- [x] **E55.17** Check exported profile tags, pixel dimensions and metadata removal. Done 2027-01-02.
- [ ] **E55.18** Recolour only one of two actors sharing a material.
- [ ] **E55.19** Turn the actor, pass behind a prop, switch cameras and test the result at 24, 30 and 60 fps.
- [ ] **E55.20** Measure spill outside the target, mask stability and surface drift against a reference render.
- [ ] **E55.21** Include a 2D sleeve and an imported clip.
- [ ] **E55.22** Measure brush latency, zoom latency, peak memory, GPU memory, cache reuse and export time on a documented large photograph and a 4K sequence.
- [ ] **E55.23** Deliver an editable portrait project, a product composite, an original 2D poster and a 15-second character edit, each with a before-and-after view, runnable native source, exact CLI reproduction instructions and test results.
- [ ] **E55.24** Report unsupported formats and visible failures.
- [ ] **E55.25** Demonstrate each feature in the actual EIDOLON pipeline before marking it complete.

### E56 Light, darkness and land

Done when a mountain valley is shaped with the brush, lit at night by the moon and one lantern, and every stroke and every light can still be changed.

- [x] **E56.1** Light sources by hand: lamp, soft light, spotlight, sun and sky, moon, candle and things that glow. Moved, aimed and sized in the picture. Done 2027-01-02.
- [x] **E56.2** Light in the words of a photographer: colour, warmth in kelvin, brightness in stops, soft or hard edge. Done 2027-01-02.
- [x] **E56.3** More than 24 lights in one scene. Done 2027-01-02.
- [~] **E56.4** One light alone, or all but one, to see what each of them does. Light that falls only on chosen things.
- [x] **E56.5** Darkness: twilight, and night with moon, stars and Milky Way. Done 2027-01-02.
- [x] **E56.6** Darkness in one place: black flags that take light away and are not seen, and balls of darkness in which light dies. Done 2027-01-02.
- [x] **E56.7** Fog and smoke in one place, with its own colour and thickness. Done 2027-01-02.
- [x] **E56.8** Land shaped with a brush: raise, dig, smooth, level, roughen. Each stroke stays in the code and can be changed or taken away later. Done 2027-01-02.
- [x] **E56.9** Land by rule: hills, ridges, valleys, terraces, and rain that washes the land out. Done 2027-01-02.
- [~] **E56.10** Soil, grass, rock, sand and snow come by height, slope and wetness, and can be painted by hand.
- [~] **E56.11** Things stand on the land by themselves, and go along when the land under them changes.
- [ ] **E56.12** Grass, stones and trees spread over the land by rule, with single ones changed by hand.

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
- [ ] **C2.13** A list that grows keeps memory of its own. Today it grows with the whole world: a list of numbers is full at 978,560, and 100,000 numbers take 57 MB. The branch `claude/lists-own-memory` held 5 million in 152 MB and 100,000 in 20 MB, without structs. Keep the words of `src/lists.js` and put that memory under them, and give `pop`. `test/lists.js` and the branch's `test/growing-lists.js` must both pass.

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
- [ ] **C3.12** `--capture 200:` with `--bench 200` says that there is no picture 200. Today it saves nothing and is silent.
- [ ] **C3.13** `build-studio` finishes with an older `glslc`. Today it stops at the round hair, which an RTX 3080 cannot use anyway.

### C4 The low-level add-on

Done when a program holds 8 GiB, a wrong address stops with a message, and ordinary files did not change. The plan is in `docs/LOW-LEVEL-PLAN.md`.

- [ ] **C4.1** Memory beyond 2 GiB with 64-bit WebAssembly. Node 24 takes it already, so this comes first.
- [ ] **C4.2** Calling Windows and C with numbers. A first experiment works on the branch `low-level-mode`.
- [ ] **C4.3** Calling them with text and lists.
- [ ] **C4.4** Numbers of every size and exact layouts.
- [ ] **C4.5** Your own memory: asked for, given back, every use checked.
- [ ] **C4.6** Straight to machine code.
- [ ] **C4.7** Several processor cores.
- [ ] **C4.8** The sea waves written in EIDOLON, as fast as today and equal to the last bit.
- [ ] **C4.9** Permission in plain words, before a stranger's program runs.
- [ ] **C4.10** Ordinary files stay the same: same programs, same size, same speed.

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

- [~] **T3.1** Simple editor in the browser. Panstudio takes its place, see E1.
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

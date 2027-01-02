# What the owner ordered for characters

Both orders in the owner's own words, from 2 January 2027. They are the goal. What is done, half done and
not begun stands in [CHARACTERS.md](CHARACTERS.md), and nothing counts as done because a program exists for it:
it has to be seen on a character that EIDOLON itself has drawn and moved.

## First order: human identity

Perform a comprehensive overhaul of EIDOLON's human identity,
facial reconstruction, body reconstruction and digital human
replacement systems.

The objective is to allow a creator to reproduce an authorised
person's appearance from photographs, video, measurements or
3D scans and apply that identity to a fully animated EIDOLON
character while preserving realistic anatomy, movement,
expressions and cinematic rendering quality.

Inspect the latest GitHub version before modifying anything.
Other Claude Code and Codex sessions are working simultaneously.
Respect their changes, use an isolated worktree and follow the
repository's coordination and change-recording rules.

Read the existing implementations, especially:

- human.eid
- tools/fit_face.py
- tools/film_person.py
- tools/film_actor.py
- film/src/HumanRig.cs
- docs/PEOPLE.md
- docs/HUMAN_LIKENESS.md, where available

Search the internet for current primary research, official
documentation and commercially compatible implementations.

Investigate Google GNM Head Prediction, GNM Body, NAVER Anny,
FLAME 2023 Open, multi-view stereo reconstruction, non-rigid
registration, deformation transfer, inverse rendering and
physically based facial capture.

Evaluate these technologies independently before adopting them.

PRIORITY 1 — HUMAN IDENTITY SYSTEM

Create a persistent, reusable digital human identity system
that separates physical appearance from animation performance.

Support independent replacement of:

- Face and skull
- Body and skeletal proportions
- Skin and complexion
- Eyes and eyelids
- Hair, eyebrows and facial hair
- Teeth, gums and tongue
- Hands, fingers and feet
- Clothing and accessories
- Age-related characteristics
- Facial and anatomical asymmetry

Allow an existing animated character to receive a completely
different identity without rebuilding its choreography.

PRIORITY 2 — FACIAL RECONSTRUCTION

Implement reconstruction from:

- A single photograph
- Multiple photographs
- Front, side and three-quarter views
- Monocular video
- Calibrated multi-camera capture
- Existing 3D meshes and scans

Implement shared three-dimensional identity estimation across
multiple views, with independent camera, pose, illumination and
expression estimation for each observation.

Reconstruct facial depth, skull volume, jaw structure,
cheekbones, nose projection, orbital cavities, lips, ears,
chin, forehead and individual facial proportions.

Correct the existing facial fitter's depth limitations.

Support perspective calibration, lens distortion correction,
confidence-weighted landmarks, silhouette matching, anatomical
constraints and iterative geometry refinement.

Preserve natural asymmetry.

Estimate uncertainty in unseen regions and distinguish measured
geometry from inferred geometry.

PRIORITY 3 — FULL-BODY RECONSTRUCTION

Implement anatomically constrained body reconstruction from
photographs, silhouettes, measurements and scans.

Support:

- Height and skeletal proportions
- Shoulder and hip width
- Limb lengths
- Torso proportions
- Muscle distribution
- Body fat distribution
- Hand and foot dimensions
- Spinal curvature
- Resting posture
- Individual anatomical asymmetry

Separate skeletal structure from soft-tissue volume.

Recalculate joints, bind poses, skinning weights, collision
geometry, centre of mass and body-dependent biomechanics
when proportions change.

Automatically adapt clothing, footwear and accessories.

PRIORITY 4 — IDENTITY TRANSFER

Implement geometry registration and deformation transfer
between arbitrary human meshes and EIDOLON's native topology.

Support landmark registration, non-rigid ICP, surface
correspondence, barycentric mapping, deformation gradients,
weight transfer and topology-preserving fitting.

Preserve:

- Skeletal animation
- Facial expression controls
- UV coordinates
- Material assignments
- Muscle deformation
- Hand contacts
- Foot contacts
- Hair attachment points
- Clothing behaviour

Eliminate visible neck seams, mismatched facial proportions,
eyeball displacement and deformation discontinuities.

Ensure character appearance settings propagate through the
actual animated actor creation pipeline.

Remove fragile assumptions about fixed joint indices and
resolve skeleton correspondence using joint semantics,
hierarchy and rest poses.

PRIORITY 5 — PHOTOREALISTIC SKIN AND APPEARANCE

Implement physically based skin reconstruction and rendering.

Include:

- Intrinsic skin colour reconstruction
- Illumination removal
- Spatially varying roughness
- Subsurface scattering
- Melanin and haemoglobin variation
- Pores and microgeometry
- Fine wrinkles and expression-dependent wrinkles
- Skin displacement
- Oil and moisture variation
- Peach fuzz
- Scars, freckles and individual imperfections
- Skin stretching and compression

Investigate polarised photography and inverse rendering
techniques for separating diffuse colour, specular reflections
and fine surface geometry.

Ensure reconstructed skin responds correctly to new lighting,
camera angles and environments.

PRIORITY 6 — FACIAL PERFORMANCE

Create an identity-independent facial animation system.

Support anatomically meaningful facial action units,
expression blendshapes, jaw articulation, lip deformation,
cheek movement, eyelid contact, eye convergence, blinking,
saccades, emotional expressions and speech articulation.

Transfer expressions between different identities while
preserving each person's characteristic facial structure.

Support the capture of an individual's smile, blink, resting
expression and characteristic facial movements.

Prevent exaggerated deformation, detached lips, floating
teeth, eye intersections and loss of identity during motion.

PRIORITY 7 — BODY AND PERFORMANCE RETARGETING

Adapt existing performances to characters with different
heights, weights, limb lengths and physical proportions.

Recalculate stride length, balance, reachability, momentum,
joint torque, ground contacts and object interactions.

Preserve acting intention and timing while respecting the
new character's physical limitations.

Ensure shorter characters can reach objects realistically,
taller characters sit correctly and heavier characters
demonstrate appropriate movement and inertia.

Integrate with EIDOLON's existing biomechanics, locomotion,
inverse kinematics and secondary motion systems.

PRIORITY 8 — CINEMATIC CHARACTER REPLACEMENT

Support replacing an actor inside an existing EIDOLON scene
while preserving camera movement, lighting, choreography,
environmental interaction and shot continuity.

Investigate replacement inside existing authorised footage
through camera tracking, depth reconstruction, performance
capture, occlusion handling, shadow reconstruction and
physically based compositing.

Maintain temporal consistency across frames.

Prevent identity drift, texture flickering, unstable geometry,
changing facial proportions and frame-dependent reconstruction.

PRIORITY 9 — ENGINE INTEGRATION

Design a clean native EIDOLON interface supporting operations
equivalent to:

- Create identity
- Import reference photographs
- Import reference video
- Import body measurements
- Reconstruct face
- Reconstruct body
- Replace face
- Replace body
- Apply identity
- Transfer performance
- Save and load identities
- Render character

Adapt the syntax to EIDOLON's actual language architecture.

Provide automatic and artist-controlled editing.

Allow creators to adjust individual facial and anatomical
features without destroying unrelated identity characteristics.

PRIORITY 10 — PERFORMANCE AND SCALABILITY

Separate expensive offline reconstruction from real-time
character evaluation.

Implement reusable identity assets, cached geometry,
compressed deformation data, parallel processing, SIMD,
GPU acceleration where supported, adaptive detail levels
and efficient memory management.

Support cinematic-quality foreground characters and scalable
background populations.

Maintain a consistent identity across every level of detail.

PRIORITY 11 — COMMERCIAL DISTRIBUTION

EIDOLON is intended for commercial distribution.

Verify the licence of every dependency, pretrained model,
checkpoint, dataset, texture, mesh and reference asset.

Investigate relevant patents and document unresolved exposure.

Exclude research-only, non-commercial, unlicensed and
incompatible components.

Prefer original implementations and independently verified
commercially compatible components.

Maintain source provenance, attribution, model versions,
licence records and authorised likeness permissions.

Keep private reference photographs and recordings outside
the public repository.

Do not upload personal reference data to external services
without explicit permission.

VALIDATION

Create automated and visual tests covering:

- Facial landmark accuracy
- Three-dimensional facial reconstruction accuracy
- Profile and silhouette agreement
- Identity preservation across camera angles
- Identity preservation during expressions
- Body measurement accuracy
- Anatomical plausibility
- Skeleton and skinning integrity
- Neck seam continuity
- Eye and eyelid alignment
- Clothing penetration
- Foot sliding below 5 mm during planted contact
- Hand-object separation
- Temporal consistency at 24, 30 and 60 fps
- Reconstruction time
- Animation processing time
- Memory consumption

Use held-out reference views and independently measured
geometry wherever available.

Do not report two-dimensional reprojection error as proof
of three-dimensional anatomical accuracy.

CINEMATIC DEMONSTRATION

Produce a complete 15-second cinematic demonstration using
the latest realistic human implementation.

Show a character walking, stopping, turning around, picking
up a glass, sitting, standing, running, stumbling and
recovering balance.

Render the identical performance four times:

1. Original realistic EIDOLON character.
2. Replacement face with the original body.
3. Replacement body with the original face.
4. Completely replaced face and body.

Use authorised references or original fictional identities.

Include cinematic close-ups, profile views, facial expressions,
full-body movement, detailed skin, realistic hair, clothing,
physical interaction and changing lighting.

Produce:

- Complete playable MP4 renders.
- Side-by-side comparison footage.
- High-resolution facial close-ups.
- Geometry and skeleton visualisations.
- Reconstruction accuracy reports.
- Performance benchmarks.
- Commercial licensing and provenance records.

Use EIDOLON's actual rendering and animation systems for
the demonstrations.

IMPLEMENTATION RULES

Work progressively, starting with the existing realistic
human and the connection between identity fitting and
visible animated characters.

Preserve working functionality.

Research, implement, compile, test, render, inspect and
correct each stage before advancing.

Avoid disconnected prototypes, placeholder implementations,
hardcoded demonstrations and artificial benchmark results.

Do not declare a feature complete merely because its
mathematical functions exist.

Every completed feature must demonstrate a measurable or
visible effect on an actual rendered character.

Continue improving the implementation until the results
are convincing, reproducible, technically validated and
suitable for integration into EIDOLON.

## Second order: every kind of character and every style

EXPANDED OBJECTIVE — UNIVERSAL CHARACTER SYSTEM

Extend all previously requested identity reconstruction,
character replacement, animation and cinematic systems to
support every major form of visual character representation.

EIDOLON must allow the same character identity and performance
to exist across multiple artistic styles and dimensions.

Support original characters, authorised reference material,
user-created illustrations and commercially compatible assets.

PRIORITY 12 — UNIVERSAL VISUAL STYLE SUPPORT

Implement support for:

- Photorealistic humans
- Realistic 3D animation
- Stylised 3D animation
- Traditional 2D animation
- Hand-drawn animation
- Japanese anime
- Manga
- Western cartoons
- Comic books
- Graphic novels
- Vector illustrations
- Digital paintings
- Watercolour animation
- Oil painting animation
- Charcoal and pencil animation
- Pixel art
- Chibi characters
- Caricatures
- Rubber-hose animation
- Paper cutout animation
- Clay-like animation
- Stop-motion aesthetics
- Low-poly characters
- Cel-shaded animation
- 2.5D animation
- Hybrid 2D and 3D animation
- Anthropomorphic characters
- Fantasy creatures
- Non-human characters
- Abstract and unconventional characters

Design an extensible architecture capable of supporting
additional artistic styles without rewriting the underlying
animation and identity systems.

PRIORITY 13 — UNIVERSAL IDENTITY REPRESENTATION

Separate every character into independently editable layers:

- Identity
- Anatomy
- Proportions
- Geometry
- Facial structure
- Artistic style
- Colour palette
- Linework
- Materials
- Clothing
- Hair
- Skeleton
- Personality
- Movement characteristics
- Facial expressions
- Performance
- Rendering technique

Allow each layer to be replaced independently.

Preserve recognisable identity when changing artistic style,
body proportions, dimensionality or rendering technique.

Implement a shared semantic character representation that
connects realistic anatomy with stylised artistic anatomy.

PRIORITY 14 — CHARACTER RECONSTRUCTION FROM DRAWINGS

Allow creators to provide:

- A single character illustration
- A hand-drawn sketch
- Front and side drawings
- Character turnaround sheets
- Expression sheets
- Pose sheets
- Comic panels
- Manga panels
- Sprite sheets
- Layered artwork
- Vector artwork
- Authorised animation footage
- Existing 2D and 3D character assets

Implement automatic and assisted extraction of:

- Character silhouettes
- Facial landmarks
- Body proportions
- Skeletal structure
- Linework
- Colour regions
- Shading
- Hair groups
- Clothing layers
- Accessories
- Articulation points
- Occlusion relationships
- Character-specific design features

Generate editable, animation-ready characters.

Reconstruct missing regions using symmetry, additional views,
geometric inference and artist-controlled corrections.

Clearly identify inferred regions where the source material
provides insufficient information.

PRIORITY 15 — ADVANCED 2D CHARACTER RIGGING

Develop a native 2D skeletal and mesh deformation system.

Implement:

- Hierarchical bone structures
- Forward and inverse kinematics
- Automatic skinning
- Manual weight painting
- Triangular deformation meshes
- Bézier deformation
- Free-form deformation
- Curve-based bones
- Lattice deformation
- Pose-space corrective deformation
- Mesh subdivision
- Layer parenting
- Dynamic drawing order
- Clipping masks
- Deformation constraints
- Pinning
- Path animation
- Perspective deformation
- Volume preservation
- Automatic joint correction
- Drawing substitutions

Support fully articulated 2D characters with independent
control over every important body component.

Prevent excessive stretching, collapsing joints, visible
seams, broken outlines and texture distortion.

PRIORITY 16 — ANIME-SPECIFIC CHARACTER SYSTEMS

Implement specialised anime character reconstruction,
rigging, expression and animation systems.

Support:

- Stylised facial proportions
- Large and simplified eyes
- Complex iris designs
- Multiple eye highlights
- Eyelash geometry
- Stylised eyebrows
- Simplified noses
- Dynamic mouth designs
- Independent facial symbols
- Face markings
- Stylised ears
- Layered hairstyles
- Hair clumps
- Individual hair strands
- Stylised body proportions
- Dynamic clothing
- Exaggerated emotional expressions

Implement view-dependent facial construction.

Allow facial features to change position, shape, visibility
and representation as the head rotates.

Support front, three-quarter, profile, rear and extreme
perspective views.

Preserve intentional artistic distortions across rotations.

Implement anime-specific expression systems including:

- Exaggerated surprise
- Embarrassment
- Anger
- Fear
- Determination
- Emotional breakdown
- Comedic expressions
- Chibi transformations
- Symbolic emotional effects
- Stylised tears
- Blushing
- Stress marks
- Simplified eyes and mouths

Allow controlled transitions between detailed and simplified
facial representations.

PRIORITY 17 — CARTOON ANIMATION AND CARTOON PHYSICS

Implement the classical principles of animation:

- Squash and stretch
- Anticipation
- Staging
- Straight-ahead animation
- Pose-to-pose animation
- Follow-through
- Overlapping action
- Slow-in and slow-out
- Arcs
- Secondary action
- Timing
- Exaggeration
- Solid drawing
- Appeal

Support adjustable departures from realistic biomechanics.

Implement:

- Elastic limbs
- Flexible skeletons
- Exaggerated facial deformation
- Temporary body distortion
- Cartoon impacts
- Overshoot
- Recoil
- Delayed reactions
- Comedic timing
- Exaggerated weight
- Rubber-hose motion
- Smear frames
- Multiple-image motion effects
- Impact frames
- Stretch frames
- Deliberate perspective cheating
- Silhouette-driven posing

Allow creators to control the balance between physical
realism and artistic exaggeration.

Ensure exaggerated movements preserve visual clarity,
character identity and intentional timing.

PRIORITY 18 — TRADITIONAL FRAME-BY-FRAME ANIMATION

Implement a native traditional animation workflow.

Support:

- Key drawings
- Breakdown drawings
- In-between drawings
- Exposure sheets
- Onion skinning
- Timing charts
- Drawing substitution
- Animation layers
- Rough animation
- Cleanup animation
- Ink and paint
- Frame-specific corrections
- Reusable drawing libraries
- Animation cycles
- Held drawings
- Hand-drawn effects

Support animation on ones, twos, threes and arbitrary
exposure patterns.

Distinguish intentional held drawings from accidental
repeated poses caused by animation throttling.

Implement automatic in-between generation using geometric
correspondence, motion trajectories, deformation constraints,
shape interpolation and artist-defined guides.

Preserve line thickness, drawing topology, colour boundaries,
facial identity and artistic intent.

Avoid uncontrolled morphing, ghosting and disappearing
features during interpolation.

PRIORITY 19 — 2D TO 3D AND 3D TO 2D CONVERSION

Research and implement a bidirectional character conversion
pipeline.

Support conversions between:

- Photograph and realistic 3D character
- Photograph and stylised character
- Photograph and anime character
- Photograph and cartoon character
- Sketch and rigged 2D character
- Illustration and animated 2D character
- Illustration and 3D character
- Anime character and stylised 3D character
- Cartoon character and 3D character
- 3D character and hand-drawn-style animation
- 3D animation and editable 2D animation
- 2D animation and approximate 3D performance
- Real human performance and cartoon performance

Use multi-view consistency, semantic correspondence,
shape fitting, silhouette constraints, depth estimation,
editable geometry and view-dependent corrections.

Allow artists to correct ambiguous geometry and proportions.

Preserve distinctive character features throughout conversion.

PRIORITY 20 — CROSS-STYLE FACE AND BODY REPLACEMENT

Implement identity replacement across artistic styles.

Allow creators to:

- Apply an authorised human likeness to an anime character.
- Apply an authorised human likeness to a cartoon character.
- Replace a drawn character's face while preserving its style.
- Replace a drawn character's body while retaining its face.
- Transfer an original illustrated identity into 3D.
- Transfer a realistic character into a stylised representation.
- Replace characters inside existing EIDOLON animations.
- Reuse the same performance across multiple character designs.
- Combine independently designed faces, bodies and hairstyles.
- Generate consistent character turnarounds and expression sheets.

Preserve the target artwork's:

- Line quality
- Colour palette
- Shading language
- Proportions
- Shape language
- Perspective conventions
- Detail density
- Brushwork
- Emotional presentation

Implement adjustable identity strength, stylisation strength,
proportion preservation and artistic interpretation.

PRIORITY 21 — INTELLIGENT PERFORMANCE TRANSFER

Develop a universal performance retargeting system.

Separate movement intention from exact anatomical motion.

Allow realistic human movement to drive:

- Realistic humans
- Anime characters
- Cartoon characters
- Chibi characters
- Anthropomorphic characters
- Creatures
- Robots
- Characters with unusual proportions
- Characters with different numbers of limbs

Implement semantic motion mapping for actions such as:

- Walking
- Running
- Jumping
- Fighting
- Dancing
- Speaking
- Laughing
- Crying
- Reaching
- Carrying
- Sitting
- Falling
- Recovering balance
- Emotional acting

Adapt timing, exaggeration, posture, movement arcs and
contact constraints according to character anatomy and style.

Support independent controls for:

- Realism
- Exaggeration
- Elasticity
- Weight
- Energy
- Personality
- Emotional intensity
- Animation cadence
- Motion sharpness
- Follow-through
- Pose readability

PRIORITY 22 — UNIVERSAL FACIAL ANIMATION

Implement shared semantic facial controls that work across
realistic and stylised characters.

Support:

- Anatomical facial animation
- Blendshape animation
- 2D mesh deformation
- Vector facial animation
- Drawing replacement
- Sprite-based expressions
- Procedural facial construction
- Symbolic cartoon expressions
- Hybrid facial animation

Implement multilingual lip synchronisation using phonemes,
visemes, coarticulation, jaw movement and emotional context.

Support both realistic speech and simplified anime mouth
animation.

Maintain expressive eyes, coordinated gaze, blinking,
asymmetry and emotional continuity.

PRIORITY 23 — NON-PHOTOREALISTIC RENDERING

Develop a comprehensive native non-photorealistic renderer.

Implement:

- Cel shading
- Toon shading
- Multi-band lighting
- Artist-controlled shadow shapes
- Dynamic outlines
- Internal feature lines
- Silhouette extraction
- Variable line thickness
- Brush-based rendering
- Hand-drawn line variation
- Cross-hatching
- Manga screentones
- Halftones
- Ink rendering
- Watercolour simulation
- Painterly rendering
- Pencil shading
- Flat colour rendering
- Pixel-art rendering
- Stylised reflections
- Stylised transparency
- Graphic shadow projection
- View-dependent lighting

Maintain stable outlines and shading across camera movement,
animation, deformation and changing lighting conditions.

Prevent temporal flickering, crawling outlines, unstable
hatching and inconsistent colour regions.

Support intentional line boil as a controllable artistic
effect.

PRIORITY 24 — HAIR, CLOTHING AND SECONDARY ANIMATION

Develop style-aware secondary motion systems.

For realistic characters support physically simulated
hair, cloth, skin and soft tissue.

For anime and cartoon characters support:

- Hair clump dynamics
- Stylised wind response
- Delayed hair movement
- Shape-preserving hair motion
- Ribbon and accessory dynamics
- Stylised cloth folds
- Exaggerated clothing movement
- Simplified shadow movement
- Artist-directed secondary motion
- Dynamic silhouette preservation

Allow secondary movement to be physically simulated,
procedurally generated, manually animated or combined.

PRIORITY 25 — CINEMATIC 2D AND HYBRID PRODUCTION

Support complete cinematic scenes combining:

- 2D characters
- 3D characters
- Painted backgrounds
- Volumetric environments
- 2.5D scenery
- Procedural effects
- Animated lighting
- Hand-drawn effects
- Particle systems
- Multiplane cameras
- Parallax
- Dynamic perspective
- Depth of field
- Motion blur
- Camera shake
- Stylised lens effects

Implement cinematic camera movement with consistent
perspective and stable character presentation.

Allow 2D characters to interact convincingly with 3D
environments, objects, shadows and other characters.

Support independent character, background, lighting,
effects and compositing passes.

PRIORITY 26 — CHARACTER CREATION AND EDITING TOOLS

Develop visual authoring tools for:

- Character creation
- Facial editing
- Body editing
- Character turnaround generation
- Rig creation
- Bone editing
- Weight painting
- Mesh editing
- Layer editing
- Expression editing
- Pose editing
- Animation curves
- Timeline editing
- Drawing and painting
- Style editing
- Lighting
- Camera animation
- Compositing
- Real-time preview

Support non-destructive editing, undo and redo,
versioned character assets, reusable presets and
procedural generation.

Provide both visual tools and native EIDOLON scripting APIs.

PRIORITY 27 — INTEROPERABILITY

Investigate commercially compatible import and export
support for:

- PNG
- SVG
- OpenRaster
- PSD
- Krita artwork
- Sprite sheets
- Image sequences
- glTF and GLB
- VRM
- USD
- Alembic
- BVH
- OpenEXR
- FBX where licensing permits
- Layered animation assets
- Vector animation assets

Investigate established techniques used by Blender Grease
Pencil, OpenToonz, Krita, Synfig, Spine, Live2D, Toon Boom
and other professional animation tools.

Study their publicly documented techniques and workflows.

Develop original implementations where required by licensing.

Do not copy proprietary source code or distribute components
without compatible commercial rights.

PRIORITY 28 — RESEARCH AND OPTIONAL MACHINE LEARNING

Search current academic research and official repositories
covering:

- Automatic 2D character rigging
- Illustration segmentation
- Vectorisation
- Single-image character reconstruction
- Multi-view character generation
- Anime landmark detection
- Cross-domain identity preservation
- Neural rendering
- Automatic in-between generation
- Motion retargeting
- Sketch-based modelling
- Shape correspondence
- Temporal consistency
- Stylised animation synthesis
- Differentiable rendering
- Non-photorealistic rendering

Evaluate mathematical, geometric, procedural and machine
learning approaches.

Maintain deterministic offline alternatives for core
character creation and animation functionality.

Any optional machine learning component must have verified
commercially compatible code, weights, datasets and
distribution terms.

PRIORITY 29 — UNIVERSAL VALIDATION

Create automated and visual regression tests for:

- Identity preservation across artistic styles
- Character recognition across different views
- Facial consistency
- Body proportion consistency
- Linework stability
- Colour stability
- Silhouette preservation
- Mesh deformation
- Joint collapse
- Drawing order
- Occlusion handling
- Expression transfer
- Lip synchronisation
- Motion retargeting
- Foot and hand contacts
- Intentional animation holds
- Unintended repeated frames
- Temporal flickering
- In-between accuracy
- Pixel-art stability
- Memory consumption
- Rendering throughput
- Animation processing time

Generate comparison sheets, diagnostic overlays, heatmaps,
turnarounds, expression sheets and playable animations.

PRIORITY 30 — ULTIMATE CINEMATIC DEMONSTRATION

Create one original character identity and one complete
15-second cinematic performance.

Render the same identity and performance in:

1. Photorealistic 3D
2. Cinematic stylised 3D
3. Japanese anime
4. Traditional hand-drawn 2D
5. Western cartoon
6. Manga
7. Comic book
8. Chibi
9. Rubber-hose animation
10. Watercolour animation
11. Pencil sketch animation
12. Pixel art
13. Cel-shaded 3D
14. Paper cutout animation
15. Hybrid 2D and 3D

The character must walk, stop, turn, react emotionally,
pick up a glass, sit, stand, run, stumble and recover.

Preserve the underlying performance while adapting movement,
anatomy, timing, expressions and rendering to each style.

Produce:

- Fifteen complete 15-second cinematic videos.
- A synchronised multi-style comparison video.
- Character turnaround sheets.
- Facial expression comparison sheets.
- Skeleton and deformation visualisations.
- Individual high-resolution reference frames.
- Performance benchmarks.
- A technical implementation report.
- A commercial licensing and provenance report.

Additionally demonstrate live character replacement during
an animation while preserving the original performance,
camera movement and environmental interaction.

FINAL ENGINEERING REQUIREMENTS

Build these systems progressively inside EIDOLON.

Prioritise a working vertical slice connecting character
import, identity reconstruction, rigging, animation,
rendering and cinematic export.

Inspect existing implementations before modifying them.

Coordinate with concurrent Claude Code and Codex sessions.

Use modular architecture, shared character representations
and reusable animation systems.

Avoid creating fifteen disconnected demonstration renderers.

Every artistic style must be accessible through the actual
EIDOLON character and animation pipeline.

Maintain backward compatibility wherever practical.

Record unfinished features honestly.

Do not substitute externally generated demonstration videos
for working engine functionality.

Do not declare success based solely on compilation, unit
tests, mathematical functions or static screenshots.

The final proof must be visible, animated, reproducible,
editable and rendered through EIDOLON itself.

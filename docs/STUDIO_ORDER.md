# Panstudio: the order

The owner's order from 2 January 2027, word for word. The owner named it Panstudio afterwards. What is built and what is not stands in [PANSTUDIO.md](PANSTUDIO.md).

~~~text
EIDOLON STUDIO — UNIFIED CODE-DRIVEN 2D AND 3D CREATION ENGINE

Develop EIDOLON into a complete, professional digital creation
environment where users can design, model, sculpt, draw,
rig, animate, simulate, direct and render entire productions
through the EIDOLON programming language.

Build an original integrated development environment called
EIDOLON Studio, directly connected to the existing EIDOLON
compiler, runtime, renderer, physics, character systems and
cinematic production pipeline.

Inspect the latest GitHub version and all existing implementations
before modifying anything.

Claude Code and other Codex sessions are working simultaneously.
Coordinate through the repository's existing change records,
use isolated worktrees and preserve concurrent implementations.

============================================================
1. CORE PHILOSOPHY — EVERYTHING IS PROGRAMMABLE
============================================================

Every creative operation must be accessible through native
EIDOLON code.

Users must be able to create complete productions through
three interchangeable workflows:

1. CODE ONLY

Write .eid files using any text editor.
Compile, execute, animate, simulate and render through
the command line.

No graphical interface should be required.

2. EIDOLON STUDIO

Use an integrated code editor with live visual previews,
interactive controls, timelines, inspectors and visual
authoring tools.

3. HYBRID CREATION

Write code, manipulate the result visually, adjust parameters,
edit animation curves and continue programming without losing
previous work.

All workflows must operate on the same underlying project,
language, scene representation and execution engine.

A user should be capable of creating an entire animated
film, game character or interactive experience using only
EIDOLON code.

============================================================
2. BIDIRECTIONAL CODE AND VISUAL EDITING
============================================================

Implement a genuine connection between source code and
visual manipulation.

When a user writes code, immediately update the visual scene.

When a user changes an editable object visually, update the
corresponding EIDOLON source or an explicit editable override.

Support:

- Live code execution
- Incremental compilation
- Hot reloading
- Live parameter updates
- Source-to-object selection
- Object-to-source navigation
- Interactive parameter sliders
- Editable numeric literals
- Colour pickers
- Vector editors
- Rotation controls
- Curve editors
- Visual transform handles
- Editable skeleton controllers
- Timeline-generated keyframes
- Automatic code generation
- Source-aware refactoring
- Visual debugging
- Unified undo and redo
- Non-destructive overrides

Implement persistent object identities and source mappings.

Preserve comments, formatting, functions, loops, expressions,
variables and user-written procedural logic.

Use the parser, syntax tree, source locations and structured
source edits for safe modifications.

For procedurally generated objects, expose meaningful input
parameters or explicit per-object overrides.

Never silently replace procedural logic with thousands of
hardcoded values.

Provide a code-difference preview for complex visual edits.

Allow users to inspect the exact code behind any editable
visual operation.

============================================================
3. EIDOLON STUDIO USER INTERFACE AND EXPERIENCE
============================================================

Build a professional, original, responsive desktop interface
designed for programmers, artists, animators and filmmakers.

Create a sophisticated dark interface with excellent
readability, restrained colours, precise spacing, clear
typography and minimal visual distractions.

Support customisable layouts, detachable panels,
multiple monitors, keyboard navigation, drawing tablets,
high-DPI displays and accessible colour themes.

The primary interface should contain:

------------------------------------------------------------
 PROJECT   EDIT   CREATE   ANIMATE   SIMULATE   RENDER   RUN
------------------------------------------------------------
 FILES       | EIDOLON CODE          | LIVE 2D/3D VIEWPORT
             |                       |
 PROJECT     | Syntax highlighting   | Editable character
 ASSETS      | Autocomplete          | Camera controls
 SCENES      | Inline parameters     | Transform handles
 MODULES     | Error diagnostics     | Lighting preview
             |                       |
------------------------------------------------------------
 OBJECTS     | TIMELINE / KEYFRAMES  | PROPERTIES
------------------------------------------------------------
 CONSOLE     | DEBUGGER | PROFILER   | RENDER QUEUE
------------------------------------------------------------

Allow every panel to be resized, rearranged, detached,
hidden or maximised.

Provide dedicated workspaces:

- Code
- Character Design
- 2D Drawing
- 3D Modelling
- Sculpting
- Rigging
- Animation
- Materials
- Physics
- Environment
- Cinematography
- Compositing
- Audio
- Game Development
- Debugging
- Rendering

Changing workspaces must preserve the project state.

============================================================
4. PROFESSIONAL EIDOLON CODE EDITOR
============================================================

Implement a dedicated development environment for .eid files.

Include:

- Syntax highlighting
- Semantic highlighting
- Intelligent autocomplete
- Parameter suggestions
- Function signature assistance
- Inline documentation
- Live compiler diagnostics
- Automatic indentation
- Code formatting
- Symbol navigation
- Go to definition
- Find references
- Rename symbol
- Code folding
- Multiple cursors
- Project-wide search
- Templates and snippets
- Integrated terminal
- Breakpoints
- Step-through debugging
- Variable inspection
- Call stack inspection
- Watch expressions
- Execution profiling
- Memory profiling
- Performance warnings
- Dependency visualisation
- Git integration
- Autosave
- Crash recovery
- Project history

Implement a native EIDOLON language server where appropriate
so external editors can access the same language intelligence.

Allow embedding interactive controls beside code.

Examples include:

- Dragging a number to change character height.
- Clicking a colour literal to open a colour picker.
- Editing a vector through viewport handles.
- Previewing a material beside its definition.
- Opening a curve editor beside an animation function.
- Clicking a bone name to highlight it on the character.
- Selecting a rendered object to locate its source code.
- Scrubbing animation time while inspecting evaluated values.

Provide immediate visual feedback without recompiling
unaffected parts of the project.

============================================================
5. NATIVE CREATIVE PROGRAMMING LANGUAGE
============================================================

Extend EIDOLON's existing language architecture to support
high-level creative programming.

Inspect existing syntax and compiler capabilities first.

Design intuitive native language constructs or standard
library interfaces for:

- Projects
- Scenes
- Objects
- Characters
- Geometry
- Meshes
- Curves
- Drawings
- Layers
- Bones
- Rigs
- Materials
- Textures
- Cameras
- Lights
- Animations
- Physics
- Particles
- Constraints
- Emotions
- Actions
- Environments
- Audio
- Rendering
- Compositing

Support both high-level artistic descriptions and low-level
mathematical control.

The following examples illustrate the intended user
experience. Adapt them to EIDOLON's actual language grammar.

------------------------------------------------------------

character Aria {
    style = anime
    height = 1.72
    build = athletic

    face {
        shape = oval
        eyes = amber
        expression = curious
    }

    hair {
        length = 0.65
        colour = dark_brown
        gravity = true
        wind_response = 0.7
    }

    rig = humanoid
    breathing = true
    balance = automatic
}

------------------------------------------------------------

animate Aria {
    at 0s walk_to(3, 0, 0)
    at 3s stop()
    at 4s look_at(glass)
    at 5s reach(glass)
    at 6s grasp(glass)
    at 8s sit(chair)
    at 11s stand()
    at 13s smile()
}

------------------------------------------------------------

camera MainCamera {
    lens = 50mm
    focus = Aria.eyes
    movement = smooth
    depth_of_field = true
}

render {
    duration = 15s
    resolution = 3840x2160
    fps = 24
    motion_blur = true
}

------------------------------------------------------------

Every implemented example must compile, execute and produce
the corresponding visible result.

Do not create a separate unsupported pseudolanguage.

Extend the actual EIDOLON compiler, runtime and standard
library where necessary.

============================================================
6. PROGRAMMABLE 3D MODELLING
============================================================

Implement native geometric creation and manipulation through
both code and Studio controls.

Support:

- Primitive geometry
- Polygon modelling
- Vertex editing
- Edge editing
- Face editing
- Extrusion
- Insetting
- Bevels
- Edge loops
- Bridging
- Welding
- Subdivision surfaces
- Boolean operations
- Symmetry
- Mirroring
- Arrays
- Curve deformation
- Lattice deformation
- Parametric surfaces
- Bézier curves
- NURBS
- Signed distance fields
- Voxel modelling
- Procedural geometry
- Retopology
- Mesh optimisation
- UV unwrapping
- Mesh repair
- Non-destructive modifier stacks

Expose geometry data and operations through EIDOLON code.

Allow users to generate complex models algorithmically using
functions, variables, conditions, loops, mathematical
expressions and reusable modules.

============================================================
7. PROGRAMMABLE CHARACTER CREATION
============================================================

Develop a complete digital character creation system.

Allow users to design characters through:

- Direct EIDOLON code
- Interactive character parameters
- Procedural generation
- Manual modelling
- Digital sculpting
- Original drawings
- Authorised reference photographs
- Character sheets
- Existing licensed meshes
- Custom character templates

Support adjustable:

- Height
- Weight
- Body proportions
- Skeletal structure
- Muscle distribution
- Body fat distribution
- Facial structure
- Skull shape
- Eyes
- Nose
- Lips
- Jaw
- Ears
- Skin
- Hair
- Hands
- Feet
- Age-related characteristics
- Facial asymmetry
- Clothing
- Accessories
- Creature anatomy
- Fantasy characteristics

Separate identity, anatomy, appearance, personality,
movement and artistic representation.

Allow users to create reusable character definitions and
instantiate multiple independently animated characters.

Changing character dimensions must automatically update
the skeleton, clothing, collision geometry, proportions,
movement constraints and physical properties.

============================================================
8. DIGITAL SCULPTING SYSTEM
============================================================

Implement a professional digital sculpting environment.

Include:

- Draw
- Clay
- Inflate
- Crease
- Flatten
- Smooth
- Pinch
- Grab
- Elastic deformation
- Surface relaxation
- Masking
- Surface projection
- Symmetry
- Dynamic topology
- Voxel remeshing
- Multiresolution sculpting
- Custom brushes
- Pressure sensitivity
- Brush falloff
- Texture-based brushes
- Sculpting layers
- Non-destructive deformation

Allow sculpting operations to be defined procedurally,
recorded, replayed and modified through code.

Provide compact editable asset data for complex geometry
without forcing enormous vertex lists into source files.

============================================================
9. PROGRAMMABLE 2D DRAWING SYSTEM
============================================================

Create a complete 2D drawing and illustration engine.

Support:

- Raster drawing
- Vector drawing
- Bézier paths
- Freehand drawing
- Pressure-sensitive brushes
- Pencil simulation
- Ink simulation
- Watercolour brushes
- Procedural brushes
- Brush stabilisation
- Editable strokes
- Line thickness
- Automatic filling
- Gradient painting
- Texture painting
- Masks
- Layers
- Layer groups
- Clipping
- Blend modes
- Pixel art
- Perspective guides
- Symmetry drawing
- Automatic vectorisation
- Drawing transformations

Make every drawing operation accessible through EIDOLON code.

Allow users to mathematically generate illustrations,
patterns, characters, backgrounds, effects and animation.

Support interactive editing of procedurally created drawings.

============================================================
10. UNIVERSAL ARTISTIC STYLE SYSTEM
============================================================

Support independently configurable rendering techniques for:

- Photorealism
- Realistic 3D
- Stylised 3D
- Anime
- Manga
- Traditional 2D
- Western cartoons
- Graphic novels
- Comic books
- Chibi
- Pixel art
- Vector illustration
- Hand-drawn animation
- Watercolour
- Pencil
- Ink
- Oil painting
- Paper cutout
- Stop-motion aesthetics
- Clay-like characters
- Low-poly models
- Cel shading
- Hybrid 2D and 3D

Implement programmable style definitions.

Allow users to control:

- Proportions
- Shape language
- Colour palettes
- Outline thickness
- Brushwork
- Surface detail
- Shadow bands
- Artistic exaggeration
- Facial representation
- Animation cadence
- Deformation behaviour
- Lighting response
- Texture response

Allow the same underlying character and performance to
be interpreted through multiple artistic styles.

============================================================
11. PROGRAMMABLE 2D AND 3D RIGGING
============================================================

Implement a unified rigging architecture supporting:

- Bone creation
- Bone hierarchies
- Automatic rigging
- Forward kinematics
- Inverse kinematics
- Full-body IK
- Spline IK
- Bone constraints
- Joint limits
- Weight painting
- Automatic skinning
- Dual quaternion skinning
- Corrective deformation
- Pose-space deformation
- Shape keys
- Facial controllers
- Finger controllers
- Muscle simulation
- Physics-driven bones
- Custom rig controls
- Animation retargeting

For 2D characters implement:

- Cutout rigs
- Puppet deformation
- Triangular mesh deformation
- Curve-based bones
- Deformation pins
- Free-form deformation
- Lattice deformation
- Dynamic drawing order
- Drawing substitution
- View-dependent deformation
- 2.5D head rotation

Allow users to define custom skeletons and rig behaviour
entirely through EIDOLON code.

Support humans, animals, creatures, robots, mechanical
structures and unconventional characters.

============================================================
12. ADVANCED ANIMATION SYSTEM
============================================================

Integrate and extend all existing EIDOLON biomechanics
and movement synthesis systems.

Support:

- Keyframe animation
- Frame-by-frame animation
- Procedural animation
- Pose-to-pose animation
- Path animation
- Constraint animation
- Physics-based animation
- Motion capture
- Performance capture
- Motion matching
- Animation blending
- Additive animation
- Animation layers
- Animation masks
- Nonlinear animation
- Animation state machines
- Motion retargeting
- Inertial transitions
- Root motion
- Stride warping
- Orientation warping
- Foot locking
- Contact-aware movement
- Balance recovery
- Facial animation
- Emotional acting
- Automatic lip synchronisation

Implement accurate interpolation using:

- Linear interpolation
- Stepped interpolation
- Bézier interpolation
- Cubic Hermite interpolation
- Quaternion interpolation
- Custom mathematical curves
- Physically based damping
- User-defined easing functions

Expose animation channels as editable code and visual curves.

Users must be able to animate any supported property,
including geometry, materials, lights, cameras, facial
expressions, physics and procedural parameters.

============================================================
13. PROFESSIONAL TIMELINE AND ANIMATION EDITORS
============================================================

Implement interactive:

- Timeline
- Dope sheet
- Graph editor
- Curve editor
- Exposure sheet
- Animation layers
- Pose library
- Motion paths
- Onion skinning
- Ghost poses
- Keyframe handles
- Automatic keyframing
- Drawing substitution
- Frame snapping
- Audio waveform display
- Time stretching
- Speed ramping
- Animation clips
- Loop editing
- Animation baking
- Subframe editing
- Preview ranges

Enable users to select an animation command in the code
and immediately display its corresponding timeline region.

Dragging an editable keyframe should update its source
definition or an explicit animation override.

Allow users to write mathematical animation functions and
visualise their resulting curves in real time.

============================================================
14. ANIME AND CARTOON ANIMATION SYSTEMS
============================================================

Implement artistic animation techniques including:

- Squash and stretch
- Anticipation
- Exaggeration
- Follow-through
- Overlapping action
- Secondary movement
- Motion arcs
- Elastic deformation
- Rubber-hose movement
- Smear frames
- Impact frames
- Speed lines
- Limited animation
- Animation on ones, twos and threes
- Comedic timing
- Expression substitution
- Stylised perspective
- Dynamic silhouette changes
- Hand-drawn effects
- Controlled line boil
- Stylised hair dynamics
- Artist-defined shadow shapes

Allow physical realism and artistic exaggeration to be
controlled continuously through programmable parameters.

Distinguish intentional held drawings from accidental
repeated poses.

============================================================
15. PROGRAMMABLE MATERIAL AND SHADER SYSTEM
============================================================

Create a native material authoring language and compatible
visual node editor.

Support:

- Physically based materials
- Skin shading
- Subsurface scattering
- Hair shading
- Fabric shading
- Metals
- Glass
- Water
- Procedural textures
- Noise functions
- Normal mapping
- Displacement
- Texture painting
- Texture baking
- UV manipulation
- Toon shading
- Cel shading
- Halftones
- Cross-hatching
- Dynamic outlines
- Painterly shading

Expose low-level shader programming where appropriate.

Compile compatible material definitions into the existing
EIDOLON rendering architecture.

Provide a live material preview with diagnostic views.

============================================================
16. VISUAL PROGRAMMING AND NODE EDITORS
============================================================

Implement an optional visual programming system connected
directly to EIDOLON language semantics.

Support node graphs for:

- Geometry
- Materials
- Animation
- Rigging
- Physics
- Character behaviour
- Facial expressions
- Cameras
- Lighting
- Particles
- Procedural environments
- Compositing
- Audio

Every supported node must have an equivalent EIDOLON
operation.

Allow users to inspect generated code and expose reusable
functions as custom nodes.

Represent supported graphs through a typed intermediate
representation shared with the compiler.

Preserve arbitrary handwritten code through function nodes
and explicit inputs and outputs.

============================================================
17. PHYSICS AND SIMULATION WORKSPACE
============================================================

Connect Studio to existing EIDOLON simulation systems.

Support:

- Rigid bodies
- Soft bodies
- Cloth
- Hair
- Muscles
- Fluids
- Smoke
- Fire
- Destruction
- Fracturing
- Collisions
- Gravity
- Wind
- Springs
- Constraints
- Active ragdolls
- Character biomechanics
- Custom force fields

Allow users to define physical experiments and simulations
through mathematical equations and EIDOLON code.

Provide visual debugging of:

- Collision geometry
- Force vectors
- Velocities
- Acceleration
- Momentum
- Centre of mass
- Joint torque
- Contact points
- Muscle activation
- Simulation errors

Support deterministic simulation caches, baking,
reproducible playback and independent simulation frequencies.

============================================================
18. CINEMATIC PRODUCTION SYSTEM
============================================================

Implement professional film creation through EIDOLON code.

Support:

- Programmable cameras
- Camera rigs
- Camera rails
- Tracking shots
- Dolly movements
- Crane movements
- Handheld movement
- Camera shake
- Lens simulation
- Depth of field
- Focus pulling
- Exposure
- Motion blur
- Shutter integration
- Volumetric lighting
- Cinematic lighting
- Colour grading
- Shot sequencing
- Storyboarding
- Scene transitions
- Multilayer compositing
- Render passes
- Render queues

Allow users to describe complete cinematic sequences using
reusable EIDOLON functions and scene definitions.

Provide simultaneous director and camera views.

Support 2D, 3D and hybrid productions within the same scene.

============================================================
19. PROJECT AND ASSET MANAGEMENT
============================================================

Design a clean project structure suitable for large
professional productions.

Example:

MyFilm/
    project.eid
    main.eid

    characters/
        aria.eid
        character_rigs.eid

    models/
        environment.eid
        furniture.eid

    animations/
        walking.eid
        expressions.eid
        performance.eid

    materials/
        skin.eid
        clothing.eid

    scenes/
        introduction.eid
        final_scene.eid

    cameras/
        shots.eid

    assets/
        textures/
        drawings/
        meshes/
        audio/

    cache/
    renders/

Support:

- Reusable modules
- Asset references
- Linked characters
- Character instances
- Prefabs
- Asset versioning
- Dependency tracking
- Missing asset detection
- Relative paths
- Portable projects
- Asset previews
- Automatic backups
- Project templates
- Content-addressed caches

Keep generated caches separate from authoritative files.

============================================================
20. COMMAND-LINE CREATION AND AUTOMATION
============================================================

Make every major Studio capability accessible through
EIDOLON's command-line tools.

Design commands equivalent to:

eid new film MyFilm
eid studio MyFilm
eid run main.eid
eid preview main.eid
eid check main.eid
eid render main.eid
eid render main.eid --fps 24 --resolution 4k
eid export character.eid --format glb
eid animate performance.eid
eid simulate scene.eid
eid profile main.eid
eid test
eid build

Adapt commands to the existing CLI architecture.

Support headless rendering, batch processing, automated
testing and continuous integration.

Allow users to generate hundreds of character variants,
animation clips and cinematic sequences programmatically.

============================================================
21. PERFORMANCE AND ENGINE ARCHITECTURE
============================================================

Use a shared execution architecture connecting:

EIDOLON SOURCE CODE
        ↓
PARSER AND SYNTAX TREE
        ↓
SEMANTIC ANALYSIS
        ↓
TYPED INTERMEDIATE REPRESENTATION
        ↓
SCENE AND DEPENDENCY GRAPH
        ↓
ANIMATION AND SIMULATION
        ↓
RENDERING AND EXPORT

Connect the Studio interface to this architecture through
stable, documented interfaces.

Implement:

- Incremental compilation
- Dependency-based invalidation
- Asynchronous execution
- Parallel evaluation
- SIMD optimisation
- GPU acceleration
- Memory arenas
- Reusable buffers
- Geometry caching
- Shader caching
- Simulation caching
- Adaptive preview quality
- Level of detail
- Progressive rendering
- Background asset loading
- Non-blocking interface updates

Editing a character's eye colour should invalidate only the
necessary material and rendering data.

Editing one animation curve should preserve unrelated
geometry, simulations and scene data.

Prevent long-running compilation, rendering and simulation
tasks from freezing the interface.

Provide cancellation, progress indicators and safe recovery.

============================================================
22. EXTENSIBILITY AND USER-CREATED TOOLS
============================================================

Allow users to create their own Studio tools using EIDOLON.

Support user-defined:

- Editor panels
- Parameter inspectors
- Buttons
- Sliders
- Colour pickers
- Transform handles
- Viewport overlays
- Brushes
- Modifiers
- Animation controllers
- Procedural generators
- Material nodes
- Geometry nodes
- Importers
- Exporters
- Project templates
- Keyboard shortcuts
- Automation scripts

Provide a documented extension interface with version
compatibility and explicit permissions.

Protect users from untrusted project scripts through
restricted execution, resource limits and controlled
filesystem and network access.

============================================================
23. INTEROPERABILITY AND COMMERCIAL DISTRIBUTION
============================================================

Investigate commercially compatible support for:

- glTF and GLB
- USD
- OBJ
- PLY
- STL
- Alembic
- BVH
- VRM
- SVG
- PNG
- OpenRaster
- OpenEXR
- Image sequences
- Audio formats
- Video formats
- Layered artwork
- Motion capture data

Implement original interfaces, algorithms and authoring tools.

Use original visual designs, icons, brushes, templates,
characters and demonstration assets.

Verify licences for all dependencies, codecs, fonts,
models, datasets, neural weights and third-party assets.

Maintain source provenance and attribution records.

Review relevant patents and distribution obligations for
the United States and European Union.

Keep incompatible or unverified dependencies outside
commercial builds.

============================================================
24. PROGRESSIVE IMPLEMENTATION ORDER
============================================================

PHASE 1 — STUDIO FOUNDATION

- Integrated EIDOLON code editor
- Live viewport
- Project management
- Scene hierarchy
- Property inspector
- Incremental compilation
- Source-to-object mapping
- Bidirectional editing
- Undo and redo
- Save and reload

PHASE 2 — VISUAL CREATION

- Procedural geometry
- Mesh editing
- 2D drawing
- Materials
- Character customisation
- Interactive viewport manipulation

PHASE 3 — ANIMATION

- Rigging
- Skeletons
- Timeline
- Keyframes
- Graph editor
- Animation curves
- Facial expressions
- Procedural movement

PHASE 4 — PROFESSIONAL PRODUCTION

- Sculpting
- Hair
- Clothing
- Physics
- Cinematic cameras
- Advanced lighting
- Compositing
- Rendering

PHASE 5 — ADVANCED AUTHORING

- Visual node systems
- Custom editor extensions
- Advanced character reconstruction
- Cross-style conversion
- Asset libraries
- Production optimisation

Build each phase on verified functionality from previous
phases.

============================================================
25. MANDATORY VALIDATION
============================================================

Create automated and visual tests proving that:

- Native EIDOLON code creates visible geometry.
- Code changes update the viewport.
- Viewport changes update editable source definitions.
- Source formatting and comments survive visual editing.
- Procedural functions survive interactive manipulation.
- Saving and reopening reproduces the same scene.
- Undo and redo restore both code and visual state.
- Character deformation is visible and anatomically coherent.
- Animation keyframes correspond to source definitions.
- Timeline playback matches headless execution.
- Visual and command-line renders agree within tolerance.
- 2D and 3D characters coexist correctly.
- Compilation errors preserve the last valid preview.
- Large projects remain responsive.
- Memory usage remains bounded.
- External editor changes are detected without losing work.
- Rendering can be cancelled safely.
- Untrusted projects cannot silently execute privileged actions.

Generate real benchmarks for compilation latency, viewport
performance, animation evaluation, memory consumption,
simulation cost and rendering throughput.

============================================================
26. FINAL DEMONSTRATION
============================================================

Create a complete original demonstration project inside
EIDOLON Studio.

Demonstrate the following sequence:

1. Open a blank .eid project.
2. Create a character entirely through code.
3. Display the character in the live viewport.
4. Adjust its appearance through interactive sliders.
5. Show the corresponding source changes.
6. Sculpt and modify its geometry.
7. Design clothing and hairstyles.
8. Create and edit its skeleton.
9. Animate it through code.
10. Modify its performance through the timeline.
11. Edit animation curves visually.
12. Change its artistic representation.
13. Add a 2D character to the scene.
14. Create a procedural environment.
15. Add physics, lighting and cinematic cameras.
16. Render a complete 15-second film.
17. Close the Studio.
18. Render the same project entirely through the CLI.
19. Compare both rendered results.
20. Reopen the project and continue editing.

Deliver:

- Working EIDOLON Studio application.
- Integrated compiler and runtime improvements.
- Functional code editor and visual viewport.
- Complete example projects.
- Native language documentation.
- Interactive tutorials.
- Automated regression tests.
- Performance benchmarks.
- Playable cinematic demonstrations.
- Commercial dependency and provenance records.

============================================================
FINAL ENGINEERING DIRECTIVE
============================================================

EIDOLON is the programming language, creative engine,
simulation engine and rendering foundation.

EIDOLON Studio is the integrated visual environment through
which users can access those capabilities.

Maintain one authoritative project representation and
one shared execution engine.

Every visual feature must have a programmable equivalent.

Every automated operation must remain inspectable and
editable by the user.

Every implemented language feature must produce a verified,
observable result.

Avoid disconnected prototypes, decorative controls,
non-functional buttons, placeholder implementations and
hardcoded demonstrations.

Do not rely on external creation applications to perform
EIDOLON's core modelling, rigging, animation or rendering.

Research, implement, compile, execute, inspect, benchmark,
correct and document each system progressively.

The ultimate objective is for a user to open an empty
EIDOLON source file and create an entire professional
2D or 3D animated production using code alone, while
having the option to visually design and manipulate
everything through EIDOLON Studio.
~~~

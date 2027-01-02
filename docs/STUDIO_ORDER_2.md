# Panstudio: the second order

The owner's second order from 2 January 2027, word for word. It widens the first one, [STUDIO_ORDER.md](STUDIO_ORDER.md), and where the two differ, this one counts. What is built and what is not stands in [PANSTUDIO.md](PANSTUDIO.md) and, box by box, in part E of [TODO.md](../TODO.md).

~~~text
EIDOLON STUDIO
NEXT-GENERATION PROGRAMMABLE DIGITAL CREATION ENGINE

Perform a comprehensive architectural expansion of EIDOLON
into a professional, universal digital creation environment
for programming, modelling, illustration, character creation,
animation, simulation, filmmaking and interactive experiences.

The ambition is to surpass established creative software in
workflow efficiency, programmability, creative flexibility,
automation, iteration speed and production scalability.

Develop original technologies and workflows that give users
capabilities that would traditionally require several
different creative applications.

All functionality must connect directly to EIDOLON's
existing programming language, compiler, runtime, renderer,
physics engine and animation systems.

============================================================
0. MANDATORY PREPARATION
============================================================

Before implementing anything:

- Inspect the latest GitHub version.
- Read existing architecture and documentation.
- Inspect all previous implementations.
- Review existing compiler and runtime capabilities.
- Review the existing Studio implementation.
- Review human.eid and all character systems.
- Review the renderer, animation and physics engines.
- Inspect the existing development roadmap.
- Identify incomplete, disconnected and duplicated systems.
- Establish measurable performance and visual baselines.

Claude Code and other Codex sessions are working simultaneously.

Coordinate through existing development records.
Use isolated worktrees.
Preserve concurrent work.
Avoid overwriting another agent's implementation.
Communicate architectural changes through shared documentation.

Research relevant mathematical techniques, published papers,
official documentation and commercially compatible technology.

Develop the system progressively through working,
independently verifiable production workflows.

============================================================
1. THE CORE PRINCIPLE — EVERYTHING IS PROGRAMMABLE
============================================================

Make EIDOLON a language capable of describing entire digital
worlds, characters, films, animations and creative tools.

Every supported creative operation must have a native
EIDOLON programming interface.

Support three interchangeable workflows.

A. CODE ONLY

Users write .eid files in any text editor.

They can create geometry, design characters, animate,
simulate physics, build environments and render films
entirely through code and command-line execution.

B. VISUAL CREATION

Users interact with objects, drawing tools, sculpting
brushes, skeletons, timelines, materials and cameras.

Visual operations create or modify editable definitions
in the underlying project.

C. HYBRID CREATION

Users move continuously between code and visual manipulation.

They can program a character, sculpt its face, modify its
animation visually, write procedural behaviour and render
the result through the same project.

All workflows must share:

- One compiler
- One execution engine
- One scene representation
- One animation architecture
- One simulation architecture
- One project format
- One authoritative editing history

Maintain reproducible project execution outside Studio.

============================================================
2. BIDIRECTIONAL PROGRAMMING AND VISUAL EDITING
============================================================

Develop a sophisticated connection between source code
and the visible creative environment.

Implement:

- Incremental compilation
- Hot reloading
- Live parameter evaluation
- Persistent object identities
- Persistent component identities
- Source location mapping
- Syntax-tree-aware editing
- Visual-to-code translation
- Code-to-visual translation
- Non-destructive overrides
- Reactive dependencies
- Transactional edits
- Unified undo and redo
- Automatic dependency invalidation

When a user selects an object, highlight the code that
created it.

When a user selects a code expression, highlight the
corresponding visual objects.

When a user changes an editable parameter, update every
dependent object and animation.

Preserve handwritten functions, loops, comments, formatting,
procedural expressions and reusable definitions.

For procedurally generated objects, allow editing of:

- Generator parameters
- Individual instance overrides
- Shared prototype definitions
- Local deformation layers
- Animation overrides

Automatically determine which existing parameters could
produce a requested visual modification.

Present alternative parameter changes when several valid
solutions exist.

Preview complex source modifications before applying them.

============================================================
3. INVERSE CREATIVE PROGRAMMING
============================================================

Develop an advanced editing system capable of determining
how existing code should change to achieve an artistic goal.

Research and implement:

- Inverse procedural modelling
- Constraint solving
- Differentiable parameters
- Sensitivity analysis
- Numerical optimisation
- Automatic differentiation where appropriate
- Geometric fitting
- Inverse kinematics
- Inverse dynamics
- Inverse lighting
- Inverse material fitting

Example workflows:

A user drags a character's hand towards a glass.

EIDOLON determines suitable shoulder rotation, elbow
rotation, spinal adjustment, balance correction and
possible foot repositioning.

A user enlarges a procedural building.

EIDOLON determines appropriate changes to floor height,
window spacing, column count and structural proportions.

A user adjusts the silhouette of a character.

EIDOLON estimates which anatomical, geometric and
proportional parameters should change.

Allow users to lock parameters, prioritise constraints,
limit changes and compare alternative solutions.

Always expose the resulting editable operations.

Provide interactive feedback when constraints conflict or
a requested result is physically impossible.

============================================================
4. PROFESSIONAL STUDIO UI AND UX
============================================================

Design a distinctive, premium, original desktop application.

Prioritise visual clarity, responsiveness, discoverability,
precision and creative concentration.

Provide a customisable interface containing:

------------------------------------------------------------
 PROJECT   CREATE   CODE   ANIMATE   SIMULATE   RENDER   RUN
------------------------------------------------------------
 FILES       | EIDOLON EDITOR        | LIVE VIEWPORT
             |                       |
 PROJECT     | Live expressions      | 2D / 3D scene
 ASSETS      | Inline controls       | Character editing
 SCENES      | Compiler feedback     | Visual handles
 MODULES     | Documentation         | Camera preview
             |                       |
------------------------------------------------------------
 HIERARCHY   | TIMELINE AND CURVES   | PROPERTIES
------------------------------------------------------------
 CONSOLE     | DEBUGGER | PROFILER   | RENDER QUEUE
------------------------------------------------------------

Implement:

- Detachable panels
- Resizable layouts
- Multiple monitors
- Multiple simultaneous viewports
- Custom workspaces
- Fullscreen creative modes
- Keyboard-driven navigation
- Searchable command palette
- Contextual radial menus
- Custom keyboard shortcuts
- Pressure-sensitive tablet input
- Touch and pen support where available
- High-DPI rendering
- Accessible themes
- Adjustable interface density
- Context-sensitive documentation
- Interactive onboarding
- Autosave and crash recovery

Dedicated workspaces:

- Programming
- Character design
- Drawing
- Modelling
- Sculpting
- Rigging
- Animation
- Materials
- Simulation
- Cinematography
- World creation
- Compositing
- Audio
- Game development
- Debugging
- Rendering

Allow users to define their own workspaces through code.

============================================================
5. ADVANCED EIDOLON DEVELOPMENT ENVIRONMENT
============================================================

Build a professional integrated development environment
for the EIDOLON programming language.

Implement:

- Semantic syntax highlighting
- Intelligent autocomplete
- Signature assistance
- Inline documentation
- Live diagnostics
- Automatic formatting
- Code folding
- Multiple cursors
- Symbol navigation
- Refactoring
- Rename symbol
- Find references
- Project-wide search
- Integrated terminal
- Breakpoints
- Step-through debugging
- Variable inspection
- Call stack inspection
- Conditional breakpoints
- Watch expressions
- Execution profiling
- Memory profiling
- Dependency visualisation
- Git integration
- Code history
- Project templates
- Language server support

Develop interactive programming controls embedded directly
inside the code editor.

Allow users to:

- Drag numeric literals to change values.
- Edit colours through inline colour pickers.
- Edit vectors through viewport handles.
- Preview materials beside their definitions.
- Preview animation curves beside functions.
- Inspect geometry generated by individual expressions.
- Display mathematical functions as interactive graphs.
- Scrub time while inspecting evaluated variables.
- Preview individual functions in isolated scenes.
- Inspect the execution cost of an expression.

Allow users to execute selected expressions and functions
in controlled preview environments.

============================================================
6. NATIVE CREATIVE LANGUAGE DESIGN
============================================================

Expand EIDOLON's actual language and standard library to
support intuitive creative programming.

The following examples communicate the intended experience.

Adapt them to the existing parser, grammar, type system
and compiler architecture.

EXAMPLE — CHARACTER CREATION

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

EXAMPLE — PROCEDURAL ENVIRONMENT

world Garden {
    terrain = rolling_hills
    season = autumn
    weather = light_rain

    distribute trees {
        count = 5000
        spacing = natural
        variation = 0.8
    }

    sunlight {
        angle = 24
        intensity = 0.7
        colour = warm
    }
}

EXAMPLE — PERFORMANCE

animate Aria {
    at 0s walk_to(table)
    at 3s stop()
    at 4s look_at(glass)
    at 5s reach(glass)
    at 6s grasp(glass)
    at 8s sit(chair)
    at 11s stand()
    at 13s smile()
}

EXAMPLE — CINEMATOGRAPHY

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

Every implemented construct must compile and execute
through the actual EIDOLON toolchain.

Support high-level creative instructions alongside direct
access to low-level mathematical operations.

Provide intuitive units for distance, mass, time, rotation,
velocity, force, illumination and camera parameters.

============================================================
7. EDITABLE PROCEDURAL GEOMETRY
============================================================

Develop a complete geometry creation and manipulation system.

Support:

- Polygon modelling
- Primitive modelling
- Vertex manipulation
- Edge manipulation
- Face manipulation
- Extrusion
- Insetting
- Bevels
- Edge loops
- Bridging
- Welding
- Subdivision surfaces
- Boolean operations
- Mirroring
- Symmetry
- Arrays
- Instancing
- Bézier curves
- NURBS
- Parametric surfaces
- Signed distance fields
- Voxel modelling
- Lattice deformation
- Retopology
- Remeshing
- UV unwrapping
- Mesh repair
- Mesh optimisation
- Non-destructive modifier stacks

Implement a robust geometry kernel capable of maintaining
selection references through supported topology changes.

Expose geometry as programmable data.

Allow users to create geometry through mathematical
equations, reusable functions, procedural rules, loops
and custom operators.

Support hybrid representations combining polygons,
implicit surfaces, curves, volumes and point clouds.

============================================================
8. NON-DESTRUCTIVE DIGITAL SCULPTING
============================================================

Implement professional sculpting techniques:

- Draw
- Clay
- Inflate
- Crease
- Pinch
- Flatten
- Smooth
- Grab
- Elastic deformation
- Surface relaxation
- Surface projection
- Masking
- Dynamic topology
- Voxel remeshing
- Multiresolution sculpting
- Symmetrical sculpting
- Pressure-sensitive brushes
- Custom brush falloff
- Texture-based brushes
- Sculpting layers

Develop procedural sculpting operations that can be
recorded, parameterised, replayed and modified.

Allow artists to edit anatomy at multiple levels:

- Overall silhouette
- Skeletal structure
- Muscle groups
- Soft tissue
- Facial structure
- Skin folds
- Wrinkles
- Microscopic surface detail

Store large geometry changes efficiently in versioned
asset data referenced by EIDOLON source.

============================================================
9. UNIVERSAL CHARACTER CREATION ENGINE
============================================================

Develop an advanced character creation system supporting
fully customisable human and non-human characters.

Creation methods:

- Handwritten code
- Interactive sliders
- Procedural generation
- Manual polygon modelling
- Digital sculpting
- Original drawings
- Authorised photographs
- Character turnaround sheets
- Existing licensed meshes
- Measurements
- 3D scans
- Custom templates

Separate each character into independently editable layers:

- Identity
- Anatomy
- Proportions
- Geometry
- Skeleton
- Muscles
- Skin
- Facial appearance
- Hair
- Clothing
- Materials
- Personality
- Behaviour
- Emotional state
- Movement style
- Artistic representation

Allow detailed modification of:

- Height
- Weight
- Body proportions
- Bone structure
- Muscle distribution
- Body fat distribution
- Facial structure
- Skull geometry
- Eyes
- Nose
- Lips
- Jaw
- Ears
- Skin characteristics
- Hands
- Feet
- Hair
- Age-related features
- Natural asymmetry
- Fantasy anatomy

Automatically adapt rigging, clothing, collision geometry,
movement and physical properties to character changes.

Allow characters to be reused across multiple projects
without duplicating their complete source definitions.

============================================================
10. HUMAN RECONSTRUCTION AND IDENTITY TRANSFER
============================================================

Implement authorised likeness reconstruction through:

- Single-image fitting
- Multi-view reconstruction
- Photogrammetry
- Landmark fitting
- Silhouette matching
- Parametric body fitting
- Non-rigid geometry registration
- Surface correspondence
- Deformation transfer
- Inverse rendering
- Texture reconstruction
- Camera calibration

Maintain consistent three-dimensional character identity
across expressions, poses, camera angles and performances.

Separate individual facial geometry from facial movement.

Allow independent replacement of:

- Face
- Body
- Skin
- Hair
- Clothing
- Skeleton proportions
- Artistic style

Preserve existing performances through animation
retargeting and contact-aware adjustments.

Communicate uncertainty in reconstructed regions.

Require appropriate rights for any supplied likeness,
recording, model or reference material.

============================================================
11. COMPLETE 2D CREATION ENGINE
============================================================

Develop a native 2D illustration and animation system.

Support:

- Raster drawing
- Vector illustration
- Freehand drawing
- Bézier paths
- Pressure-sensitive brushes
- Pencil simulation
- Ink simulation
- Watercolour brushes
- Custom procedural brushes
- Brush stabilisation
- Automatic colouring
- Closed-region filling
- Gradient painting
- Texture painting
- Masks
- Clipping
- Layer groups
- Blend modes
- Editable strokes
- Line thickness
- Perspective guides
- Symmetry drawing
- Pixel art
- Automatic vectorisation
- Drawing transformations

Allow artists to draw directly in three-dimensional space.

Support drawings attached to animated geometry, bones,
surfaces, cameras and world coordinates.

Allow programmable drawings to remain editable through
traditional artistic tools.

============================================================
12. UNIVERSAL ARTISTIC STYLE ENGINE
============================================================

Support independently configurable artistic representations:

- Photorealistic 3D
- Realistic animation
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
- Watercolour
- Pencil
- Ink
- Oil painting
- Stop-motion aesthetics
- Clay-like animation
- Paper cutout
- Low-poly models
- Cel shading
- Hybrid 2D and 3D
- Abstract representations

Develop reusable, programmable style definitions.

Control:

- Body proportions
- Shape language
- Facial construction
- Line thickness
- Colour palettes
- Brushwork
- Surface detail
- Shadow shapes
- Lighting response
- Animation cadence
- Deformation behaviour
- Artistic exaggeration
- Temporal consistency

Allow users to transform the artistic representation of
a character while retaining recognisable identity,
personality and performance.

Implement editable style-specific geometry and drawing
corrections where a direct transformation is insufficient.

============================================================
13. ADVANCED 2D AND 3D RIGGING
============================================================

Develop a unified rigging architecture supporting:

- Bone creation
- Skeleton hierarchies
- Automatic rigging
- Manual rigging
- Forward kinematics
- Inverse kinematics
- Full-body IK
- Spline IK
- Twist bones
- Joint constraints
- Weight painting
- Automatic skin binding
- Dual quaternion skinning
- Muscle deformation
- Pose-space deformation
- Corrective blendshapes
- Shape keys
- Facial controllers
- Finger controllers
- Custom rig controls
- Physics-driven bones

For 2D characters implement:

- Cutout animation
- Puppet deformation
- Triangular mesh deformation
- Curve-based bones
- Deformation pins
- Free-form deformation
- Lattice deformation
- Drawing substitution
- Dynamic layer ordering
- View-dependent deformation
- 2.5D head rotation

Support humans, animals, creatures, robots, machines,
vehicles and unconventional anatomical structures.

Allow users to build custom rigging systems through code.

============================================================
14. ADVANCED BIOMECHANICS AND MOVEMENT SYNTHESIS
============================================================

Connect all existing biomechanical calculations in
human.eid to visible articulated characters.

Implement:

- Motion matching
- Inertialisation
- Root motion
- Stride warping
- Orientation warping
- Distance matching
- Predictive foot placement
- Phase-aware transitions
- Centre-of-mass tracking
- Anticipatory postural adjustments
- Capture-point balance recovery
- Active ragdolls
- Joint torque estimation
- Muscle activation
- Fatigue
- Ground reaction forces
- Impact absorption
- Momentum conservation

Support walking, running, sprinting, stopping, pivoting,
sidestepping, crouching, climbing, jumping and landing.

Synchronise movement with actual displacement.

Implement anatomically meaningful gait phases.

Prevent foot sliding on static and moving surfaces.

Preserve bone lengths and joint limits.

Develop natural human behaviour including:

- Coordinated gaze
- Blinking
- Saccades
- Breathing
- Postural sway
- Finger relaxation
- Facial asymmetry
- Muscle tension
- Emotional expression
- Physical effort
- Delayed reactions

Movement should respond to intention, urgency,
personality, emotion, age, physical condition and fatigue.

============================================================
15. INTENTION-DRIVEN ANIMATION
============================================================

Develop a higher-level animation architecture where
creators describe the objective of a performance.

Examples:

- Walk carefully across a slippery surface.
- Reach for an object while maintaining eye contact.
- Carry a heavy box while becoming fatigued.
- Enter a room cautiously.
- Sit down with visible exhaustion.
- Attempt to catch a falling glass.
- React to an unexpected sound.
- Recover from losing balance.

Translate artistic intentions into editable movement plans,
contact schedules, gaze targets, body configurations and
animation curves.

Combine:

- Motion planning
- Constraint solving
- Procedural animation
- Physical simulation
- Reusable motion libraries
- Behaviour systems
- User-authored animation

Allow users to control:

- Confidence
- Hesitation
- Urgency
- Energy
- Physical effort
- Emotional intensity
- Movement precision
- Reaction delay
- Personality
- Exaggeration

Expose every generated performance for manual correction.

Provide deterministic alternatives that work offline.

============================================================
16. SPATIOTEMPORAL ANIMATION EDITING
============================================================

Develop innovative tools for editing motion directly
through three-dimensional space and time.

Allow artists to:

- Grab a character's motion trajectory.
- Bend the path of a hand through space.
- Sculpt the arc of a jump.
- Modify the timing of individual body parts.
- Paint movement intensity across a timeline.
- Draw the desired path of an action.
- Adjust momentum interactively.
- Change a future pose while preserving earlier contacts.
- Edit multiple animation frames simultaneously.
- Apply gradual timing changes across selected regions.
- Define regions where movement must remain unchanged.

Implement:

- Motion trajectory optimisation
- Spacetime constraints
- Pose interpolation
- Motion warping
- Trajectory smoothing
- Temporal falloff
- Contact preservation
- Retiming
- Inertial transitions

Allow users to view and edit past, present and future
poses simultaneously.

Maintain editable animation data after procedural solving.

============================================================
17. PROFESSIONAL ANIMATION WORKSPACE
============================================================

Implement:

- Timeline
- Dope sheet
- Graph editor
- Curve editor
- Exposure sheet
- Animation layers
- Animation masks
- Pose libraries
- Motion paths
- Onion skinning
- Ghost poses
- Keyframe handles
- Automatic keyframing
- Drawing substitution
- Frame snapping
- Audio waveforms
- Time stretching
- Speed ramping
- Animation clips
- Loop editing
- Animation baking
- Subframe editing
- Nonlinear animation

Support accurate interpolation through:

- Linear interpolation
- Stepped interpolation
- Bézier interpolation
- Cubic Hermite interpolation
- Quaternion interpolation
- Custom mathematical curves
- Physically based damping
- User-defined easing functions

Allow users to animate any supported property.

Synchronise the visual timeline with source definitions,
animation functions and procedural movement.

============================================================
18. ADVANCED CARTOON AND ANIME MOVEMENT
============================================================

Implement:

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
- Dynamic silhouettes
- Hand-drawn effects
- Controlled line boil
- Stylised hair motion
- Artist-defined shadows

Allow movement to transition between realistic physics
and intentionally exaggerated artistic behaviour.

Support camera-dependent character deformation,
artist-authored perspectives and view-specific corrections.

Preserve deliberate held drawings and distinguish them
from accidental repeated frames.

============================================================
19. FACIAL PERFORMANCE AND EMOTIONAL ACTING
============================================================

Implement:

- Anatomically meaningful facial actions
- Blendshape animation
- Muscle-based facial deformation
- Facial bones
- Jaw articulation
- Eye convergence
- Eyelid contact
- Tongue articulation
- Lip deformation
- Microexpressions
- Natural asymmetry
- Facial tension
- Dynamic wrinkles
- Emotion blending
- Facial performance capture
- Phoneme and viseme mapping
- Multilingual lip synchronisation
- Coarticulation
- 2D expression substitution
- Anime mouth animation

Coordinate expression with breathing, gaze, posture,
gesture, movement and emotional state.

Allow creators to animate emotional progression across
an entire sequence.

Support performance transfer between independently
designed characters.

============================================================
20. HAIR, CLOTHING AND SECONDARY MOVEMENT
============================================================

Implement:

- Strand-based grooming
- Curve-based hairstyles
- Procedural hair
- Hair cards
- Braiding
- Clumping
- Hair sculpting
- Wind response
- Hair collision
- Hair inertia
- Stylised hair groups

For clothing implement:

- Editable garment patterns
- Virtual sewing
- Automatic fitting
- Cloth simulation
- Fabric painting
- Stitching
- Wrinkle generation
- Fabric tension
- Clothing layers
- Clothing collisions
- Accessory attachment

Support soft-tissue deformation, muscle bulging,
skin sliding, joint corrective shapes and delayed settling.

Coordinate secondary movement with skeletal acceleration,
gravity, physical contact and environmental forces.

============================================================
21. ADVANCED MATERIAL AND SHADER DEVELOPMENT
============================================================

Implement a programmable material authoring environment.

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
- Layered materials
- Cel shading
- Toon shading
- Halftones
- Cross-hatching
- Dynamic outlines
- Painterly shading

Expose low-level shader programming where appropriate.

Support live material compilation, interactive previews,
diagnostic views and performance measurements.

Allow users to create custom rendering techniques
directly through EIDOLON.

============================================================
22. PROGRAMMABLE VISUAL NODE SYSTEM
============================================================

Implement visual programming connected directly to
EIDOLON semantics.

Provide node editors for:

- Geometry
- Materials
- Animation
- Rigging
- Character behaviour
- Physics
- Facial expressions
- Cameras
- Lighting
- Particles
- Procedural environments
- Compositing
- Audio

Every supported node should correspond to an EIDOLON
operation or function.

Allow users to select a function and expose it as a node.

Allow compatible node groups to become reusable EIDOLON
functions.

Use typed representations, validated connections,
explicit dependencies and meaningful diagnostics.

Support live inspection of intermediate node results.

============================================================
23. PROCEDURAL WORLD CREATION
============================================================

Develop a complete environment authoring system.

Support:

- Terrain generation
- Terrain sculpting
- Erosion
- Rivers
- Oceans
- Mountains
- Vegetation
- Forest ecosystems
- Procedural buildings
- Roads
- Cities
- Interiors
- Architectural constraints
- Weather
- Day and night cycles
- Seasons
- Atmospheric scattering
- Volumetric clouds
- Environmental destruction

Implement deterministic procedural generation using
seeds, rules, constraints and reusable generators.

Allow users to select and modify individual generated
objects without destroying the procedural environment.

Support large worlds through spatial partitioning,
streaming, instancing, visibility culling and adaptive
levels of detail.

============================================================
24. PROGRAMMABLE PHYSICS AND SIMULATION
============================================================

Integrate:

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
- Custom force fields

Allow users to define physical experiments and simulation
behaviour through mathematical equations and code.

Provide visual debugging of:

- Collision geometry
- Forces
- Velocities
- Acceleration
- Momentum
- Centre of mass
- Joint torque
- Contact points
- Muscle activation
- Simulation errors

Separate simulation frequency from output frame rate.

Support deterministic simulation caches, independent
simulation substeps, baking and reproducible playback.

============================================================
25. ART-DIRECTABLE PHYSICS
============================================================

Develop a system allowing artists to influence physical
events while retaining plausible movement.

Allow users to specify goals such as:

- A falling object must land inside a selected area.
- An explosion should avoid damaging selected objects.
- A character must reach a position at a particular time.
- A cloth garment should preserve a desired silhouette.
- A particle effect should form a particular shape.

Research trajectory optimisation, inverse simulation,
constraint optimisation and controlled force application.

Show the physical adjustments required to achieve a goal.

Allow creators to choose between:

- Strict physical behaviour
- Physically plausible artistic control
- Fully stylised behaviour

Clearly expose any artificial forces, overrides and
constraint violations introduced by artistic direction.

============================================================
26. CINEMATIC PRODUCTION SYSTEM
============================================================

Implement:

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
- Colour grading
- Storyboarding
- Shot sequencing
- Scene transitions
- Multilayer compositing
- Render passes
- Render queues

Support simultaneous director, camera and technical views.

Implement deformation-aware motion blur, subframe
skeletal evaluation and continuous camera trajectories.

Allow users to create an entire cinematic production
through programmable shot definitions.

============================================================
27. INTELLIGENT CINEMATIC DIRECTION
============================================================

Develop optional automated cinematography tools.

Support:

- Automatic subject framing
- Composition analysis
- Rule-of-thirds guides
- Headroom control
- Eye-line matching
- Character visibility
- Camera collision avoidance
- Subject tracking
- Continuity checking
- Screen direction preservation
- Automatic focus tracking
- Camera path optimisation
- Shot duration analysis
- Lighting continuity

Allow users to communicate cinematic objectives.

Examples:

- Follow the character while preserving facial visibility.
- Keep both characters visible during dialogue.
- Reveal the environment gradually.
- Emphasise the character's emotional reaction.
- Maintain focus on the object being manipulated.

Generate several editable camera solutions.

Provide an explanation of framing, movement and
constraint decisions.

Allow users to lock important camera and lighting choices.

============================================================
28. PROGRAMMABLE CINEMATIC SCORE
============================================================

Develop a production-wide timing system connecting
animation, camera movement, dialogue, sound, lighting
and environmental events.

Allow users to define meaningful events:

- Character enters
- Door opens
- Character notices object
- Emotional reaction
- Glass is picked up
- Camera changes
- Character sits

Allow other events to reference these moments.

When an important event is moved, update dependent
actions according to explicit timing relationships.

Support:

- Absolute timing
- Relative timing
- Event-based timing
- Contact-based timing
- Audio synchronisation
- Minimum and maximum duration constraints
- Adjustable pacing
- Shot-level timing
- Character-specific timing

Display timing conflicts visually.

Preserve manually locked events.

============================================================
29. TIME TRAVEL AND CAUSAL DEBUGGING
============================================================

Develop a creative debugging environment allowing users
to inspect how a scene reached its current state.

Implement:

- Execution recording
- State snapshots
- Simulation checkpoints
- Deterministic replay
- Frame-by-frame inspection
- Variable history
- Animation history
- Dependency tracing
- Event history
- Object creation history
- Modification history

Allow users to select a visible problem and investigate
its underlying cause.

Examples:

- Why did this foot slide?
- Why did the hand miss the glass?
- Why is this object invisible?
- Why did the character accelerate?
- Which code created this geometry?
- Which material caused this rendering artefact?
- Which dependency invalidated this simulation?
- Why did this frame take longer to render?

Provide relevant source locations, parameter values,
dependencies and diagnostic measurements.

Allow users to replay a sequence from the nearest
valid checkpoint after changing a parameter.

============================================================
30. CREATIVE BRANCHING AND ALTERNATIVE VERSIONS
============================================================

Develop a non-destructive system for exploring creative
alternatives within the same project.

Allow users to branch:

- Character designs
- Facial appearances
- Animations
- Materials
- Lighting setups
- Camera movements
- Environments
- Entire cinematic sequences

Display alternatives simultaneously.

Support synchronised playback and side-by-side comparisons.

Allow selective merging of compatible changes.

Example:

Keep the character design from version A.
Use the animation from version B.
Use the lighting from version C.
Use the camera movement from version D.

Maintain shared asset references and minimise duplicated
geometry, textures and simulation data.

Implement meaningful conflict detection and resolution.

============================================================
31. EXAMPLE-DRIVEN PROCEDURAL CREATION
============================================================

Allow users to demonstrate a creative operation and turn
it into a reusable programmable tool.

Examples:

A user manually constructs three windows.

EIDOLON identifies the repeated geometric relationships
and suggests an editable window generator.

A user creates several variations of a chair.

EIDOLON identifies common dimensions and proposes
adjustable procedural parameters.

A user manually animates several steps.

EIDOLON identifies timing patterns, contacts and
repeated movement relationships.

Develop:

- Operation recording
- Parameter extraction
- Pattern recognition
- Geometric relationship detection
- Reusable function generation
- Editable procedural templates
- Explicit user approval of inferred rules

Generated procedures must remain understandable,
deterministic and editable.

============================================================
32. VISUAL MATHEMATICS AND SCIENTIFIC CREATION
============================================================

Allow mathematical expressions to become visible and
interactive directly inside the creation environment.

Support:

- Parametric curves
- Parametric surfaces
- Vector fields
- Scalar fields
- Differential equations
- Particle systems
- Fractals
- Procedural patterns
- Wave simulation
- Physical constraints
- Interactive mathematical graphs

Allow users to connect mathematical functions directly to:

- Geometry
- Character movement
- Materials
- Lighting
- Cameras
- Sound parameters
- Simulations
- Environmental generation

Display live values, graphs and geometric consequences
while editing expressions.

============================================================
33. OPTIONAL INTELLIGENT CREATIVE ASSISTANCE
============================================================

Research optional assistance systems for:

- Explaining compiler errors
- Generating editable EIDOLON code
- Creating procedural geometry
- Suggesting animation corrections
- Detecting rigging problems
- Identifying mesh defects
- Estimating camera movement
- Assisting material creation
- Organising assets
- Explaining performance bottlenecks
- Generating alternative creative solutions

Prioritise inspectable code generation and editable
operations.

Keep core creation, compilation, animation, simulation
and rendering functional offline.

Maintain user control over generated changes.

Provide local execution options where practical.

Require explicit permission before transmitting private
project assets to external services.

Verify commercial rights for every model, weight,
dataset and dependency.

============================================================
34. USER-CREATED TOOLS AND EXTENSIONS
============================================================

Allow users to build custom Studio tools using EIDOLON.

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
- Mathematical operators
- Procedural generators
- Material nodes
- Geometry nodes
- Importers
- Exporters
- Project templates
- Keyboard shortcuts
- Automation scripts

Allow users to convert frequently repeated workflows
into reusable tools.

Provide documented extension interfaces, version
compatibility and explicit permissions.

Protect users through controlled execution, resource
limits, project trust controls and restricted access
to sensitive system resources.

============================================================
35. PROJECT AND ASSET MANAGEMENT
============================================================

Support professional production structures such as:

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

Implement:

- Reusable modules
- Asset references
- Linked characters
- Character instances
- Prefabs
- Asset versioning
- Dependency tracking
- Missing asset detection
- Portable projects
- Asset previews
- Automatic backups
- Content-addressed caches
- Incremental saving
- Project migration

Keep authoritative source and generated caches separate.

============================================================
36. COLLABORATIVE CREATION
============================================================

Develop an architecture supporting multiple creators
working on the same production.

Implement progressively:

- Shared project editing
- Object-level change tracking
- Source-level change tracking
- Scene versioning
- Asset locking where necessary
- Conflict detection
- Selective merging
- Review annotations
- Shot review
- Shared animation previews
- Role-based permissions
- Offline editing
- Synchronisation after reconnecting

Allow a programmer, modeller, animator and cinematographer
to work independently on different parts of a production.

Preserve deterministic project reconstruction.

============================================================
37. COMMAND-LINE AUTOMATION
============================================================

Expose major creative functionality through command-line
operations equivalent to:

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

Support:

- Headless execution
- Batch rendering
- Automated asset generation
- Character variation generation
- Distributed rendering
- Automated production testing
- Continuous integration
- Reproducible builds

Allow users to generate hundreds of variations of
characters, environments and animations programmatically.

============================================================
38. HIGH-PERFORMANCE ENGINE ARCHITECTURE
============================================================

Develop a shared execution architecture.

EIDOLON SOURCE CODE
        ↓
PARSER AND SYNTAX TREE
        ↓
SEMANTIC ANALYSIS
        ↓
TYPED INTERMEDIATE REPRESENTATION
        ↓
INCREMENTAL DEPENDENCY GRAPH
        ↓
GEOMETRY, ANIMATION AND SIMULATION
        ↓
RENDERING AND EXPORT

Connect all Studio interfaces through stable, documented
interfaces.

Implement:

- Incremental compilation
- Selective reevaluation
- Dependency-based invalidation
- Parallel execution
- SIMD optimisation
- GPU acceleration
- Compute shaders
- Memory arenas
- Reusable buffers
- Geometry caching
- Material caching
- Shader caching
- Simulation caching
- Adaptive preview quality
- Level of detail
- Progressive rendering
- Background asset loading
- Asynchronous execution
- Cancellation
- Resource budgeting

Editing a character's eye colour should invalidate only
the affected material and rendering data.

Editing one animation curve should preserve unrelated
geometry, simulations and scene data.

Prevent long-running operations from freezing Studio.

Maintain interactive previews while higher-quality
results are computed in the background.

============================================================
39. INTELLIGENT PERFORMANCE MANAGEMENT
============================================================

Develop a system capable of identifying expensive
operations and suggesting measurable improvements.

Provide live measurements for:

- CPU usage
- GPU usage
- Memory consumption
- VRAM consumption
- Compilation latency
- Geometry evaluation
- Animation evaluation
- Simulation processing
- Shader execution
- Frame rendering
- Asset loading
- Cache effectiveness

Allow users to select an expensive object and inspect
the causes of its processing cost.

Implement explicit preview quality budgets.

Prioritise visible foreground characters, important
objects and camera-focused regions.

Preserve final rendering accuracy independently of
interactive preview optimisations.

============================================================
40. INTEROPERABILITY AND EXPORT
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
- Vector animation
- Layered artwork
- Audio formats
- Video formats
- Motion capture data

Provide clear import and export diagnostics.

Report unsupported features, missing data and conversion
limitations.

Preserve animation, skeletons, materials, transforms,
coordinate systems and scale wherever supported.

============================================================
41. COMMERCIAL DISTRIBUTION AND ORIGINALITY
============================================================

EIDOLON is intended for commercial distribution.

Develop original implementations, interfaces, visual
designs, icons, brushes, templates and demonstration assets.

Evaluate every dependency and external contribution.

Maintain records of:

- Source
- Author
- Version
- Licence
- Attribution
- Modifications
- Commercial permissions
- Redistribution permissions
- Patent considerations
- Model and dataset provenance

Exclude unlicensed and non-commercial components from
commercial builds.

Inspect transitive dependencies, binary components,
fonts, codecs, assets and neural weights.

Review relevant trademark, design, copyright, privacy
and patent considerations for the United States and
European Union.

Maintain a release checklist documenting unresolved
questions for qualified legal review.

============================================================
42. PERFORMANCE AND WORKFLOW BENCHMARKS
============================================================

Establish objective comparisons against professional
creative applications, including Blender.

Use equivalent hardware, comparable scenes, equivalent
output quality and documented settings.

Measure:

- Application startup time
- Project loading time
- Geometry editing latency
- Character creation time
- Rigging time
- Animation authoring time
- Animation playback performance
- Material editing latency
- Simulation speed
- Rendering time
- Memory consumption
- Project file size
- Number of operations required
- Time required to revise an existing scene
- Time required to create multiple variations
- Time required to automate repetitive work
- Time required to identify and correct problems

Initial engineering targets:

- Responsive 60 fps interaction on defined reference scenes.
- Simple parameter edits visible within 50 ms.
- Small incremental code changes visible within 100 ms.
- No interface freezes during background rendering.
- Deterministic procedural generation.
- Consistent headless and Studio rendering.
- Efficient handling of thousands of instances.
- Immediate cancellation of cancellable background work.
- Planted foot drift below 5 mm.
- Stable animation at 24, 30 and 60 fps output.

Record actual measurements and hardware specifications.

Treat these as engineering targets until verified.

Identify areas where EIDOLON performs better and areas
where additional development is required.

============================================================
43. AUTOMATED AND VISUAL VALIDATION
============================================================

Create comprehensive tests covering:

- Compiler correctness
- Incremental compilation
- Bidirectional editing
- Source preservation
- Procedural geometry
- Topology consistency
- Asset persistence
- Character generation
- Skeletal deformation
- Bone length preservation
- Joint-limit violations
- Foot sliding
- Ground penetration
- Balance recovery
- Hand-object separation
- Facial identity consistency
- Clothing penetration
- Animation discontinuities
- Incorrect acceleration
- Temporal consistency
- Intentional animation holds
- Material correctness
- Rendering stability
- Undo and redo
- Project recovery
- Memory consumption
- Frame processing time
- Cross-platform compatibility
- Extension permissions

Every implemented feature must have a reproducible test
or a documented visual evaluation procedure.

Generate:

- Reference renders
- Difference images
- Diagnostic overlays
- Geometry measurements
- Motion graphs
- Performance reports
- Regression reports
- Playable demonstration videos

============================================================
44. PROGRESSIVE DEVELOPMENT ROADMAP
============================================================

PHASE 1 — STUDIO FOUNDATION

Implement the integrated code editor, viewport, project
management, scene hierarchy, property inspector,
incremental compilation and bidirectional editing.

PHASE 2 — PROGRAMMABLE CREATION

Implement editable geometry, procedural modelling,
2D drawing, materials and interactive visual controls.

PHASE 3 — CHARACTERS AND ANIMATION

Implement character creation, rigging, animation,
biomechanics, facial performance and timelines.

PHASE 4 — PROFESSIONAL PRODUCTION

Implement sculpting, hair, clothing, physics,
cinematography, advanced lighting and rendering.

PHASE 5 — ADVANCED CREATIVE TECHNOLOGIES

Implement inverse creative programming, spacetime
animation editing, art-directable physics, creative
branching and causal debugging.

PHASE 6 — PRODUCTION ECOSYSTEM

Implement extensions, collaboration, project management,
interoperability, automation and distributed rendering.

PHASE 7 — OPTIMISATION AND COMMERCIAL RELEASE

Perform performance benchmarking, visual evaluation,
dependency auditing, compatibility testing and documented
release review.

Each phase must produce a usable improvement.

Prioritise complete working workflows over large
collections of disconnected features.

============================================================
45. ULTIMATE PRODUCTION DEMONSTRATION
============================================================

Create an entirely original production demonstrating
EIDOLON Studio's capabilities.

Begin with an empty project.

Demonstrate:

1. Create a character entirely through EIDOLON code.
2. Display the character in the live viewport.
3. Edit its appearance visually.
4. Show the corresponding source changes.
5. Sculpt its face and anatomy.
6. Design clothing and hairstyles.
7. Create its skeleton.
8. Animate it through code.
9. Modify its performance through the timeline.
10. Edit movement directly through space and time.
11. Create a second character using 2D drawing tools.
12. Animate both characters together.
13. Generate a procedural environment.
14. Add physics and environmental interaction.
15. Create cinematic lighting.
16. Generate several camera alternatives.
17. Compare creative branches.
18. Identify and repair an animation problem using
    the causal debugger.
19. Render the finished production.
20. Close Studio.
21. Render the same project entirely through the CLI.
22. Reopen the project and continue editing.

Create a complete 15-second performance involving:

- Walking
- Stopping
- Turning
- Emotional reaction
- Picking up a glass
- Sitting
- Standing
- Running
- Stumbling
- Recovering balance

Render the performance in:

- Photorealistic 3D
- Stylised cinematic 3D
- Anime
- Traditional 2D
- Western cartoon
- Manga
- Comic book
- Chibi
- Pixel art
- Watercolour
- Pencil illustration
- Cel-shaded 3D
- Hybrid 2D and 3D

Demonstrate that the same underlying performance can
be adapted across artistic representations.

Deliver complete playable videos, editable source
projects, performance measurements and comparison
footage.

============================================================
46. FINAL ENGINEERING DIRECTIVE
============================================================

The ultimate ambition is to make EIDOLON a universal
programmable digital creation environment.

A beginner should be capable of designing a character
through intuitive visual controls.

An experienced programmer should be capable of creating
an entire animated production through source code.

A professional artist should have detailed control over
every important visual and animation decision.

A technical artist should be capable of inventing new
creative tools inside the language itself.

A production team should be capable of building reusable,
reproducible and scalable creative workflows.

Preserve these fundamental principles:

- Everything supported is programmable.
- Creative operations remain editable.
- Visual changes remain traceable.
- Procedural generation remains reproducible.
- Artistic decisions remain under user control.
- Expensive operations remain measurable.
- Core production functionality works offline.
- Every major feature produces a visible result.
- Every performance claim requires evidence.

Avoid placeholder implementations, decorative controls,
non-functional buttons, disconnected prototypes and
hardcoded demonstration scenes presented as general
solutions.

Do not declare a feature complete merely because its
mathematical functions or interfaces exist.

Research, implement, compile, execute, test, render,
inspect, benchmark, correct and document progressively.

Begin with the latest working version of EIDOLON.

Start by establishing a working connection between the
native programming language, interactive code editor,
live viewport and editable scene.

Build every subsequent capability upon that foundation.

The ultimate measure of success is whether a creator
can open an empty EIDOLON source file and develop a
complete professional production, with the freedom to
program, draw, sculpt, animate, simulate and direct
everything within the same environment.
~~~

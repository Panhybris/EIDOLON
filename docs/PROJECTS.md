# Keeping an EIDOLON project buildable

## Start with a working release

From the repository root, use the Node version in [toolchain.lock.json](../toolchain.lock.json). The portable sample uses only Node built-ins. The studio has its own existing [package lock](../film/tools/studio/package-lock.json).

```sh
node tools/eid.js doctor
node tools/eid.js sample my-market
node my-market/dist/app.cjs
node tools/eid.js test my-market/main.eid
node tools/eid.js release my-market/main.eid second-build
node tools/eid.js diff-release my-market/dist second-build
```

The sample prints 73. Both output folders must be new. A release contains the program, its public interface manifest, notices, licences and a hash inventory of source files, libraries, build tools and outputs. The inventory excludes itself. The comparison reads actual output files, reports changed paths and hashes, and exits 1 on differences. Use the same Node version, line endings and input bytes. A portable release rejects external modules and operations that require the game or film host. The ordinary build command remains available for projects with companion files.

## Review a change before applying it

Place `eidolon.json` next to the entry file. The compiler range is inclusive. The edition selects source rules, runtime selects an exact Node version, and saveSchema.version identifies saved data. They are separate from the package lock. The default edition is strict. An existing project can explicitly pin legacy while its author repairs warnings.

```json
{
  "edition": "legacy",
  "compiler": [1, 1],
  "runtime": "24.19.0",
  "saveSchema": {
    "version": 2,
    "fields": {
      "g.gold": { "id": "market.balance", "aliases": ["coins"] }
    },
    "retired": ["market.oldCoupon"]
  }
}
```

```sh
node tools/eid.js check shop.eid --json
node tools/eid.js manifest shop.eid > previous.json
node tools/eid.js compat previous.json candidate/shop.eid
node tools/eid.js upgrade candidate/shop.eid
node tools/eid.js upgrade candidate/shop.eid --apply
node tools/eid.js upgrade candidate/shop.eid --rollback
```

Keep a manifest for each shipped version. Compare the candidate after editing it. The report groups changes by public name, parameter order and result, units, saved field, enum tag order, scene binding, host operation and asset contract. Each row says compatible, migration required or unresolved. Inspect every unresolved row before shipping. This is a structural comparison. It cannot infer an author's intended meaning when the same ID is assigned to unrelated data. Keep deleted IDs in the retired list permanently. A missing retirement is unresolved, and reviving an ID from a retired list is rejected.

Upgrade compiles the candidate and checks its assets before writing. It changes only the edition and compiler range. Preview prints the old and new values. Apply keeps the exact original bytes in `eidolon.json.before`. Rollback validates the saved configuration and refuses to overwrite subsequent edits. Repair source separately. See [the language rules](LANGUAGE.md) for the diagnostic codes and compatibility changes.

## Save a rename without losing a balance

The configuration above reads the old name coins into gold. Later names keep the same ID. Only a save without an ID can use a legacy alias. Declare one explicit alias even for the same spelling when adopting an ID for an old field. Field keys use g for globals, a for arrays, and p for object properties. IDs must be unique across these groups. Fields without a declaration keep name-based loading. A rename without an alias still reports lost and fresh names. Moving a field between globals, arrays and properties requires a migration. Enums use four-byte tags. Keep variants in their published order. A pre-upgrade save that omitted the tag bytes reports a lost field and uses the initialized value.

Pass `saveSchema` to E.run or E.compile when embedding. A trusted host can supply `migrations` to E.run. For example, the following converts an old integer balance to a record whose compiled fields are purse__amount and purse__level. Map the original ID to g.purse__amount and give g.purse__level a new ID.

```js
const migrations = {
  "market.balance": {
    from: "int",
    to: { purse__amount: "num", purse__level: "int" },
    convert: coins => ({ purse__amount: coins, purse__level: 2 })
  }
}
```

Conversions run before writing game memory. They support int, bool and finite num globals. A same-type conversion can specify the source save `version`. Functions come from the trusted host and are never read from a save or JSON file. Use E.unpack with a fresh game, check ok, lost and fresh, and pack into a new slot. Keep the original until the new bytes pass a second load. [The test](../test/save-schema.js) does this with a real save from 8899030. Unversioned saves keep matching user globals even when a new engine adds internal state.

## Check the actor before rendering

A project can declare named scene bindings in `bindings` and an `assets` list. A contract looks like the following entry.

```json
{
  "actor": "Ada",
  "file": "actors/Ada.glb",
  "requires": {
    "rig": "Face",
    "bones": ["Jaw"],
    "clips": ["Talk"],
    "controls": ["lipOpen"],
    "slots": ["skin"],
    "dimensions": [1, 2, 1]
  },
  "optional": { "bones": ["Tongue"] },
  "fallbacks": { "lipOpen": "jawOpen" }
}
```

File case is exact. The checker reads animation names, skin names and joints, mesh extras.targetNames, material names and top-level extras.dimensions from glTF 2 JSON or GLB. A `provides` path may instead name a JSON inventory with those six properties. Dimensions are declared values, without geometric inference. The checker records which fallback satisfied the request. The scene must use the chosen control. No mesh, animation or material is rewritten. Checks cover declared assets only.

## Make calls and state changes explicit

```eid
fn price(base:int, tax:int) -> int pure { return base + tax }
fn locate(camera:CameraId, eye:WorldPoint) -> WorldPoint pure { return eye }
on start {
  let eye = WorldPoint((1,2,3))
  let here = locate(eye:eye, camera:CameraId(4))
  assert price(tax:3, base:70) == 73
  assert raw_value(here).x == 1
}
```

Named arguments evaluate in written order. Use positional arguments first. Unknown and repeated names fail. The [host reference](REFERENCE.md) and editor completions use the same schema. The labelled mesh and material arguments require MeshId and MaterialId. Published positional calls also accept plain integers. CameraId is available for user interfaces. World and Local points, vectors and directions use vec3. Screen versions use vec. Use raw_value, apply the actual transform, then construct the destination type. Wrappers change no coordinates by themselves. g3d_ray_world accepts a WorldPoint and WorldDirection.

Inspect `effects` and `stateEffects` in check output. A pure function cannot access mutable external state or services. Service permissions in `needs {}` still permit state changes. A question mark in an expression produces E1401 with expected type, unit, allowable effects and compatible in-scope names where known. No placeholder is executable. An unconstrained expression may have no inferred type. All source offsets in E.diagnostic are zero-based UTF-16 offsets with an exclusive end relative to the indicated file. Lines start at one. Diagnostics include code, message, hint, expected, actual, edits and related spans. E1000 is the general fallback. LSP includes this record in data and offers safe E1002 edits.

## Run simulation and presentation separately

An optional schedule in the project or E.run options lists zero-argument, non-waiting void functions. Stages run in the fixed order input, simulation, animation, physics and presentation. Tasks run in list order. Existing event handlers retain their relative order during simulation. Two scheduled functions writing the same field in one stage need `ordered: true` or a sum reduction for direct additions. The writer check covers scheduled tasks. Ordinary event handlers keep their original sequencing.

```json
{
  "schedule": {
    "simulation": { "tasks": ["award", "bonus"], "reductions": { "score": "sum" } },
    "animation": { "tasks": ["gaze", "breathe"], "ordered": true },
    "presentation": { "tasks": ["draw_score"] }
  }
}
```

Queue input with `game.queueKey(tick, key, down)`. Events for the same tick are applied in insertion order before input. A key reflects its last transition. Use `game.renderAt(seconds)` to draw from an isolated memory snapshot at the current simulation state. Repeated calls leave memory and random positions unchanged. Host output such as log entries can repeat. During renderAt, attempts to save, load or write files fail before changing stored data. Other host callbacks must avoid side effects. To inspect an earlier simulation state, replay to its tick first.

```eid
on start {
  assert raw_value(wall_ticks(WallTime(1.09),60)) == 65
  assert raw_value(render_samples(RenderTime(0.5),48000)) == 24000
  assert grapheme_count("👩🏽‍💻") == 1
  assert char_count("👩🏽‍💻") == 4
  assert byte_count("👩🏽‍💻") == 15
  assert backspace_text("Salut 👩🏽‍💻") == "Salut "
}
```

Time conversions round down to whole simulation ticks or audio samples. Game time, render seconds and audio sample counts have distinct types. Physiology owns hm_time and gaze uses its own phase. Both advance by one second over 60 updates of 1/60 s. random() and random_gameplay() share the original stream. Use random_world(), random_idle(), random_camera() and random_particles() independently. The particle system now consumes its own stream, so older effects can look different. All five positions travel with saves.

## Find the first unexpected value

```sh
node tools/eid.js trace examples/human_bio_demo.eid hm_time 5 0 2
node tools/eid.js pose examples/first_light.eid 0 1
node tools/eid.js record game.eid recipe.json > run.json
node tools/eid.js playback game.eid run.json
node tools/eid.js divergence run.json candidate.json
```

The first command watches human slot 0 and live instance 2. At tick 1 the always handler changes the clock from 0 to 1/60 at lib/human.eid. The second command identifies the ball declared on line 10 and its transform one second into the film. Pose inspection supports static and keyframed geometry. Simulated film geometry needs a baked pose.

In Node, pass `trace:{field:'hm_time',actor:0,object:2,limit:128,inputs:['hero_id']}` to E.run. Call history() or objectAt(tick). A ring retains up to 4096 scalar assignments and object samples. Expressions are evaluated once. Input snapshots are opt-in. Vector components, bulk copies, arbitrary branch history and worker writes are outside this first debugger. Release builds have no tracing imports.

A local recipe for a game with a numeric hp global can be as small as this.

```json
{"seed":1234,"ticks":5,"fields":[{"name":"hp"}],"events":[{"tick":3,"key":"a","down":true}]}
```

Choose numeric globals, properties or array slots explicitly. Add actor to a field to choose a slot. The initial snapshot is the selected state after startup and the five stream positions. Playback starts from the same source, seed and build and checks for drift. Compare recordings from two versions to see the first changed tick, actor and selected field. Only explicitly supplied key transitions and numeric observations are recorded. No dialogue, filenames, account identifiers or general text input is captured automatically. Limits are 10,000 ticks, 4,096 events, 64 fields, 100,000 samples and 4 MiB.

Exact replay covers these selected values on the same Node version and Wasm build with deterministic inputs. The [conformance suite](../test/conformance.js) uses the packaged Node, web and desktop simulation code in headless contexts. It checks outputs, warnings, state and failures. Real GPU images, operating-system input timing and floating-point library functions across different machines have no bitwise promise. The handbook math checks use absolute error below 1e-10 for the regression fit. Use domain-specific tolerances for physics and rendering.

# Native game builds and compiler tools

## Desktop games

The Windows x64 target compiles the complete game module through Wasm2C and Clang into a Node-API library. Game code runs as machine code. Node owns input, live commands, saves and host diagnostics. The existing .NET Vulkan process owns graphics and audio. No game.wasm is needed in the native directory.

Build the engine with `node tools/build-studio.js` using the prerequisites in the [README](../README.md). Install WABT 1.0.39 and Zig 0.14.1 separately. Match Node's headers and win-x64/node.lib to the installed runtime. The tested SDK was [24.19.0](https://nodejs.org/dist/v24.19.0/). Verify the archives against the published checksums. Set these environment variables in the build shell.

| Variable | Value |
|---|---|
| WABT_ROOT | Distribution directory containing bin/wasm2c.exe and share/wabt/wasm2c |
| ZIG | Absolute path to zig.exe |
| NODE_INCLUDE | Extracted include/node directory containing node_api.h |
| NODE_LIB | Absolute path to the matching win-x64/node.lib |

```powershell
node tools/eid.js build-game examples/citadel_slice.eid out/citadel --native --release
node out/citadel/play.cjs --headless --size 1280x720 --spp 1 --bench 90
node test/native-game.js out/citadel
```

Choose a fresh output directory. Use `--dev` for O0 and fewer compiler transformations, or `--release` for O3. The default game package still uses Wasm. External modules and browser builds cannot use the native game target. Native worker ranges execute serially. Packaged games have a fixed compiled entity capacity. The package still needs Node and, unless the renderer is published self-contained, the matching .NET runtime. A package's random seed is part of the compiled initialization. Passing a seed to the launcher does not recompile it.

The module keeps one linear buffer per instance. Host callbacks borrow it synchronously. An active callback cannot recursively enter the same library. Traps propagate through Node, including pending JavaScript exceptions. See the [commercial review](COMMERCIAL-REVIEW.md) before redistribution.

## Resource declarations

```eid
game "Workshop" { instances 512 particles 40 fibers 10 memory 14000000 }
scratch distances: num[4096]
array display: f32[4096]

fn double<T>(v:T) -> T { return v + v }
fn sample(n:int[0..4096] = 3) -> num budget 4096 {
  distances[n] = n * 0.5
  return distances[n]
}
let score:num = sample()
```

The memory setting limits the entire initial linear memory in bytes, including page rounding. A larger world must still fit when the host recompiles it. The budget excludes executable code, the renderer, worker processes, host allocations and GPU memory. Optional capacities retain the existing default behavior when omitted. The defaults are 49,152 instances with twenty f32 fields each, 16,384 particles in separate f32 and integer columns and 2,048 coroutine slots including the overflow sentinel. An explicit `fibers N` provides N usable slots plus one sentinel. Existing fixed-size instance and particle emission stops at capacity. A smaller game refuses a save whose live counts cannot fit.

Use `num` for binary64, `f32` for a compact storage column and `byte` for a byte column. Arithmetic order is preserved. The compiler does not silently reduce precision. A function budget limits charged loop iterations and is distinct from a time deadline. The existing constant evaluator accepts fixed arithmetic and dimensions. Generic functions accept a single inferred type parameter in signatures, specialize per concrete type and cannot wait or be methods. Default arguments are trailing literals. Omitted values undergo the ordinary conversion and range checks.

A scratch buffer belongs to a single top-level leaf function. A conservative syntax check rejects escaping references, multiple owners, calls, waits and shared execution. Each activation clears its frame. Distinct owners can reuse the same addresses. Scratch space is excluded from save files. Use an ordinary array for persistent data. Public rewind snapshots own independent bytes. The keeper reuses one private checkpoint arena and six input slots, and uses sparse cold spans under an explicit budget.

`E.compile` and `E.compileKernel` return a memory plan. The CLI includes it in build, check, native and kernel output. Game bundles write memory.json. The plan includes per-region offsets, types, lifetime, element counts and storage including guard elements. Count shared scratch storage once. Section totals include alignment. Reserved bytes are the initial linear capacity. Committed and peak bytes are null when no physical measurement is available. The renderer reports process private bytes, peak working set and managed allocation volume on benchmark runs. These are separate scopes.

## Sparse components

The optional component library keeps 32 numeric fields per participating entity. Use `game { component_rows 64 }` to reserve 64 rows. The default is 256. Calling a `sparse_` function includes the library. Each row has a packed presence mask and each entity has a change mask. Use `sparse_has(entity, field)` to distinguish an absent field from a stored zero. `sparse_get` returns zero for absent fields. `sparse_put` returns false for invalid handles, invalid fields or exhausted storage. `sparse_remove` releases an empty row. `sparse_collect()` reclaims deleted owners and also runs on demand as the pool fills.

Field indices run from 0 to 31. `sparse_changes(entity)` returns and clears a signed 32-bit mask. Test a field with `(mask & (1 << field)) != 0` so field 31 works. This lets a game recompute only the displays or derived values that consume changed fields. A recycled entity slot starts without the previous generation's components. The pool persists in the usual save format. A capacity below the highest allocated row is rejected on load.

## Compiler and editor

Use `node tools/eid.js lsp` over standard input and output. Dependency changes recheck consumers, including transitively imported and previously missing files. Completion and definition lookup include imported functions. A spelling fix is offered as a versioned edit only after the replacement compiles and validates. File changes outside the editor require the client to send its watched-file notification.

Run `node tools/eid.js serve 2` for two persistent compiler workers. Send one JSON object per line. Responses carry the request ID and may arrive out of order across projects. The language server and this build service are separate protocols.

```json
{"id":1,"project":"sample","op":"check","source":"use \"math\"\nlet y=rate(2)","files":{"math.eid":"fn rate(n:int)->int{return n*2}"}}
{"id":2,"project":"sample","op":"docs","source":"// Score per tick\nfn points(n:int=1)->int{return n}"}
{"id":3,"project":"sample","op":"open","source":"let score:int=0 always { score+=1 }"}
{"id":4,"project":"sample","op":"step","ticks":4,"watch":["score"]}
{"id":5,"project":"sample","op":"reload","source":"let score:int=0 always { score+=5 }"}
{"id":6,"project":"sample","op":"inspect","watch":["score"]}
{"id":7,"project":"sample","op":"close"}
```

Supply imported file contents through `files`. Each project is pinned to one worker. Use `close` to release its compiler cache, running simulation and profile. Each worker accepts up to twelve open projects. Function IDs use the relative file name and declared name. Fully typed arithmetic leaves without dependencies on mutable state, imports or memory layout can reuse encoded bodies. Other functions are lowered again after an image miss. Development and release profiles have distinct cache keys. The service parallelizes independent projects.

- `check` includes tests. `build` returns the Wasm image as base64 with effects, symbols, warnings, timings and memory. Set `profile` to `dev` or `release`.
- `docs` generates Markdown from signatures and immediately preceding comments.
- `open`, `step`, `inspect` and `reload` work on isolated game logic. Use `keys` for a map of key names to booleans. Reload initializes a separate candidate and uses the existing name-based serializer and migration checks. Failure keeps the old instance. This debugger stops at tick boundaries. Use the existing live editor for scene work.
- `tune` explicitly executes a trusted isolated workload with the given seed. It compares release, scalar and, when relevant, checked-offset CPU variants with development execution. Four warm-up and twenty timed batches run with one to sixty ticks each. Every batch must match all bytes and logs. A profile selects the lowest measured median, then p95. Reuse requires identical source, file map and seed. The choice lives only in that project and worker. Training excludes external services, capacity growth and GPU execution.

Use the service locally with trusted input. See [measurements and remaining limits](OVERHAUL-MEASUREMENTS.md).

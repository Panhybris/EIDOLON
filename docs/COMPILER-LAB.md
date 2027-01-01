# Native game builds and compiler tools

## Desktop games

The Windows x64 native target compiles the game to `game.dll` with Wasm2C and Clang. Launch `Play.exe` from the package. Film runs game logic, input, graphics and sound in one process. Players need the matching .NET runtime and a Vulkan ray-tracing driver. This target ships without Node, JavaScript or a Wasm file.

Node still runs the compiler. Build Film and its shaders using the [README](../README.md). If the shaders are current, rebuild the host with `dotnet build film/film.csproj -c Release`. Use WABT 1.0.39 and Zig 0.14.1 from separately verified distributions.

| Build variable | Value |
|---|---|
| WABT_ROOT | Distribution directory with bin/wasm2c.exe and share/wabt/wasm2c |
| ZIG | Absolute path to zig.exe |

```powershell
node tools/eid.js build-game examples/citadel_slice.eid out/citadel --native --release
out/citadel/Play.exe --headless --size 1280x720 --spp 1 --bench 90
out/citadel/Play.exe --logic-bench 360
out/citadel/Play.exe --trace --bench 5 --script "1:87:down,3:87:up"
node test/native-game.js out/citadel
```

Add `--gpu` to the test for an offline audio and Vulkan capture. See the [native game and C++ measurements](NATIVE-FILM-RESULTS.md) for the route, timing method and limitations.

Choose a fresh output directory. Use `--dev` for O0 and fewer compiler transformations, or `--release` for O3. The default desktop package still runs Wasm through Node. `--native --exe` requests a self-contained Film publish and requires the .NET runtime packs. Check the [distribution review](COMMERCIAL-REVIEW.md) before redistribution.

The DLL embeds a versioned description of its fixed memory, input map and host calls. The game loop reuses a typed command buffer, copies text before the string ring changes, and reports errors after native code returns. In-session checkpoints store populated 4 KiB pages of persistent state, including the text heap and coroutine frames. Loading keeps current input and display settings. These checkpoints last until the application exits. The existing portable save format in the standard host is unchanged.

`--trace` prints one JSON record per tick without a window or GPU. `--trace-state` appends the raw final memory as base64 for local debugging. It can include private game data. `--logic-bench N` warms 60 frames then measures N ticks including input mirroring and command creation. Allocation counters cover managed bytes and frames with allocations on the calling thread. Peak working set and `cpuMs` cover the process lifetime. `measuredCpuMs` and `corePercent` use process CPU time during sampling, with 100% equivalent to one core. Short samples are sensitive to OS timer granularity.

Native Film supports live graphics, input, audio, diagnostics, session storage and the core simulation. Unsupported standard services, numeric asset imports and external modules fail the build. Workers run serially, entity capacity is fixed and the seed is compiled in. Native math uses the platform library. Last-bit rounding can differ from Node for transcendental functions. For deterministic replays, use the same build and supply the same time and input data.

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

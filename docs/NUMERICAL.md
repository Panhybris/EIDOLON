# Numerical modules and native executables

Use `kernel` to call numerical functions directly. Use `native` to build either a numerical function or a [headless application](#headless-applications) as a standalone executable. Existing applications keep their game, film and storage services through `build`. The [measurement report](NUMERICAL-RESULTS.md) separates startup, compiler time and numerical work.

## Try a calculation

From the repository root, with Node installed, run

```powershell
node tools/eid.js kernel benchmarks/particles.eid particles.wasm reset advance measure
node test/kernel.js
node test/loop-codegen.js
```

The first command writes a WebAssembly file and prints its JSON manifest, including argument types, required imports, array offsets, element types, lengths, diagnostics and optimization counts. Add `--scalar` for a host without WebAssembly SIMD or `--O0` for the reference compiler. The compiling host's SIMD capabilities determine the default. Modules containing SIMD require a compatible execution host even when the scalar tail runs.

The same `--scalar` and `--O0` options are available for the ordinary `check` and `build` commands. Run `node tools/eid.js test` to include the compiler, vector and kernel checks. Native executable tests run separately because they need a toolchain.

The same three functions can be called from Node.

```js
const E = require('./src/node');
const src = require('node:fs').readFileSync('benchmarks/particles.eid','utf8');
const c = E.compileKernel(src, ['reset','advance','measure']);
const r = E.instantiateKernel(c);
r.x.reset(32769);
r.x.advance(32769, 384, 0.9995, 0.00025);
r.x.measure(32769);
const {a,n} = c.arrays.energy;
const values = new Float64Array(r.mem.buffer,a,n);
console.log(values[2],r.log);
```

Each instance owns fresh zeroed memory. A typed array view shares that memory. An additional call can update values visible through the same view. The module exports `memory` and the named functions. Helpers stay private. The manifest's offsets apply to that build. Pass `{read:name=>...}` for local imports, `{cache:E.createCompileCache()}` for project isolation, `{simd:false}` for scalar output or `{optimize:false}` for reference execution.

## Native builds

Install [WABT 1.0.39](https://github.com/WebAssembly/wabt/releases/tag/1.0.39) and [Zig 0.14.1](https://ziglang.org/download/) separately. Set `WABT_ROOT` to the unpacked distribution with `bin`, `include` and `share/wabt/wasm2c`. Put `zig` on PATH or set `ZIG` to its absolute executable path. The tools are only needed on the build machine. See [component notices](../THIRD_PARTY_NOTICES.md) before distributing builds.

```powershell
node tools/eid.js native benchmarks/oscillator.eid oscillator.exe simulate --O3
.\oscillator.exe 32769 384
node test/native.js
```

The example initializes 32,769 damped oscillators, advances 384 times, computes the Euclidean norms and sums them in index order. The expected output on the tested Windows x64 machine is `158792.89422104627`. A program takes the function arguments in declaration order. Pass signed decimal 32-bit integers, 0 or 1 for booleans and floating-point values for numbers. The executable prints a scalar result, or nothing for a void function. Argument errors, failed contracts and traps exit unsuccessfully. An out-of-range array access reports its source location on standard error once per line and uses the compiler's existing sentinel slot.

`native` lowers control flow and checked fallbacks through wasm2c. Eligible double loops also compile directly to C from the typed loop representation. Zig's Clang and linker compile the combined program, runtime and driver. No interpreter, Node process, browser or separate Wasm file is required at runtime. The executable retains Wasm linear memory, call-depth protection and bounds checks. Only Windows x64 was exercised. Rebuild for the intended host.

| Native flag | Behavior |
| --- | --- |
| `--O0` | EIDOLON reference lowering and compiler optimization level 0 |
| `--O1` | EIDOLON loop optimizations and Clang level 1 |
| `--O2` | Default EIDOLON optimizations and Clang level 2 |
| `--O3` | EIDOLON loop optimizations and Clang level 3 |
| `--Os`, `--Oz` | EIDOLON optimizations with increasing Clang emphasis on size |
| `--libm` | Explicitly allow platform library rounding for imported exp, ln, pow and atan2 |

The driver disables fast math and floating-point contraction at all levels. Built-in literal squares use multiplication at optimized levels. Remaining platform math imports require `--libm`. An unoptimized square can therefore require this option. WebAssembly hosted in Node uses its original Math functions. Numeric agreement does not imply preservation of NaN payload bits. The watchdog for long while loops uses the host clock in Node and the C runtime clock in native builds. Use a function budget when a repeatable work limit matters.

## Headless applications

The [orders example](../examples/orders.eid) reads one item and quantity per line, rejects malformed orders and prints a summary. Run it from PowerShell after setting up the same tools as for a numerical build.

```powershell
node tools/eid.js native examples/orders.eid orders.exe --app --O2
"Coffee,2.50`nTea,4`nInvalid" | .\orders.exe --stdin --steps 2 -- "Friday orders"
node test/native-app.js
```

The executable initializes once and runs the requested number of simulation steps, defaulting to zero. This example reports two accepted orders, one rejection and 6.50 units on each tick. Pass `--stdin` to supply UTF-8 input. Without it, `read_stdin()` returns empty text. Arguments after `--` are data. The program can also use structs, enums, globals, arrays, functions, contracts, log interpolation and the regular simulation code. The unshared host executes `together` serially. Choosing `--app` includes the platform math library for the regular engine imports. The build summary lists them.

The supported standard operations are `arg_count`, `argument`, `read_stdin`, `char_count`, `substring`, `trim`, `line_count`, `line_at`, `part_count`, `part_at`, `is_number` and `parse_number`. Input uses the engine's text heap and 128 distinct non-ASCII character limit. On Windows the host normalizes external text to NFC. Use NFC input on other platforms. Only Windows x64 has been tested.

The host runs without a window or renderer. Unsupported standard operations, persistent saves, asset loading and foreign modules are rejected during compilation. The standalone host has fixed object and text capacity. It reports capacity failures and has no recovery snapshots, automatic growth or garbage collection. Use `eid run` or `eid build FILE.eid OUTPUT.cjs` for the full Node host.

## Supported kernel code and ABI

Kernel files contain constants, scalar arrays, functions and local file imports. Functions require scalar parameter types. Results are scalar or void. Use local variables, arithmetic, comparisons, conditions, counted loops, while loops, recursion, assertions, integer parameter ranges and loop budgets. Numeric built-ins include abs, sqrt, floor, ceil, round, fract, min, max, sq, cube, sign, clamp, mix, int, num, exp, ln, pow and atan2. Engine state, implicit libraries, text, asynchronous operations, foreign declarations and game blocks are rejected. Calls share the ordinary compiler's type and physical-unit rules.

| Value | Representation |
| --- | --- |
| num | Binary64, eight bytes |
| int | Signed i32, four bytes |
| bool | i32, zero or one |
| f32 array | Four-byte storage with double computation |
| byte array | Unsigned byte storage with integer computation |

Wasm memory is little-endian. Only use indices below the advertised length. The extra slot reserved by the compiler belongs to its error handling. A bare embedding must supply the manifest's `env` imports. The supplied Node host handles math and the `past(line,index,length)`, `contract(index)` and `busy(line)` diagnostics. Scalar arithmetic without imports can be instantiated directly with `new WebAssembly.Instance(module)`.

## How the compiler chooses a loop

The [speed lab report](SPEED-LAB.md) covers ordered grouped sums, guarded neighboring reads, controls for individual passes and the optional loop report. It also measures simulation, host calls and recovery copies.

The compiler tracks writes per binding. For a nonnegative, immutable integer counter advancing by one, it can compare the upper limit to all relevant array lengths once. The innermost useful loop gets priority, which limits duplication of nested loops. Invalid ranges retain the original checked path.

The vector pass accepts small straight-line loops with disjoint FP64 array elements at the exact induction variable. It lifts the already lowered scalar operations into two-lane WebAssembly instructions. Repeated reads can reuse the latest value in a vector local until the next store. Operations keep their order within each element. A final unpaired element runs the original loop. Shifted indices, escaping scalar writes, calls, control flow, budgeted loops, shared workers and unsupported instructions prevent this transformation. For other cases, the existing scalar optimizations remain available.

The WebAssembly and native backends share a small single-assignment representation. It records binary64 inputs, constants, arithmetic and final stores for each element. For an independent, repeated update with both loops starting at zero and a fixed inner limit, WebAssembly can keep a group of elements in registers across all time steps. The original loop handles the remainder. `--scalar` disables the packed and tiled WebAssembly paths. The executable uses a separate guarded native helper per eligible loop. It passes disjoint arrays to Clang and falls back when the range is invalid. The helper is limited to four invariant parameters and 128 sites per module. Use `--O0` to disable these optimizations.

The `stats.optimizations` fields count sites in generated code. `vectorized` counts packed loops, `tiled` counts repeated updates moved into registers, `forwarded` counts reused array values, `squares` counts literal square substitutions and `hoisted` counts checks moved by scalar loop versioning. The native build result gives the number of helpers in `nativeLoops`. The counts do not measure how often a path runs. See the [second comparison](NATIVE-RESULTS.md).

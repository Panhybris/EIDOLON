# Compiler measurements on Windows x64

The standard compiler reduced the median time for the damped-particle update from 77.53 ms to 13.95 ms on one machine. Optimized C++ completed it in 4.94 ms. The two compiler changes with the clearest benefits were moving range checks out of the inner loop and emitting two-lane instructions for independent elements. The [kernel target](NUMERICAL.md) also reduced compilation and startup work for numerical modules.

## What was measured

Baseline commit `e3bd57076c66549b4e94c87816b4c98b09ab761e` and the compiler at `0742618` ran identical [EIDOLON source](../benchmarks/particles.eid). The benchmark adds exports to the ordinary game module only to call those same functions directly. The original build runs with its normal optimizations enabled. The scalar build includes the new range and square optimizations with SIMD disabled. The standard and numerical builds enable SIMD.

Hardware was an AMD Ryzen 5 240 with Radeon 760M, 12 logical CPUs, Windows x64 10.0.26300, Node v24.19.0 and V8 13.6.233.17-node.51. The [C++ comparison](../benchmarks/particles.cpp) used Zig 0.14.1's Clang with `-O3 -march=native -ffp-contract=off -fno-math-errno -std=c++17`. All arithmetic in this workload is binary64. Both implementations update velocity before displacement, use the same initial conditions and coefficients and compute square roots of the same sums of squares.

Each of nine independent processes per configuration performed two warmups followed by three measurements. The harness rotates process order. Results below are the median of per-process medians and the median absolute deviation in milliseconds. Each sample advances 32,769 particles 384 times. The separate norm benchmark measures 384 calls on that final state. The C++ norm calls use an indirect function pointer to prevent removal of repeated writes. Reset and result verification are outside both timers. See [all timing samples](../benchmarks/results/particles-win64.json).

| Execution path | Particle update | Norm calculations |
| --- | ---: | ---: |
| Original compiler, WebAssembly | 77.53 ± 4.19 | 48.77 ± 0.96 |
| Revised compiler, scalar WebAssembly | 25.05 ± 0.90 | 50.07 ± 0.82 |
| Revised compiler, standard WebAssembly | 13.95 ± 0.98 | 25.38 ± 0.36 |
| Numerical module, WebAssembly | 11.09 ± 0.14 | 25.22 ± 0.75 |
| Native C++ reference | 4.94 ± 0.69 | 13.16 ± 0.15 |

The standard build improved the two medians by factors of 5.56 and 1.92. Scalar norm time increased by 1.30 ms. Literal-square lowering alone showed no clear speed benefit on this host. It enables the packed norm loop. The raw timing file labels C++ as `native`. The EIDOLON executable has a separate launch test below.

Every timed EIDOLON sample was checked element by element against an independent JavaScript implementation. The C++ executable computed a 32-bit checksum over all bytes of each final array for each sample. All three checksums matched (2599206182, 2597063115, 3239829039). This is a lower assurance check than a full byte comparison. The compiler tests also exercised 60 generated array programs against the unoptimized path.

## Compilation, loading and memory

Each process also measured a cold compile, one exact cache hit and one edited compile changing the step coefficient from 0.125 to 0.25. Parse and emission times are instrumented subsets of the cold build. Times below are medians in milliseconds. The module timer constructs a WebAssembly.Module. The startup timer separately measures the normal host's setup including its own module construction, or kernel instantiation with an already constructed module. These timings overlap and should be read separately.

| Metric | Original | Revised standard | Numerical module |
| --- | ---: | ---: | ---: |
| Load Node compiler and sources | 35.80 | 37.09 | 36.01 |
| Cold compile | 302.06 | 300.67 | 35.58 |
| Parse, including selected libraries | 122.85 | 122.78 | 6.80 |
| Emit module | 27.01 | 27.16 | 1.79 |
| Exact cache hit | 1.43 | 1.54 | 0.69 |
| Recompile after edit | 106.77 | 111.59 | 6.16 |
| Construct Wasm module | 0.66 | 0.70 | 0.36 |
| Host setup | 2.52 | 2.48 | 0.42 |
| Functions | 134 | 134 | 3 |
| Module bytes | 101,875 | 101,966 | 1,222 |
| Initial 64 KiB memory pages | 299 | 299 | 13 |
| Process peak RSS in KiB | 157,656 | 157,884 | 60,660 |

The standard module grew by 91 bytes. Its median edited build and cache-hit time increased slightly. The small target avoids parsing game libraries and emitting the world, rendering and physics callbacks. The current Node loader still reads the source files. Peak RSS includes the benchmark, compiler, host, execution and reference arrays.

## Standalone executable

The [launch harness](../benchmarks/launch.js) measured process creation through exit for [simulate](../benchmarks/oscillator.eid). The nonempty run includes reset, 384 updates, **one** norm pass, a serial reduction and printing. The source path starts Node, compiles the numerical module and runs it. The executable was already compiled ahead of time. This test answers how long a one-shot command takes. It cannot establish which backend is fastest inside a long-running process.

| Invocation | EIDOLON executable | EIDOLON from source |
| --- | ---: | ---: |
| Empty input | 36.17 ± 1.57 ms | 188.67 ± 4.88 ms |
| 32,769 particles, 384 steps | 95.41 ± 3.35 ms | 225.46 ± 4.74 ms |

All nine runs returned 158792.89422104627 for the simulation and zero for the empty case. The O3 executable was 190,976 bytes. One build took 1,743 ms with the toolchain cache already populated. First-time Zig runtime compilation can take much longer. See [launch samples](../benchmarks/results/launch-win64.json) and the [build record](../benchmarks/results/build-win64.json).

## Architecture and inspection

- `src/parser.js` tokenizes JavaScript strings into source-positioned tokens and builds an object syntax tree. The compiler gathers local imports, caches parsed trees, binds declarations and tracks writes. `src/units.js` supplies dimensional reasoning. `src/compiler.js` handles type inference, effects, contracts, shared-loop checks, integer ranges and typed expressions.
- Expressions lower to structured instruction lists, locals, blocks and labels. `src/wasm.js` resolves labels and emits Wasm. The earlier compiler already paired independent searches, unrolled small loops, hoisted selected checks and specialized byte fills and strides. Local scalar values and vector components use registers in this representation. Game state uses linear memory and property columns. `src/keep.js` manages snapshots, migration and save data. `src/hands.js` provides workers.
- Node runs the module through V8. There is no EIDOLON expression interpreter in the measured loop. The Node host and `src/standard.js` still provide services such as I/O and some numerical operations. `src/glsl.js` targets paint shaders. The separate Vulkan renderer provides no automatic GPU execution of these arithmetic loops.
- The previous compiler lost the inner range proof because a dynamic outer loop reserved the only versioning slot. The revised compiler prioritizes the innermost useful proof. For the packed update, two loads and two stores cover each pair. The second displacement read and the reread of the just-written velocity are forwarded.
- WABT disassembly showed `v128.load`, `f64x2.mul`, `f64x2.sub`, `f64x2.add`, `v128.store` and `f64x2.sqrt`. V8 TurboFan's x64 output for advance showed `vmovdqu`, `vmulpd`, `vsubpd` and `vaddpd`. The separate scalar AOT executable contained `vmulsd`, `vaddsd` and `vsqrtsd`. Its imports were operating system and C runtime libraries.
- The existing Mandelbrot, five-planet and prime programs gave 21523797, 34.95918884122379 and 148933 on the original and revised compilers and on the numerical target. These controls do not establish a general speedup.

Only this CPU and software stack were measured. Background activity was uncontrolled. The reported deviations quantify the observed spread. There are no hardware-counter, energy, graphics, other-architecture, formal-verification or universal language-performance claims. The current target reuses Wasm lowering and Clang. A general SSA optimizer, automatic GPU scheduling, differentiation, PGO, and an optimization search system remain outside this implementation.

## Repeat the experiment

Set up the two optional build tools as described in [Numerical modules](NUMERICAL.md). Use a new directory for the baseline. Run these commands from a checkout containing this change.

```powershell
git clone --no-hardlinks --no-checkout . ../eid-compiler-baseline
git -C ../eid-compiler-baseline checkout --detach e3bd57076c66549b4e94c87816b4c98b09ab761e
& $env:ZIG c++ -O3 -march=native -ffp-contract=off -fno-math-errno -std=c++17 benchmarks/particles.cpp -o reference.exe
node benchmarks/profile.js --base ../eid-compiler-baseline --scalar --kernel --native ./reference.exe --runs 9
node tools/eid.js native benchmarks/oscillator.eid oscillator.exe simulate --O3
node benchmarks/launch.js ./oscillator.exe 9
node benchmarks/run.js
node tools/eid.js kernel benchmarks/particles.eid particles.wasm reset advance measure
& "$env:WABT_ROOT/bin/wasm2wat.exe" particles.wasm -o particles.wat
node --no-liftoff --print-wasm-code-function-index=2 benchmarks/profile.js --sample . kernel
dumpbin /disasm oscillator.exe
```

The V8 command selects the current advance function index. Check the imports and function order again if the source changes. The compiler profiling hooks are scoped to a disposable child process.

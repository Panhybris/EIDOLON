# Compiler, runtime and desktop measurements

The Node-API game package measurements and reproduction commands below apply to revision `758729a`. See [the current native game guide](COMPILER-LAB.md) for the in-process Film target.

[Build and usage guide](COMPILER-LAB.md) · [machine-readable results](../benchmarks/results/overhaul-win64.json) · [distribution review](COMMERCIAL-REVIEW.md)

The comparison starts at 6c56e9c on the isolated compiler branch. The final compiler run used feaca67. Windows x64, Ryzen 5 240, Node 24.19.0, RTX 5050 Laptop GPU, WABT 1.0.39 and Zig 0.14.1. Other applications were active. The machine was neither pinned nor isolated. All pairs below are **median / p95 in milliseconds** unless labeled otherwise. Quantiles use nearest ranks. Do not combine CPU, presentation or renderer measurements into a single speed claim.

## Native processing versus optimized C++

Both sides use Zig's Clang at O3, strict floating point, no contraction, and the same Windows timer. The C++ reference already fuses the point operations and accumulates receipts in a single ordered pass. Neither side times setup, validation or startup. The shared driver changes one input each iteration, checks every point and every depot after each timed batch against scalar formulas, and compares observed results across builds. Each run has 120 measured samples per column, alternating process order with ten warm-up batches per launch.

| Run and work per sample | C++ | Earlier native | Revised native |
|---|---:|---:|---:|
| A · 20 updates of 65,537 points | 1.395 / 2.754 | 2.299 / 3.688 | 1.400 / 2.632 |
| B · same animation | 1.267 / 1.872 | 2.057 / 3.196 | 1.246 / 1.682 |
| A · 300 settlements of 6,143 fares across 73 depots | 1.707 / 2.056 | 5.894 / 7.521 | 2.083 / 2.756 |
| B · same settlements | 1.683 / 2.115 | 5.620 / 7.184 | 1.744 / 2.150 |
| Executable bytes, both workloads | 186,368 | 192,512 | 192,000 |

Point animation reached roughly the C++ median in these two runs. Ordered totals were still 4–22% slower. C++ and native builds use different startup and memory arrangements. These are two processing workloads, not a C++ port of the whole game. Warm toolchain build observations are recorded individually in the JSON. The first cold C++ toolchain run took 10.66 s. Build cache state dominated those timings.

**Experiments.** Naive fusion discarded the iterator's fixed binding. Wasm animation slowed to 10.863 / 15.278 against an initial 2.613 / 4.709. Restoring that proof allowed vectorization. One subsequent paired run changed 2.500 / 3.538 to 1.559 / 2.337 and 634 bytes to 440. A later temporary-slot pass reused three slots, with 2.323 / 3.524 before and 1.776 / 3.119 after. Code size stayed at 440 bytes.

| Native experiment | Point updates | Fare settlement | Outcome |
|---|---:|---:|---|
| Fused with original offsets | 3.736 / 7.186 | 6.581 / 10.301 | Regressed against 2.476 / 4.717 on the same run |
| 64-byte offsets | 2.409 / 3.994 | 5.743 / 8.242 | Small, inconsistent gain |
| Direct ordered reduction | 2.562 / 3.940 | 2.051 / 2.681 | Kept the reduction and its disjointness proof |
| Peel to aligned host pointer | 2.870 / 5.015 | 1.917 / 3.190 | Removed the prefix |
| 512-byte offsets | 1.470 / 3.255 | 2.162 / 4.134 | Retained for large native numeric columns and repeated above |

## Memory and physics

The contact workspace stores two points with eleven binary64 values each. At 4,096 entity slots it holds 360,448 values, formerly 524,288. This removes **1,310,720 bytes** or 20 Wasm pages. The extra bounds guard remains in both versions. Construction, warm starting, solving, restitution, contact caching, hit reporting, body impact and science readers share those offsets. Durable contact keys and impulses retain the original save format.

The 180-body drop scene exercised one- and two-point manifolds, including warm impulses. The differential test compared every field over 240 ticks and continued from the old-layout save halfway through. Forty alternating 48-step solver samples measured 27.402 / 31.203 at stride 16 and 27.440 / 33.253 at stride 11. Median was essentially flat and p95 was worse. The tighter layout is a memory improvement.

| Application | Linear bytes before → after | Wasm bytes before → after | Typed array slices in 120 warmed ticks before → after |
|---|---:|---:|---:|
| Contact yard | 18,808,832 → 17,498,112 | 104,053 → 104,065 | 3,060 → 0 |
| Citadel | 18,939,904 → 17,629,184 | 137,250 → 137,262 | 2,600 → 0 |

Only Uint8Array and Int32Array slice calls are counted. The measured allocation volume from those calls was 14,452,580 and 14,394,160 bytes before pooling. Other arrays, wrappers and runtime allocations still occur. Each warmed run used one 720,896-byte rewind arena with 89 reuses. Escaping public snapshots still get independent storage.

Cold-span skipping cut median snapshot bytes from 720,829 to 163,773 and from 717,908 to 106,628 respectively. Citadel host p95 rose from 0.561 to 1.012 ms. Sparse checkpoint scanning is enabled only with an explicit memory budget. The save encoder retains the 64-byte occupancy map. Forty contact-yard saves took 19.185 / 22.138 before and 3.878 / 5.505 after. Both produced the same 115,432 bytes. SHA-256 was `a0b70f73860fa8c3678048b22624c944d84241718dd7cfe4dbdf3d3a2661bf35`.

Citadel's release plan reports 9,682,944 temporary, 7,847,936 persistent, 878 static and 97,426 slack bytes. The fixed instance buffer, particle pool and coroutine frame defaults were retained for compatibility. At default settings their payloads are 3,932,160, 720,896 and 524,288 bytes respectively, excluding guards and coroutine metadata. The scratch test shares more than 512 KiB between two leaf functions. Frame clearing costs scale with the declared size. No universal scratch speedup is claimed.

The optional component experiment read 32 fields from each of 64 active entities in a 4,096-slot world over 120 warmed ticks. A dense numeric array reserved 18,546,688 bytes for the application. Sparse rows reserved 17,563,648, saving 983,040 bytes. Timings were 0.062 / 1.022 ms dense and 0.071 / 0.655 ms sparse. The extra lookup increased the median. The plain dense layout remains appropriate for ubiquitous data.

## Compilation and application replay

Each source gets its own process. Cold means a new compiler cache within the running process, not a new Node launch. The edit adds one initialized global. Times cover eleven repetitions per column, so p95 is the slowest sample. Each application warmed for 60 ticks and ran 360 measured ticks followed by 120 allocation probes. CPU frame time includes simulation and render-command generation only.

| Sequential comparison | Cold | Edited | Identical source | CPU frame | Peak process KiB |
|---|---:|---:|---:|---:|---:|
| Contact yard before | 592.99 / 1070.31 | 217.72 / 363.94 | 2.40 / 9.19 | 0.815 / 4.129 | 411,528 |
| Contact yard after | 261.91 / 1024.75 | 151.02 / 244.80 | 3.05 / 4.25 | 0.594 / 1.168 | 358,232 |
| Citadel before | 448.99 / 1090.46 | 265.11 / 393.34 | 11.05 / 33.04 | 0.198 / 2.293 | 417,972 |
| Citadel after | 269.19 / 585.08 | 141.27 / 208.31 | 3.74 / 5.01 | 0.141 / 0.580 | 427,628 |

The absolute times varied heavily. In the first baseline and an earlier final pass, Citadel cold medians were 167.23 and 300.97 ms and contact-yard cold medians were 133.45 and 237.29 ms. Evidence is insufficient to claim an overall cold-build, simulation or process memory win. All seven runs of each application matched the corresponding final save digest.

- A separate 300-helper edit benchmark measured 19.94 / 27.17 before and 17.50 / 22.54 after. A later run measured 37.59 / 52.24 and 27.80 / 32.83. Three hundred independent helper bodies were reused. The initial cache attempt measured 24.65 / 34.62 and did not establish a speedup.
- Twenty edits among four unrelated open files issued 80 diagnostics publications before and 20 after, at 89.36 / 111.37 and 76.15 / 100.46 per edit. Imported-file edits still refreshed consumers. A type inference probe used to discard a newly generated function. The cross-file regression test now validates the module.
- Opt-in CPU training chose release for the five-tick point sample at 1.891 / 3.796 versus scalar 2.656 / 5.512. Six-tick height filtering measured 3.136 / 5.304 release, 4.152 / 6.337 scalar, and 7.888 / 9.658 with checked offsets. Every training batch was checked against development memory and logs. These are training measurements and do not establish held-out gains.

## A native graphical game

The Windows x64 release module was 478,720 bytes, compared with a 137,262-byte Wasm module and a 2,944,512-byte development module. Node, .NET, drivers, shaders and engine files are separate. At the same compiled default seed 77003, Citadel host CPU frame times were 0.092 / 0.465 in Wasm and 0.125 / 0.501 in native code. The Node-API callback path cost more on this scene. Native stays opt-in. The first comparison used mismatched initialization seeds and was discarded. Duplicating Node's external buffer transfer flag caused a teardown crash and was removed. The test rechecks detached buffers, exceptions, independent instances and process exit.

Two 390-frame runs per variant used 1280×720, one sample per pixel, RTX 5050 Laptop GPU, in Wasm/native/native/Wasm order. A local measurement build printed the existing frame and submit-wait values immediately after the frame timer stopped. Exclude 30 warm-up frames from each run. Scripted inputs were `4:87:down,55:87:up,88:32:tap,112:74:tap,150:116:tap,240:120:tap`. The first run used the wrong input field order and is retained as an idle control only.

| Scripted metric | Wasm launcher | Native launcher |
|---|---:|---:|
| Renderer ms, 720 frames | 8.055 / 9.590 | 8.134 / 9.654 |
| Submit and wait ms | 5.513 / 6.861 | 5.409 / 6.778 |
| CPU percent of one logical core | 45.9 / 96.6 | 48.9 / 106.2 |
| Device GPU percent | 99 / 100 | 99 / 99 |
| Combined private commit MiB | 410.6 / 412.6 | 409.8 / 411.7 |
| Combined working set MiB | 292.6 / 297.2 | 292.7 / 297.0 |
| Highest sampled working set MiB | 297.6 | 300.1 |

CPU, private bytes and working set combine only the launcher and renderer. These were 42 live Windows process samples per variant. GPU utilization came from nvidia-smi and includes other applications. Submit and wait is wall time, not a GPU timestamp. Neither process private bytes nor working set identifies physical commitment for a specific Wasm region. The idle controls measured 7.824 / 9.293 and 7.788 / 9.354 renderer ms. The final separate 90-frame native smoke run under heavier load measured 29.241 / 31.07 ms with renderer peak working set 252,682,240 bytes and 1,841,424 managed bytes allocated. A separate 60-frame engine test measured 29.245 / 58.47 ms. Compare like runs only.

## Reproduction

Use an isolated checkout of 6c56e9c as BASE. The current benchmark files read the same source program against each compiler. Run in the revised checkout with the native prerequisites from the [build guide](COMPILER-LAB.md).

```powershell
node benchmarks/contact-pairs.js
node benchmarks/components.js
node benchmarks/save-cycle.js BASE
node benchmarks/save-cycle.js .
node benchmarks/compiler-cycle.js BASE
node benchmarks/compiler-cycle.js .
node benchmarks/overhaul.js BASE examples/citadel_slice.eid
node benchmarks/overhaul.js . examples/citadel_slice.eid
node benchmarks/overhaul.js BASE benchmarks/contact-yard.eid
node benchmarks/overhaul.js . benchmarks/contact-yard.eid
node benchmarks/scene-work.js out/comparison BASE
node tools/eid.js build-game examples/citadel_slice.eid out/citadel --native --release
node test/native-game.js out/citadel
node out/citadel/play.cjs --headless --size 1280x720 --spp 1 --bench 390 --script "4:87:down,55:87:up,88:32:tap,112:74:tap,150:116:tap,240:120:tap"
```

The standard renderer prints whole-run medians and p95, including startup frames. For the host-only native comparison, set `EID_BENCH_SEED=77003` and supply the matching game.node as the third argument after the compiler root and game source. Check the digest before interpreting times. The headless benchmark does not include presentation or GPU work.

## Remaining boundaries

The typed SSA and lifetime passes are scoped to proven numerical blocks and scratch frames. The optional component table covers numeric fields. Full-program alias analysis, arbitrary component schemas and general CPU/GPU migration remain open. The profiler selects verified CPU variants. It cannot infer an equivalent GPU implementation. Project workers compile independent requests. Edits to effectful functions still require semantic analysis. Tick-level debugging and transactional reload target isolated simulations. Save migration can refuse a lossy schema change. See the [commercial review](COMMERCIAL-REVIEW.md) for outstanding platform and patent checks.

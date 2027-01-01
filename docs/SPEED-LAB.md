# Speed lab results for ordinary programs

The compiler now does one ordered scan for a narrow class of grouped sums. It can also check an entire range of neighboring array reads once and process independent outputs in pairs. On the two applications here, turning those passes on sped up complete headless ticks by **3.62×** and **1.58×** respectively. The tests include ordinary recovery snapshots. Neither optimization matched the Citadel scene in the instrumented run.

## What shipped

* [Depot receipts](../benchmarks/dispatch.eid) changes one of 6,143 fares per tick and computes 73 totals. The compiler clears just the destination range to positive zero. It checks each signed integer key with one unsigned comparison and adds its binary64 value only if it belongs to a depot. Every depot sees exactly its original addition order. Duplicate tickets remain separate.
* The grouping rule requires distinct, nonoverlapping arrays, literal counts, a zero initializer, one conditional addition and a final store. The cost limits are conservative heuristics of 8 through 4,096 groups and at least 32 items. Unknown bounds, conversions, other effects, a visible running total or early exits retain the original scan. No persistent index or extra save state is needed.
* [Height filter](../benchmarks/filter.eid) changes a sample on each tick and smooths 131,071 outputs with a five-point filter. The compiler proves the lower limit from the fixed start and computes the tightest upper limit from all participating lengths and constant shifts. It checks the unmodified limit before converting the cursor to bytes. A failed guard runs the original checked loop from the original start. A final unpaired value uses that same loop. Shifted destinations and inputs overlapping a write are excluded. Both the scalar and SIMD paths preserve the arithmetic tree.
* Budgets, suspended code and shared user loops exclude these rewrites. Immutable explicitly typed integers now retain range information from safe integer initializers. Writes in match arms invalidate that information. In the supplied planets comparison both versions now prove 72 accesses with no dynamic check sites. The earlier explicit declaration had 62 checked sites. Its wall time did not improve consistently.
* The compiler emits the grouped loop in the common backend. The shifted-read fast path currently targets ordinary and numerical WebAssembly builds. Native builds retain their checked code for these shifted reads. See [separate native results](NATIVE-RESULTS.md).

## Measured application performance

[Raw samples](../benchmarks/results/workloads-win64.json) come from AMD Ryzen 5 240, Windows 10.0.26300 x64, Node 24.19.0 and V8 13.6.233.17-node.51. The original comparison is `stock` at `88990309`. The branch before these two passes is `before` at `30e5b07`. Compiler `6275bb0` runs in three configurations. `off` disables the grouping and neighborhood passes. `scalar` enables both with Wasm SIMD off. `enabled` uses the ordinary defaults.

Each workload and configuration ran in five independent processes in rotating order with six warmup batches and 21 measured batches each. A hot batch calls the exported function 12 times. A tick batch takes 24 complete steps with changing input. These times are milliseconds, using medians of process medians and the 95th percentile of all 105 measured batches. Memory is the highest process peak in MiB, including the compiler and harness.

| Program | Variant | Hot | Hot p95 | Ticks | Ticks p95 | Wasm bytes | Peak MiB |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Receipts | stock | 4.99 | 9.15 | 14.01 | 22.76 | 101249 | 167.29 |
| Receipts | before | 4.47 | 7.13 | 14.05 | 21.49 | 101249 | 162.17 |
| Receipts | off | 4.73 | 6.47 | 14.06 | 20.08 | 101249 | 173.65 |
| Receipts | scalar | 0.08 | 0.19 | 3.86 | 8.84 | 101201 | 167.64 |
| Receipts | enabled | 0.08 | 0.17 | 3.88 | 7.30 | 101201 | 176.31 |
| Filter | stock | 6.78 | 10.12 | 21.61 | 27.11 | 101753 | 207.82 |
| Filter | before | 6.84 | 9.99 | 20.41 | 27.79 | 101753 | 208.73 |
| Filter | off | 6.71 | 9.06 | 19.11 | 26.41 | 101753 | 206.68 |
| Filter | scalar | 5.39 | 6.19 | 17.51 | 22.96 | 101641 | 212.01 |
| Filter | enabled | 2.85 | 4.13 | 12.10 | 18.05 | 101667 | 211.03 |

The isolated functions improved by 56.63× and 2.36× over the disabled build. Those numbers overstate the improvement in a complete application. All variants finished with identical checksums for the selected buffers and the same tick count. The [independent JavaScript calculations](../test/workloads.js) check every total and filtered value for 13 ticks in three modes. The other tests compare memory bytes directly, treat NaNs by numerical semantics, cover out-of-range diagnostics and verify save and rollback behavior.

An earlier five-run trial before the final profiling-hook fix measured 19.04 to 4.58 ms for receipts and 25.53 to 14.57 ms for the filter, or 4.15× and 1.75× for complete ticks. The table uses the rerun on the committed compiler. Absolute timings varied appreciably on this shared machine. Peak process memory was slightly higher with both passes enabled. Cold filter compilation also rose from 276 to 302 ms in the rerun. These tests establish no general compile-time benefit.

The table below gives median milliseconds. Parsing and emission are included in cold compilation. The cache hit repeats the same source. The edit changes a single increment. Module construction is timed separately, and startup includes constructing the headless host and its own module. The first call is outside the repeated batches.

| Program | Variant | Cold | Parse | Emit | Cached | Edit | Module | Startup | First call |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Receipts | before | 279.52 | 119.50 | 18.79 | 1.76 | 102.35 | 0.84 | 2.35 | 2.15 |
| Receipts | off | 288.10 | 111.19 | 20.40 | 1.98 | 103.28 | 0.81 | 2.73 | 2.05 |
| Receipts | enabled | 279.03 | 113.34 | 18.81 | 1.90 | 103.64 | 0.85 | 2.86 | 0.12 |
| Filter | before | 280.56 | 112.94 | 18.97 | 1.99 | 97.13 | 0.67 | 2.99 | 2.11 |
| Filter | off | 275.93 | 118.68 | 19.02 | 1.79 | 104.61 | 0.71 | 3.68 | 2.43 |
| Filter | enabled | 302.39 | 128.13 | 19.46 | 1.87 | 104.26 | 0.71 | 3.53 | 1.22 |

## Where the rest of the tick goes

A separate instrumented pass used 60 warmup ticks and 360 measured ticks. Step and snapshot times are totals in milliseconds. Standard host calls include live scene commands. Their measured time and the recovery copies overlap the step times. The headless render column covers the extra exported render call in the scene profile. It does not include GPU work.

| Program | Step total | Step p95 | Snapshots total | Copies | Standard calls | Host total | Headless render |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| dispatch | 60.22 | 0.58 | 35.65 | 60 | 0 | 0.00 | 0.00 |
| filter | 191.90 | 1.58 | 69.12 | 60 | 0 | 0.00 | 0.00 |
| citadel | 131.28 | 1.79 | 69.08 | 60 | 14762 | 20.62 | 1.35 |

Both eligible loops ran on all 420 ticks including warmup, with no fallback on these inputs. The guarded filter tests exercise failing guards and partial writes separately. The grouping pass reduced the loop instruction count in bytes by 47 and the filter added 230 bytes of instructions. Local declarations, section sizes and profiling calls are excluded from those two deltas.

## Supplied probes and rendered control

Five fresh runs of each supplied probe on the specified stock revision reproduced the main findings. The supplied manual grouping comparison gave a 69.32× microbenchmark gain and 4.96× for the complete synthetic tick. The hand-written three-point guard and SIMD variant gave 2.76×. These manual comparisons motivated the independent programs above. The supplied archive and scripts remain local. See [measured probe medians and renderer samples](../benchmarks/results/lab-win64.json).

Clearing only touched navigation cells made nearby searches 5.51× faster and cross-map searches 1.10× faster. Dense search was slightly slower. Citadel took 8.49 ms per 24 ticks with the normal reset and 9.11 ms with the sparse reset. The original reset remains in production. Incremental snapshots, dirty-state tracking, precomputed indexes and worker changes to the execution strategy remain experiments. This patch leaves the save format and recovery algorithm unchanged.

A local instrumented renderer copy logged the existing frame stopwatch and `g.lastMs` at `frameTimes.Add(ms)` in `film/src/LiveHost.cs`. On the RTX 5050 Laptop GPU the median rendered frame was 15.97 ms, including 13.08 ms from the last Vulkan submit through the CPU fence wait and reset. The respective p95 values were 17.90 and 14.68 ms. These are elapsed times with 30 warmup and 360 measured frames, using 1280×720 and one sample per pixel. The fence interval includes driver and synchronization overhead. No hardware timestamp queries or frame-rate improvement are claimed. No instrumentation was added to the shipped renderer.

## Controls and reproduction

Use `--no-grouping` or `--no-neighborhoods` with `check`, `build` or `kernel`. Use `--scalar` to omit SIMD or `--O0` for reference lowering. The JavaScript options are `grouping:false`, `neighborhoods:false`, `simd:false` and `optimize:false`. Set `loopReport:true` in a developer session to read `game.loopReport` after execution. Each accepted site's `hits` counts invocations, including guard failures. Its fallback fraction is `fallbacks / hits` when hits is positive. Rejected sites report a static reason. Normal modules have no counter callbacks. The original bounds counters are compile-time site counts.

Point the two comparison paths below at separate checkouts or source archives. The benchmark loads their compilers in separate processes. The renderer tests require the local shader compiler and .NET SDK.

```powershell
node tools/eid.js check benchmarks/dispatch.eid --loop-report
node tools/eid.js check benchmarks/filter.eid --loop-report --scalar
node benchmarks/workloads.js --stock ../eid-88990309 --base ../eid-30e5b07 --runs 5
node benchmarks/run.js
node test/workloads.js
node tools/eid.js test
node tools/eid.js fuzz 713 60 120
node tools/build-studio.js
node test/engine3d.js --gpu
node tools/eid.js play examples/citadel_slice.eid --headless --size 1280x720 --spp 1 --bench 390 --seed 31337
```

With the supplied speed lab unpacked separately, run these two commands five times with a fresh process for each invocation.

```powershell
node ../speed-lab/EIDOLON-Speed-Probes.cjs ../eid-88990309 --ticks --json
node ../speed-lab/Citadel-Check.cjs ../eid-88990309 --json
```

# Native Film and scene workload measurements

Windows x64, Ryzen 5 240, RTX 5050 Laptop GPU, Zig 0.14.1, WABT 1.0.39, .NET 11 and Node 24.19.0 for the compiler. The baseline is `758729a`. [Raw measurements](../benchmarks/results/film-native-win64.json) include intermediate and unsuccessful trials. [Build instructions](COMPILER-LAB.md) cover the standalone player. No downloaded dependency was added.

## What ran

Film loaded Citadel from `game.dll` in the same process as the Vulkan renderer. The package contained no Node binary, JavaScript launcher, Wasm module or Node extension. PE import tables for the DLL and apphost reported only Windows libraries and CRT interfaces. The release executable ran from another working directory with only System32 on PATH. It captured a 1280 × 720 frame and a second of offline audio over 60 frames. The standard desktop renderer also passed its ten GPU checks. Shader compilation, the .NET runtime and a compatible driver remain separate concerns.

The test compares two identical native runs and the WebAssembly reference over 150 ticks, including movement, jumping and checkpoint restore. Native runs must repeat exactly. Guard yaw at tick 132 was −144.97670622655642 versus −144.9767062265564 degrees from the two platforms' atan2 functions. The test requires the same rendered float, a relative double difference no greater than twice Number.EPSILON for these headings, identical other command fields and identical packed state after normalizing those verified fields. A separate 284-tick route picked up the key, opened the gate, won and restored the checkpoint. A small second program tested raycasts, clipping of audio and controller settings, clearing a previously empty page, contract failure and rejected imports. Interactive controller hardware was not tested.

## Strict C++ comparison

These are isolated batches from the scene and data workloads. The full Citadel game was compared with the earlier EIDOLON package. There is no equivalent full C++ game in this test.

Each number is median / p95 in milliseconds. One driver builds as optimized C++ or as the C entry point for the compiled EIDOLON functions. Both use Zig's Clang at O3, disable fast math, floating-point contraction, strict aliasing and math errno, and call via volatile function pointers. The C++ reference already has a fused animation pass and one-pass ticket aggregation. The original EIDOLON source has three passes and nested loops. The driver mutates inputs, checks every output after each timed batch and compares selected values across executables. Six rotations per executable, 10 warmups and 30 measured batches per rotation give 180 samples per column. A second run reused the same binaries.

| Work per batch | Previous | Native | C++ | Native repeat | C++ repeat |
|---|---:|---:|---:|---:|---:|
| 20 animations of 65,537 points | 1.785 / 3.853 | 1.773 / 4.462 | 1.741 / 4.720 | 1.633 / 3.104 | 1.690 / 4.405 |
| 300 totals of 6,143 fares in 73 groups | 2.285 / 4.414 | 1.902 / 3.848 | 1.928 / 3.936 | 1.651 / 3.648 | 1.933 / 4.501 |
| 20 five-point passes on 131,075 heights | 21.062 / 35.534 | 1.472 / 3.946 | 1.382 / 4.035 | 1.388 / 3.233 | 1.360 / 3.017 |

The native filter was about 14 times faster than the preceding version in both runs. C++ led its median in both. Native grouped totals had lower median and p95 in both runs. Animation switched order. These data give no general speed ranking. The native benchmark executables were each 194,048 bytes, versus 187,904 bytes for C++. Single build timings varied with tool caches and are in the raw results.

The filter now gives Clang one pointer per physical array. It retains separate indices for the five reads. Only a proven lower bound and a runtime upper bound permit the fast loop. In-place dependencies, shifted stores, invalid ranges, side effects, shared observers and execution budgets retain checked behavior. Tests cover empty ranges, the final legal sample and an overrun with its original warning.

The first 120-sample run tested the baseline alone. Adding guarded reads brought the filter median from 27.655 to 1.845 ms in the next 120-sample run. Other timings varied widely, including a 4.554 ms native fare median. The exploratory fare probe compared eight ordered variants on 32 batches each with the same affine destination pattern, randomized destinations and four hot keys. Two- and four-way unrolling, a disposable destination, and local padded arrays with zero, four or eight explicit unroll factors gave mixed results. Eight-way unrolling of the original conditional loop had the lowest mixed and random medians. Four hot keys slowed from 2.617 to 2.730 ms. The compiler preserves summation order and skips invalid keys.

## Citadel host and memory

The previous release game extension was 478,720 bytes. The new game DLL was 462,336 bytes. The 73,728-byte apphost, Film assembly, shaders, runtime and content are separate. The game used a 17,629,184-byte linear buffer. `memory.json` describes its layout. OS working set and private bytes are separate measurements.

- After 60 warmups, two 360-tick runs of the original Node extension measured 0.234 / 0.892 ms and 0.283 / 1.458 ms for game logic and command generation. The median of five native run medians was 0.132 ms. The median of their p95s was 0.232 ms. The old harness includes the host's periodic rewind snapshots, the new host uses on-demand saves and includes keyboard mirroring. Neither test renders pixels. They measure different host costs.
- The standalone player reported 5,432 managed bytes over 360 measured ticks, with allocations on 34 ticks. Peak working set ranged from 31.0 to 31.1 MB. The baseline benchmark also loaded the compiler, so its peak cannot serve as a player-only comparison. Process CPU in short new samples varied from 28% to 103% of one core. The 15.625 ms CPU timer quantum is large relative to these samples.
- Alternating F5 and F9 every tick from tick 60 through 419 stressed one checkpoint. A full state image allocated 7,850,600 managed bytes over the measured run. A sparse image allocated 453,272 bytes in total and retained 159,216 bytes of data and offsets. The median of three run medians improved from 1.067 to 0.564 ms. The median p95 regressed from 2.946 to 3.079 ms. Peak working set fell from about 50 MB to 43 MB. Session slots are released on exit. This observation does not measure disk saves.
- In the two adjacent 11-sample compiler probes the prior and current cold compile medians / p95s were 313.74 / 678.35 and 309.78 / 568.59 ms. A one-line edit measured 211.54 / 319.35 and 160.52 / 241.62 ms. Identical source cache hits measured 4.51 / 20.67 and 3.59 / 6.29 ms. These are front-end and Wasm build timings. They exclude the native link. No compiler latency improvement is inferred from these noisy runs.

## GPU and startup

The preliminary old package measured 29.50 / 38.70 ms. Then the test ran old, new, new, old, old, new with identical scripted movement and jump, 90 frames per run at 1280 × 720 and one sample per pixel. The table shows renderer frame times and process metrics. The previous renderer had a separate Node process outside these counters. Wall time includes startup, shutdown and polling.

| Player run | Render median / p95 ms | Wall s | CPU ms | Peak working set MB | GPU median / p95 % |
|---|---:|---:|---:|---:|---:|
| Previous 1 | 21.89 / 28.50 | 4.23 | 1,453 | 252 | 99 / 100 |
| Native 1 | 26.28 / 48.85 | 73.46 | 58,141 | 909 | 100 / 100 |
| Native 2 | 34.99 / 61.20 | 6.81 | 1,656 | 253 | 99 / 100 |
| Previous 2 | 18.44 / 26.00 | 5.39 | 1,516 | 252 | 99 / 100 |
| Previous 3 | 32.71 / 76.62 | 9.61 | 1,719 | 251 | 99 / 100 |
| Native 3 | 69.98 / 120.77 | 9.04 | 1,766 | 255 | 99 / 100 |

The first run's large startup cost remains unexplained. The native frame-time medians were worse in this series. The GPU measurements are device-wide nvidia-smi samples taken while the process was running, including startup, with 150 ms between queries. They include other activity. A separate 60-frame native capture including audio measured 35.75 / 65.46 ms. There is no demonstrated rendering speedup.

## Reproduction

Set up the two compiler tools as described in the [guide](COMPILER-LAB.md). Use a separate source export of revision `758729a` in `$previous`. Use the old benchmark from that revision for the historic game.node test.

```powershell
node benchmarks/scene-work.js out/scene $previous
node benchmarks/scene-work.js out/scene $previous --reuse
node tools/eid.js build-game examples/citadel_slice.eid out/citadel --native --release
node test/native-game.js out/citadel --gpu
out/citadel/Play.exe --logic-bench 360
out/citadel/Play.exe --headless --size 1280x720 --spp 1 --bench 90 --script '4:87:down,55:87:up,88:32:tap'
$events=(60..419 | ForEach-Object { if ($_ % 2 -eq 0) { "$($_):116:tap" } else { "$($_):120:tap" } }) -join ','
out/citadel/Play.exe --logic-bench 360 --script $events
$env:EID_BENCH_SEED=77003
node benchmarks/overhaul.js . examples/citadel_slice.eid
```

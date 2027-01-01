# Native and WebAssembly loop comparison

On this Windows x64 machine, the compiler lowered the particle update to a native loop within 2% of a hand-blocked C++ implementation. That difference is smaller than the observed run-to-run variation. This is one independent-array workload. It does not measure application or rendering speed.

| Path | Update in ms | Norms in ms |
| --- | ---: | ---: |
| Previous native | 59.45 ± 2.50 | 57.66 ± 1.50 |
| Revised native | 2.65 ± 0.11 | 11.23 ± 0.20 |
| Original C++ loop | 4.41 ± 0.18 | 13.44 ± 0.43 |
| C++ with the same 32-element blocking | 2.60 ± 0.10 | 13.58 ± 0.13 |
| Previous standard WebAssembly | 14.56 ± 0.57 | 25.19 ± 0.18 |
| Revised standard WebAssembly | 6.38 ± 0.04 | 25.35 ± 0.37 |
| Revised kernel WebAssembly | 6.40 ± 0.06 | 24.78 ± 0.23 |

[Raw samples and compile times](../benchmarks/results/optimized-win64.json) label the original C++ loop `native`, its blocked version `tiledCpp`, the native EIDOLON executables `previousAot` and `aot`, and the ordinary WebAssembly modules `baseline` and `default`. The previous compiler is `16e892e` and the revised loop implementation is `b56cf5c`. Both native versions use the revised driver and the same benchmark entry. Only the revised compiler emits the typed helpers. The standard module grew from 101,966 to 102,647 bytes. The two benchmark executables were 193,024 and 193,536 bytes.

## Procedure

These are medians and median absolute deviations of nine process medians, with rotating order, two warmups and three samples per process. Each update advances 32,769 damped particles for 384 steps. The norm timer covers 384 calls on the resulting state. Timers exclude startup, allocation, reset and output validation. All samples matched the same three full-buffer checksums. The WebAssembly trials also compared every element to a separate JavaScript reference. Checksums alone cannot rule out every error.

The machine was an AMD Ryzen 5 240 with Radeon 760M, Windows 10.0.26300 x64, Node 24.19.0, WABT 1.0.39 and Zig 0.14.1. Both native builds use Clang O3 with contraction disabled. The native EIDOLON executable contained packed double instructions including `vmulpd`, `vsubpd`, `vaddpd` and `vsqrtpd`. Different hardware and compilers can select different vector widths. Norm time barely changed for standard WebAssembly. Simple compiler interleaving hints gave inconsistent update results. Keeping groups in registers across time steps produced the clearest benefit. The second C++ control separates that algorithmic change from the choice of language.

## Reproduce

Use the [native tool setup](NUMERICAL.md). Point `$previous` to a separate checkout of the baseline. These commands use PowerShell and assume a fresh output directory named `out`.

```powershell
node benchmarks/native.js out/previous.exe $previous
node benchmarks/native.js out/revised.exe
& $env:ZIG c++ -O3 -march=native -ffp-contract=off -fno-math-errno -std=c++17 benchmarks/particles.cpp -o out/reference.exe
& $env:ZIG c++ -O3 -march=native -ffp-contract=off -fno-math-errno -std=c++17 -DTILED benchmarks/particles.cpp -o out/tiled.exe
node benchmarks/profile.js --base $previous --kernel --native out/reference.exe --tiled-cpp out/tiled.exe --aot out/revised.exe --previous-aot out/previous.exe --runs 9
node test/native.js
node test/loop-codegen.js
```

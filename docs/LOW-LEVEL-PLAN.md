# A low-level mode for EIDOLON

Written 1 January 2027. Nothing in this plan has been built yet, apart from one small experiment (see "What I already tried").

## The idea in short

EIDOLON stays a language for films and games. Next to it comes a second kind of file, the **low-level file**, for the few people who need to talk to Windows, use C libraries or manage memory by hand.

Ordinary `.eid` files do not change. Nobody meets the low-level mode unless they ask for it.

The plan has seven steps. Each one is useful alone, so you can stop after any of them. I advise doing steps 1 and 2, and then deciding again.

The owner asked for it on 1 January 2027, as an add-on for people who need more memory. Two things were measured that day. An ordinary program cannot hold more than 2 GiB. And Node 24 already accepts WebAssembly with 64-bit addresses, which could lift that wall without any of the seven steps. So try that first. The boxes are C4.1 to C4.10 in [TODO.md](../TODO.md).

## What I already tried

Step 1 looked like the risky one, so I tried it in a scratch copy on 1 January 2027. Fifteen new lines were enough.

| Question from an EIDOLON program | Answer | Right answer |
|---|---|---|
| Windows, how wide is the screen? | 1536 | 1536 |
| C library, what is 2 × cos(0.5)? | 1.7551651237807455 | 1.7551651237807455 |

It is an experiment, not a finished step. It passes only numbers. The working code is on the GitHub branch `low-level-mode`, with one small test. It is not in the main version.

## Continue on another computer

Open the EIDOLON folder in Claude Code and say: "Continue the low-level mode from docs/LOW-LEVEL-PLAN.md, step 1."

Whoever continues then does this:

```sh
git fetch
git switch low-level-mode
node test/low-level.js
```

That test needs only Node. To make a real `.exe` too, unpack [Zig 0.14.1](https://ziglang.org/download/) and [WABT 1.0.39](https://github.com/WebAssembly/wabt/releases/tag/1.0.39), set `ZIG` to `zig.exe` and `WABT_ROOT` to the WABT folder, and run `node test/low-level.js --native`. Both are free.

If `wasm2c.exe` says that `libcrypto-3-x64.dll` is missing, its folder has to be on the `PATH`. Solving that properly belongs to step 1.

## The seven steps

### Step 1. Call Windows and C libraries, with numbers

- **You get:** programs that can use functions of Windows and of C libraries.
- **How:** EIDOLON already has `extern fn` for outside code. It works in ordinary builds and is blocked when you make an `.exe`. This step opens it there.
- **Done when:** five functions from Windows and C give the same answers as a C program, and a program without permission is refused.
- **Also needed:** the tool that makes the `.exe` did not start on the laptop, because a library file was missing. That must be repaired, or buyers will meet it too.
- **Size:** small.

### Step 2. Pass text and lists

- **You get:** real use of most libraries, because almost all of them want text or lists.
- **Done when:** an EIDOLON program reads and writes a file through the C library, and a list that is too short gives a clear message and no crash.
- **Size:** medium.

**Stop here and decide again.** Ask: did anyone use it, and did it help a film or a game?

### Step 3. Numbers of every size, and exact layouts

- **You get:** whole numbers of 8, 16, 32 and 64 bits, and groups of values laid out exactly as Windows expects. Today EIDOLON calculates with 32-bit whole numbers and 64-bit decimals.
- **Done when:** a program asks Windows for the date and time in Windows' own layout and prints it correctly.
- **Size:** medium. It touches the heart of the compiler.

### Step 4. Your own memory

- **You get:** the power to ask for memory and give it back.
- **Safety:** the normal build checks every use. Using memory that was already given back stops with a message and the line number. Only a special fast build leaves the checks out.
- **Done when:** a million pieces are taken and returned with nothing left over, and ten planted mistakes are all caught.
- **Size:** large.

### Step 5. Straight to machine code

- **You get:** programs that can use memory outside EIDOLON's own block, such as memory on the graphics card. Today everything passes through WebAssembly, which locks a program inside its own block.
- **Done when:** the particle test is no slower than today (2.65 milliseconds, against 2.60 for hand-tuned C++), and both routes give the same answers in all existing tests.
- **Size:** the largest step. It is a second way out of the compiler, and both ways have to be kept working.

### Step 6. Several processor cores

- **You get:** low-level code that shares work between cores.
- **Done when:** a shared counter is right after a hundred million steps on all cores, and a planted mistake is caught.
- **Size:** medium.

### Step 7. The proof: a real part of EIDOLON, written in EIDOLON

- **The part:** the wave calculation of the sea. It is small, slow enough to matter, and already has a test.
- **Done when:** every picture is the same to the last bit, and it is no slower than the C# version of today.
- **Size:** medium.

**Decide again here.** If the proof succeeds, more of the renderer can follow. If not, you still have steps 1 to 4.

## Rules that keep ordinary users safe

1. Low-level code must ask for a permission in the file. Without it the compiler refuses.
2. Programs made for a web page can never use it.
3. When someone opens a stranger's program that uses it, EIDOLON says so before it runs.
4. Checks are on unless the builder switches them off.

## What this plan leaves out

- Operating systems and drivers.
- Rewriting the whole renderer or the compiler.
- Any change to existing `.eid` files. All examples must build exactly as before after every step.

## Risks

| Risk | What we do about it |
|---|---|
| It takes time away from films and games | Stop after step 2 and judge |
| A wrong declaration can crash a program, because C does not check | Permission, checks, and a list of ready-made correct declarations |
| Two workers change the compiler at once | One worker at a time. Codex works on the compiler, so agree first |
| Two ways to build give different answers | Every test runs both ways |

## Licences

The two extra tools are free and already listed in the project's notices: Zig, and WABT under Apache-2.0. Selling EIDOLON stays possible, as long as their notices go along. Each C library that someone adds later has its own licence, and has to be checked.

## My advice

Finish the film speed work first. Then do steps 1 and 2, because they are useful to game makers too. Leave steps 3 to 7 until someone asks for them or a film needs them.

---

## Notes for whoever builds it

- Route today: `src/compiler.js` → WebAssembly → `wasm2c` (WABT 1.0.39) → C → Zig's Clang, in `tools/native.js`.
- Step 1 touches four places: the kernel's list of allowed declarations, its check on calls, the `externals` field in the kernel's result, and the glue written by `header()` in `tools/native.js`. `--app` builds refuse `externals` in `exports.build`. Games go through `native-game.js`.
- `external` accepts only `num` and `int` (`case 'external'` in `src/compiler.js`).
- Step 2: an array lives at an offset in the module's memory. Hand C the address of that offset together with the length.
- Permission: `extern` already reports the service `wasm`, which `needs {}` refuses. Give system calls a service of their own.
- On the laptop where this was tried, `wasm2c.exe` stopped with "libcrypto-3-x64.dll not found".
- Boxes in `TODO.md` that this covers in part: C1.10 (ownership), C2.2 (several cores), C2.10 (native code), C2.12 (memory arenas).

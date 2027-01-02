# For every agent that works on EIDOLON

Several agents change this project, and none of them sees what another one did. The change record is how they remember. The owner reads it too, and does not read code.

On another computer, or new here? Read [docs/CONTINUE.md](docs/CONTINUE.md) first. It says how to set up and where the work stands.

What comes next, how good is good enough and how to work without stopping is in [gauntlet/PROMPT.md](gauntlet/PROMPT.md). In Claude Code the owner types `/gauntlet` for it, and `/jury FILE` for a strict verdict. [gauntlet/NOW.md](gauntlet/NOW.md) says where the last round stopped.

Before every job, load the skills that fit and use them. The owner wants this always. Which one belongs to which job stands in [gauntlet/CRAFT.md](gauntlet/CRAFT.md), and nothing is called done before `fable-judge` looked at it. In the change record, name the skills and what they found. [docs/SKILLS.md](docs/SKILLS.md) names all 113 by task, and says which need the owner's yes first and what must never be copied from them into EIDOLON.

## The first rule: EIDOLON stays a big part

The owner on 2 January 2027, after finding out by asking that Panstudio was JavaScript: "Everything we do is EIDOLON", and later the same day: "Continue what is best but EIDOLON must stay a big part." The later words count.

- Write new tools, brushes, panels, films, photos, characters and games in EIDOLON (`.eid`) wherever it can do the job.
- Does the language lack something that such work needs again and again? Teach it to the language, and do not keep working around it.
- What works in JavaScript, C# or Python stays. It moves to EIDOLON piece by piece, where the new piece is at least as good.
- Before you build something larger in another language, tell the owner in one plain sentence what it is and why.
- Say after each round how much is written in EIDOLON and how much is not. The share of EIDOLON should grow. Never let the owner find out by asking.

Before you start:

1. `git fetch`, and compare with `origin/main`. Another agent may have pushed.
2. `node tools/eid.js changes` shows the last changes and any file nobody recorded.
3. `node tools/eid.js changes about NAME` tells why a file or function is the way it is, and what was tried and did not work.
4. `node tools/eid.js changes todo` shows what is still to build, in order. `changes todo hair` shows the boxes about hair.
5. Work in your own clone or git worktree on your own branch. Say which files you are changing. Another agent may be working right now.

EIDOLON will be sold. Add only code, models, motion, textures, sounds and fonts whose licence allows that: CC0, MIT, BSD, Apache-2.0, zlib, or CC BY with the credit. Never use anything marked non-commercial or research only, or without a licence. Write techniques from their papers in your own code and check for patents. List every source in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

After every change:

```sh
node tools/eid.js changes add --title "What changed" --what "..." --why "..." \
  --run "test/NAME.js" --owner "One plain sentence for someone who cannot read code" --by "Your name"
```

- The tool lists the files and runs the proof. It refuses a proof that fails.
- `--done L1.6` ticks a box in [TODO.md](TODO.md), and `--begun L1.6` marks it half done. Both need a proof that passes.
- Something did not work? Record that with `--failed`, so nobody tries it twice.
- Renamed a function? Add `--renamed old=new`. Old programs then get a hint, and `eid changes fix FILE.eid` repairs them.
- Never edit `docs/CHANGES.html` or `changes.txt` by hand.
- `node tools/eid.js changes prove` runs all recorded proofs again.

Coding rules are in [docs/AI_AGENT_QUICKREF.md](docs/AI_AGENT_QUICKREF.md).

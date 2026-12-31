# For every agent that works on EIDOLON

Several agents change this project, and none of them sees what another one did. The change record is how they remember. The owner reads it too, and does not read code.

Before you start:

1. `git fetch`, and compare with `origin/main`. Another agent may have pushed.
2. `node tools/eid.js changes` shows the last changes and any file nobody recorded.
3. `node tools/eid.js changes about NAME` tells why a file or function is the way it is, and what was tried and did not work.

After every change:

```sh
node tools/eid.js changes add --title "What changed" --what "..." --why "..." \
  --run "test/NAME.js" --owner "One plain sentence for someone who cannot read code" --by "Your name"
```

- The tool lists the files and runs the proof. It refuses a proof that fails.
- Something did not work? Record that with `--failed`, so nobody tries it twice.
- Renamed a function? Add `--renamed old=new`. Old programs then get a hint, and `eid changes fix FILE.eid` repairs them.
- Never edit `docs/CHANGES.html` or `changes.txt` by hand.
- `node tools/eid.js changes prove` runs all recorded proofs again.

Coding rules are in [docs/AI_AGENT_QUICKREF.md](docs/AI_AGENT_QUICKREF.md).

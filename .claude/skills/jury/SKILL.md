---
name: jury
description: 'Gives a strict, fair verdict on a picture, film, game, sound or program made with EIDOLON, by two fresh judges who know nothing about how it was made. Use it when someone asks for a verdict, a score, a critique, "is this good", "what is wrong with it", or "compare these two". It is costly, so only the owner starts it.'
disable-model-invocation: true
argument-hint: 'FILE [subject] [2D | 2.5D | 3D] [film | game]'
---

# Jury

What to judge: $ARGUMENTS

Whoever made a thing sees what they meant, not what is there. So the verdict comes from someone who saw nothing but the result.

1. Find the file. No file named? Take the newest result named in [gauntlet/NOW.md](../../../gauntlet/NOW.md). If there is none, say what you need.
2. Send two fresh agents at the same time. Give each of them exactly these words and nothing else, with the gaps filled:

```text
You are one judge of the EIDOLON jury. Read gauntlet/JURY.md in this folder and follow it exactly.
File: ... Station or subject: ... World: ...
Judge only what you see, hear, play or measure. Change no file. Hand back what section 4 of JURY.md asks for.
```

Do not tell them what was changed, what you hope, or what the last score was. A hint is enough to spoil the verdict.

3. Put both sheets together as section 7 of JURY.md says. If the two are more than one point apart on a line, send a third judge, and the middle score counts.
4. Write the lowest line into [gauntlet/CHART.md](../../../gauntlet/CHART.md) with the date, when the file shows a station.
5. Tell the owner in plain words: the lowest line and what it means, the worst fault and where to look for it, the one repair that would help most. Show the picture beside it.

You cannot send fresh agents? Then judge it yourself with the same sheet, write "own", and give no line more than 7.

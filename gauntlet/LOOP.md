# The loop

One launch, one step. This page is all that a launch needs. [PROMPT.md](PROMPT.md) holds the goal, the limits and the rules, so open only the section that your step needs.

## Before

1. **May you?** Run `git fetch` and read [NOW.md](NOW.md). If it says `Paused: yes`, say so in one line and stop, unless the owner has just told you to go on.
2. **What can this computer prove?** With a graphics card, work on what people see: the picture job in NOW.md, then looks of characters, places, movement and light. That is the owner's order. Without one, work on what numbers can prove: contact, forces, the laws, flat worlds, sound, memory, the language. Never speak about a picture that you did not make and look at.
3. **Which kind of step?** The line `Kind:` in NOW.md says it. After two repairs comes one look back, and every tenth round works on the loop itself.
   - **Repair:** do the next action in NOW.md.
   - **Look back:** take something finished and lay a skill beside it that never looked at our work. [SKILLS.md](SKILLS.md) lists them, the most wanted first. Find one real fault, or write down what is healthy.
   - **Loop:** [section 14](PROMPT.md#14-this-prompt-improves-itself) of the prompt.
4. **Load** the skills that NOW.md names, three at most, and read the part of [CRAFT.md](CRAFT.md) that it names. Hold the thing in front of you against both, line by line.

## The step

5. **Show the fault** in the code as it is now, and keep that picture or number. A meter that cannot show the old fault measures nothing.
6. **Predict.** One cause, one change, the number you expect, and what you would see if you are wrong. Choose a control that must stay the same.
7. **Write down how it could break:** just below the limit and just above it, nothing and thousands, tiny and huge, 20 and 240 pictures a second, saved and loaded, mirrored, in each of the six worlds that it touches.
8. **Change one thing.**
9. **Prove it** on the real code, with everything from point 7. The expected number came, the control did not move, and you can name the law that makes it hold in every case. Follow it to every place that uses it: film, live game and finished program. Look at pictures in motion, at the worst moment and in the worst light.
10. **Find its twins.** Search the whole project for the same mistake today. What has another cause becomes a box in TODO.md. Leave a test that fails on the old code.
11. **Doubt it** with `fable-judge`. Your report is a list of claims, so run each one again.

The same fault survived two similar repairs? Then change the method, not the setting. Something got worse? Go back to the best version.

## After

12. **Save.** Record it with `node tools/eid.js changes add`, a failure too. In NOW.md write what each skill found, which craft lines hold, are broken or were not looked at, and the next action with its own `Kind:`, `Skills:` and `Craft:`. Count the skills in SKILLS.md. Put what you measured into CRAFT.md, and a surprise into [LESSONS.md](LESSONS.md). Run `node test/gauntlet-prompt.js`, commit, and push to your own branch.
13. **Tell the owner** in three plain lines: what can be seen now, what is still wrong, what comes next. Then end.

Work alone and cheap. Helper agents and fresh judges come only when the owner asks for them in that very message.

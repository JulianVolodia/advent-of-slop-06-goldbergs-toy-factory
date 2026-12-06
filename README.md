# Goldberg’s toy factory

Day 6 of [Advent of AI Slop](https://advent-of-slop.quesma.com): Santa let his friend Goldberg build a toy factory. You
are the red marble. Climb the tower, Icy Tower style, and every tenth floor a machine makes a toy the long way round.

## How to play

- **Roll:** the left and right arrows, or A and D. In the air you steer, but more slowly.
- **Jump:** Space or W. The faster you roll, the higher you jump, so a fast jump can skip a floor (a combo).
- **Walls** bounce you back.
- **Floors** change every ten floors. Ice (10 to 19): low grip, you slide. Rubber (20 to 29): you bounce, and you can
  still jump on the way up. Conveyor belts (30 to 39): they carry you, and their arrows show the way.
- **Spikes** end the run. A coiled **spring** on a wooden floor launches you high.
- **Things to collect** hang just above the floors, and they are worth points: teddy bears (50), candy canes (20),
  mistletoe with berries (30) and the factory's own brass cogs (10). The screen counts how many of each you have.
- **Machines:** every tenth floor has one. A lever pulls, dominoes fall, a hammer rings a bell, and a toy drops into the
  box. The screen counts the toys and the steps each one took.
- **Falling** out of the bottom of the screen ends the run. Press **Enter** or tap the screen to start again. The factory
  stays the same.
- **Best score** is kept in the browser. Hold the Best pill for a moment to clear it.
- **Same factory twice:** add `?seed=1` (any number) to the address. Without it, each visit gets a new factory.

## Sources

None. The factory, the marble and the machines are drawn with the canvas and CSS. No pictures, sounds or data come
from elsewhere.

## How it was made

Built with Claude Code, using Claude Haiku 5.5 (`claude-haiku-5-5`). Tokens used: not measured.

The physics is hand-written, with no physics engine. The tower is generated from a seed. Simple bots, run in Node, checked
that the tower can be climbed.

## Commands

```sh
pnpm install
pnpm dev      # http://localhost:5173/
pnpm build
```

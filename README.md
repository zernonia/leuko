# Leuko

**A roguelike fought inside your own body.** You are one white blood cell. Raise a squad, evolve it, and clear the infection before it reaches the brain.

Brotato's auto-fighting squad, in rooms cleared one at a time like The Binding of Isaac.

**[Play it free in your browser](https://opengame.io/g/5xybxhm89v)**

![Leuko cover: a fight in the bloodstream](media/cover-16x10.png)

## What it is

Every cell you recruit attacks on its own. Your part is to move, dodge, and decide what the squad becomes.

- **Six kinds of immune cell**, each with its own job. Buy them in the lymph node with the antigens germs drop, and clone them up to tier III.
- **A mutation every level.** A tier III cell with the right mutation evolves into something new: NET caster, Giant cell, Plasma cell, Killer cell, Degranulator, Effector T cell.
- **Seven areas**, from the throat to the brain. The breath and the pulse push you around, each area has germs of its own, and the red zone begins in the liver.
- **Seven queens and five severities.** Each severity adds an area, and at the top the last queens fight in three forms.
- **Real biology underneath.** Every mechanic is a simplified fact about immunity, labelled the way an old anatomy plate would label it.

| | |
|---|---|
| ![Your squad fights, you pick where to stand](media/plate-02-squad.png) | ![Spend antigens in the lymph node](media/plate-03-lymph-node.png) |
| ![Mutate, then evolve](media/plate-04-evolve.png) | ![Seven areas, each plays differently](media/plate-05-areas.png) |

![A queen ends every area](media/plate-06-queens.png)

## Controls

| Key | Does |
|---|---|
| `WASD`, or hold the mouse | Move |
| `1`–`9` | Pick what is numbered (shop, mutations) |
| Mouse wheel | Zoom |
| `M` | Mute |
| `Esc` | Pause |
| `O` on the title screen | Watch the opening again |

## Run it locally

Needs Node 20.19+ or 22.12+.

```bash
npm install
npm run dev        # development server
npm run build      # type-check, then build static files into dist/
npm run build:single   # the whole game as one index.html, in dist-single/
```

The build is plain static files with relative paths, so `dist/` runs from any folder or static host.

## How it is built

- **PixiJS 8** draws the game, **Vue 3** draws the interface over it, **Vite** and **TypeScript** build it.
- **All the art is drawn in code** and baked to textures when the game loads (`src/game/art.ts`). There are no image files in the game.
- **Music and sound effects** were generated with ElevenLabs (`src/audio/`).

| Path | What is in it |
|---|---|
| `src/game/Game.ts` | The simulation and the renderer: rooms, germs, queens, the squad |
| `src/game/data.ts` | Cells, germs, mutations, areas, and every balance number |
| `src/game/rooms.ts` | Room shapes and the anatomy in them |
| `src/game/art.ts` | Every sprite, drawn in code |
| `src/game/audio.ts`, `meta.ts`, `store.ts` | Sound, saved progress, and the state the interface reads |
| `src/App.vue` | Title screen, HUD, shop, mutation cards, end screens |
| `src/Clip.vue` | The animated opening and ending |
| `media/` | Cover and gallery images |
| `tools/` | The scripts that made the gallery, the trailer and some of the checks. They were written for the machine the game was built on and use absolute paths. |
| `HANDOVER.md` | Design notes and the build log, in the order things happened |

## How it was made

Leuko was built in a few days in December 2026 for the [OpenGame Game Jam #1](https://opengame.io/jam). The design, code and art were written with Claude, directed and playtested by [@zernonia](https://github.com/zernonia). The sound is from ElevenLabs. `HANDOVER.md` has the full story, including what went wrong along the way.

Inspired by Brotato and The Binding of Isaac.

## License

[MIT](LICENSE)

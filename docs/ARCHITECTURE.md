# Architecture

Wormlab is plain JavaScript in ES modules, organised in classes and checked with TypeScript through JSDoc types. It is
laid out so that moving a file to TypeScript is a rename (`.js` → `.ts`) plus turning its JSDoc types into TypeScript
syntax. Nothing else about the file has to change.

## Layout

```
index.html            the page (development: loads src/main.js as a module)
css/                  styles, and the colour plans (css/styles/)
src/
  main.js             entry point: builds the app (class App) and the console handle (window.WG)
  types.d.ts          shared types: data, parts, commands and events, recordings
  data.js             the data tables (catalog, scenarios, levels, tunables)
  sim.js              the engine (class Sim). No DOM: runs in the browser and in Node
  graph.js            the network graph's layout and the machine shapes (class Graph)
  kit.js              helpers: DOM, text, easing, icons (functions and constants)
  charge.js           the INFECT widget (class ChargeDrag)
  tutorial.js         the staged first level (class Tutorial)
  ui/                 screens outside a level (class Ui, class Progress, …)
  game/               a level
    core/             the plumbing: Bus, Container, ErrorReporter, fingerprint
    games.js          the launcher: builds a level's parts, starts, ends, replays and verifies levels (class Games)
    parts.js          the part classes in build order, and the rules in the fingerprint
    screen.js         the game screen: the markup of a level, wired to its parts (class GameScreen)
    *.js              the parts, one class each (table below)
    tracks/           the animation tracks (class Track and its subclasses)
scripts/              build.js (bundle into dist/, and the single file dist/wormlab.html), serve.js (development server)
tests/                node --test: the rules without a screen
js/core/              an old engine draft, not loaded
```

## Classes

Everything with state or a life cycle is a class: the engine, every part of a level, every animation track, the
screens, the widgets, the bus and the container. Pure helpers (formatting, easing, layout maths) and constant tables
stay module-level functions and constants: they need no instance, and a bundler can drop the ones nobody imports
(a class with only static methods cannot be tree-shaken).

- One file, one main class, exported by name. Small private helpers stay module-level and unexported.
- Every field is created in the constructor (`this.x = …`, `null` when there is nothing yet), with a JSDoc type where
  the initial value does not say it (`/** @type {string | null} */`). No field is added later in a method.
- Methods, not closures: what used to be an inner function of a factory is a method; what used to be a `let` in the
  closure is a field. A callback handed to someone else is an arrow function or a bound method.
- Tunables of a class are `static` fields (`static ZOOM_GRACE_MS = 2000`).
- No globals. A module imports what it uses; the only global is `window.WG`, the console API made by `main.js`.

## Parts of a level

A level is a set of parts built by a `Container` (core/container.js) from the classes `parts.js` lists, in that order. A part
says its key and what it needs; it gets exactly those, as one object, in its constructor:

```js
export class Actions {
  static key = /** @type {const} */ ('actions');
  static needs = /** @type {const} */ (['state', 'bus', 'skills', 'modes']);
  /** @param {Pick<import('../types').Parts, 'state' | 'bus' | 'skills' | 'modes'>} deps */
  constructor({ state, bus, skills, modes }) { … }
  dispose() { … }   // optional: the level ends
}
```

Needs form a tree (a cycle is refused). Methods are not bound: a part that hands one of its methods to someone else
(a timer, a listener, `errors.guard`) wraps it in an arrow function. Besides the parts, a part may need these values,
provided by the launcher (`Games.compose`):
`level`, `opts`, `bus`, `config`, `fingerprint` (of the rules), `tracks` (the Track classes), `ui`, `charge`, `buzz`.

| Key | Class | File |
|---|---|---|
| state | GameState | game/state.js |
| modes | Modes | game/modes.js (and the `MODES` table) |
| skills | Skills | game/skills.js |
| map | MapView | game/map.js |
| input | Input | game/input.js |
| gesture | Gesture | game/gesture.js |
| rules | Rules | game/rules.js |
| controls | Controls | game/controls.js |
| actions | Actions | game/actions.js |
| orders | Orders | game/orders.js |
| clock | Clock | game/clock.js |
| record | Recorder | game/record.js (and `digest(sim)`) |
| replay | Replayer | game/replay.js |
| watch | Watch | game/watch.js |
| fx | Effects | game/fx.js |
| traffic | Traffic | game/traffic.js |
| anim | Anim | game/anim.js |
| render | Renderer | game/render.js |
| fan | Fan | game/fan.js |
| tree | MutateTree | game/tree.js |
| dialogs | Dialogs | game/dialogs.js |
| opening | Opening | game/opening.js |
| haptics | Haptics | game/haptics.js |
| loop | Loop | game/loop.js |

Tracks (game/tracks/): `PressTrack`, `SelectTrack`, `ShakeTrack`, `ZoomTrack`, `GlowTrack`, each `extends Track`
with a `static key`; `tracks/index.js` exports `TRACKS`, the list in the order they run.

Parts talk through the `Bus` (core/bus.js): commands (`post` → one `handle`r, run between two engine steps) and
events (`emit` → any listeners). Their names and what they carry are the `Commands` and `Events` interfaces in
`src/types.d.ts`; the bus methods are typed by them.

## Outside a level

- `Ui` (ui/ui.js): the screens outside a level (start, menu, level lists, skills, debrief, style picker), the drawer,
  and `Progress` (ui/progress.js). The game screen and the tutorial use it to show a screen; it starts a level or the
  tutorial through what `main.js` connects (`ui.connect({ startLevel, startTutorial })`), so `ui/` imports nothing
  from `game/`.
- `Games` (game/games.js): starts a level (`start`), ends it, replays and verifies recordings; it owns the running
  level's parts (`current`) and the last recording (`lastLog`).
- `Tutorial` (tutorial.js), `ChargeDrag` (charge.js), `Graph` (graph.js).

## Toward TypeScript

- `npm run typecheck` checks every source file through its JSDoc types (TypeScript `checkJs`). Not strict yet.
- Types shared by several files are in `src/types.d.ts`; a file's own types are JSDoc `@typedef`s.
- To move a file: rename it to `.ts`, turn `/** @type {X} */` into `: X`, `/** @param … */` into parameter types,
  and `static key = /** @type {const} */ ('x')` into `static readonly key = 'x'`.
- Then tighten `tsconfig.json` (`strict`), add `typescript-eslint`, and let `scripts/build.js` take `.ts` (esbuild
  already does).

## Build

- `npm run dev`: the sources as they are, at http://localhost:8000 (ES modules do not load from `file://`).
- `npm run build`: `dist/`, one bundled, tree-shaken, minified script with the page and the styles; it runs from any
  static host and from the file system. `dist/wormlab.html` is the same in one self-contained file (the colour plans
  reach the style picker as data: URLs, through the build-time constant `WORMLAB_PLANS`).
- `npm run lint`, `npm run typecheck`, `npm test`; `npm run check` runs them all and the build (what a pipeline runs).

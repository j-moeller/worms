# Architecture

Wormlab is TypeScript in ES modules, organised in classes, checked strictly (`tsc`, `strict`) and linted with type
information (typescript-eslint). esbuild bundles it into one tree-shaken, minified script. One file stays JavaScript:
the engine, `src/sim.js`, typed by the declaration `src/sim.d.ts` (see *TypeScript* below).

## Layout

```
index.html            the page; it loads app.js, the bundle (the development server makes it on request), and turns
                      on Trusted Types (see Building the page)
css/                  styles, and the colour plans (css/styles/)
src/
  main.ts             entry point: builds the app (class App) and the console handle (window.WG)
  types.ts            shared types: parts, commands and events, recordings, the view
  data.ts             the data tables (catalog, scenarios, levels, tunables) and their types
  sim.js              the engine (class Sim), JavaScript. No DOM: runs in the browser and in Node
  sim.d.ts            the engine's types: what the rest of the game uses of it
  graph.ts            the network graph's layout and the machine shapes (class Graph)
  dom.ts              building elements in code: h (HTML), svgEl (SVG); no HTML strings
  icons.ts            the icons, as data, built as SVG elements
  kit.ts              helpers: DOM lookups and writes, text, easing, the action button (functions and constants)
  charge.ts           the INFECT widget (class ChargeDrag)
  tutorial.ts         the staged first level (class Tutorial)
  ui/                 screens outside a level (class Ui, class Progress, …)
  game/               a level
    core/             the plumbing: Bus, Container, ErrorReporter, fingerprint
    games.ts          the launcher: builds a level's parts, starts, ends, replays and verifies levels (class Games)
    parts.ts          the part classes in build order, and the rules in the fingerprint
    screen.ts         the game screen: a level's elements, wired to its parts (class GameScreen)
    *.ts              the parts, one class each (table below)
    tracks/           the animation tracks (class Track and its subclasses)
scripts/              build.ts (dist/, and the single file dist/wormlab.html), serve.ts (development server),
                      bundle.ts (the esbuild options both use)
tests/                node --test: the rules without a screen
.github/workflows/    ci.yml: lint, typecheck, tests and build on every push; dist/ kept as the run's artifact
js/core/              an old engine draft, not loaded
```

## Classes

Everything with state or a life cycle is a class: the engine, every part of a level, every animation track, the
screens, the widgets, the bus and the container. Pure helpers (formatting, easing, layout maths) and constant tables
stay module-level functions and constants: they need no instance, and a bundler can drop the ones nobody imports
(a class with only static methods cannot be tree-shaken).

- One file, one main class, exported by name. Small private helpers stay module-level and unexported.
- Every field is declared with its type and created in the constructor (`this.x = …`, `null` when there is nothing
  yet). No field is added later in a method. Class fields follow the standard (`useDefineForClassFields`): a field a
  base constructor sets is declared with `declare` in the subclass, or the subclass would reset it.
- Methods, not closures: what used to be an inner function of a factory is a method; what used to be a `let` in the
  closure is a field. A callback handed to someone else is an arrow function or a bound method.
- Tunables of a class are `static` fields (`static ZOOM_GRACE_MS = 2000`).
- No globals. A module imports what it uses; the only global is `window.WG`, the console API made by `main.ts`.

## Parts of a level

A level is a set of parts built by a `Container` (core/container.ts) from the classes `parts.ts` lists, in that order. A part
says its key and what it needs; it gets exactly those, as one object, in its constructor:

```ts
export class Actions {
  static readonly key = 'actions';
  static readonly needs = ['state', 'bus', 'skills', 'modes'] as const;
  constructor({ state, bus, skills, modes }: Pick<Parts, 'state' | 'bus' | 'skills' | 'modes'>) { … }
  dispose() { … }   // optional: the level ends
}
```

Needs form a tree (a cycle is refused). Methods are not bound: a part that hands one of its methods to someone else
(a timer, a listener, `errors.guard`) wraps it in an arrow function. Besides the parts, a part may need these values,
provided by the launcher (`Games.compose`):
`level`, `opts`, `bus`, `config`, `fingerprint` (of the rules), `tracks` (the Track classes), `ui`, `charge`, `buzz`.

| Key | Class | File |
|---|---|---|
| state | GameState | game/state.ts |
| modes | Modes | game/modes.ts (and the `MODES` table) |
| skills | Skills | game/skills.ts |
| map | MapView | game/map.ts |
| input | Input | game/input.ts |
| gesture | Gesture | game/gesture.ts |
| rules | Rules | game/rules.ts |
| controls | Controls | game/controls.ts |
| actions | Actions | game/actions.ts |
| orders | Orders | game/orders.ts |
| clock | Clock | game/clock.ts |
| record | Recorder | game/record.ts (and `digest(sim)`) |
| replay | Replayer | game/replay.ts |
| watch | Watch | game/watch.ts |
| fx | Effects | game/fx.ts |
| traffic | Traffic | game/traffic.ts |
| anim | Anim | game/anim.ts |
| render | Renderer | game/render.ts |
| fan | Fan | game/fan.ts |
| tree | MutateTree | game/tree.ts |
| dialogs | Dialogs | game/dialogs.ts |
| opening | Opening | game/opening.ts |
| haptics | Haptics | game/haptics.ts |
| loop | Loop | game/loop.ts |

Tracks (game/tracks/): `PressTrack`, `SelectTrack`, `ShakeTrack`, `ZoomTrack`, `GlowTrack`, each `extends Track`
with a `static key`; `tracks/index.ts` exports `TRACKS`, the list in the order they run.

Parts talk through the `Bus` (core/bus.ts): commands (`post` → one `handle`r, run between two engine steps) and
events (`emit` → any listeners). Their names and what they carry are the `Commands` and `Events` interfaces in
`src/types.ts`; the bus methods are typed by them, so a command or an event with the wrong data does not compile.

## Outside a level

- `Ui` (ui/ui.ts): the screens outside a level (start, menu, level lists, skills, debrief, style picker), the drawer,
  and `Progress` (ui/progress.ts). The game screen and the tutorial use it to show a screen; it starts a level or the
  tutorial through what `main.ts` connects (`ui.connect({ startLevel, startTutorial })`), so `ui/` imports nothing
  from `game/`.
- `Games` (game/games.ts): starts a level (`start`), ends it, replays and verifies recordings; it owns the running
  level's parts (`current`) and the last recording (`lastLog`).
- `Tutorial` (tutorial.ts), `ChargeDrag` (charge.ts), `Graph` (graph.ts).
- The tutorial runs no level and no engine: its steps are scripted. What it shows is drawn by the game's own screen
  code, used without a level: `MapSurface` (game/map.ts) draws its four machines as the game draws its own and answers
  the geometry (which machine is under the finger, the path between two); `MapFx` (game/fx.ts) plays the game's
  effects on it (capture, radar, probes, reveal, the worm travelling, the marks, rising icons) on a clock the tutorial
  gives it, so a tap can hurry them; `GlowView` (game/tracks/glow.ts) is the swipe's glow, driven by the tutorial's
  finger instead of the game's gesture; holes sit where the game's renderer puts them (`map.holeAt`,
  `Renderer.holeColor`); the action button is `kit.actionButton`, as INFECT at a level's start. The game's parts
  are these classes with the level wired in: `MapView extends MapSurface`, `Effects extends MapFx`, and `GlowTrack`
  drives a `GlowView`.

## Building the page

- Nothing is ever built from a string of HTML. Every element is made in code, with its attributes and children:
  `h('button', { class: 'btn', id: 'again' }, 'Play again')`, `svgEl('circle', { r: 4 })` (src/dom.ts). A string
  child becomes a text node, so a name, a number or a message from the engine shows as text whatever it holds; there
  is nothing to escape and no `esc()`. Attributes are set one by one (`true` sets an empty one, `false`, `null` and
  `undefined` leave it out); a handler is set on the element (`btn.onclick = …`), never as an `on…` attribute.
- The icons are data (src/icons.ts): an icon is its `<svg>`'s attributes and its shapes, `[tag, attributes, …shapes
  inside]`, built as elements each time one is shown (`icon('back')`, `skIcon(id)`, `shapeIcon(kind)`). The map's
  machines, badges and the rising glyphs (game/map.ts, game/fx.ts) are built the same way.
- A screen is an element: `ui.show(screen, bind)`, `ui.openDrawer(content, bind, onClose)`. What changes in place is
  replaced child by child (`replaceChildren`, `fill(el, …kids)`). Where the renderer must know whether a rebuilt
  piece differs from the last one (the strip, the defenders' panel), it compares the elements themselves
  (`isEqualNode`) against a copy of what it last put in.
- **Lint** (eslint.config.js) bans every way of giving the browser markup or code as a string: `innerHTML`,
  `outerHTML`, `insertAdjacentHTML`, `createContextualFragment`, `DOMParser`/`parseFromString`, `setHTMLUnsafe`,
  `srcdoc`, `document.write`, `eval`, `new Function` and strings passed to timers.
- **Trusted Types** (the browser): `index.html` carries the policy
  `require-trusted-types-for 'script'; trusted-types 'none'`. With it the browser throws on any of those sinks given
  a plain string, and no policy can be created to get round it, so a missed one fails at once instead of quietly
  parsing HTML. It covers the built page and `dist/wormlab.html` (the build copies `index.html`). Browsers without
  Trusted Types ignore it; the lint ban still holds for the source.

## TypeScript

- `tsconfig.json` is strict (`strict`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`) and
  allows only TypeScript that erases to JavaScript (`erasableSyntaxOnly`, `verbatimModuleSyntax`): no enums, no
  namespaces, no parameter properties, type-only imports marked `import type`. So esbuild and Node strip the types
  without compiling anything, and a file reads the same with its types taken out.
- Imports name the file as it is: `./bus.ts`. The one `.js` import is the engine's (`./sim.js`), whose types
  TypeScript takes from `sim.d.ts` next to it.
- No `any`: values of unknown shape (a parsed recording, a field in a stub) are `unknown` until checked.
- tests/ and scripts/ have their own `tsconfig.json` (Node's types); `npm run typecheck` checks all three.
- `npm run lint` is ESLint with typescript-eslint's `recommendedTypeChecked` rules, which use the types: no unsafe use
  of `any`, no forgotten promises (`void` marks a promise left to run on its own), no method passed on unbound, a
  `switch` over a union covers every case.
- **The engine stays JavaScript.** `src/sim.js` decides how a level plays and what a recording replays to; its body
  is kept exactly as it is, and `src/sim.d.ts` declares, by hand, what the rest of the game uses of it (class `Sim`,
  `Machine`, `Cluster`, `SimOption`, …). A change to the engine that others use is a change to both files.
- TypeScript 6 (6.0.x), not 7: typescript-eslint, which the type-aware lint needs, supports TypeScript up to 6.0.

## Pipeline

- `npm run dev`: http://localhost:8000. The page loads `app.js`, which the server bundles from `src/main.ts` on each
  request (esbuild, incremental, with a source map). `src/<name>.js` is that module bundled on its own, as an ES
  module, for the pages in `concepts/` (they import `../src/graph.js`).
- `npm run build`: `dist/`, one script bundled from `src/main.ts` (esbuild: modules and exports nothing uses are left
  out, then minified; `--debug` keeps it readable, `--analyze` lists what it is made of) with the page and the
  styles; it runs from any static host and from the file system (a classic script). `dist/wormlab.html` is the same
  in one self-contained file (the colour plans reach the style picker as data: URLs, through the build-time constant
  `WORMLAB_PLANS`).
- `npm run lint`, `npm run typecheck`, `npm test` (the `.ts` tests run in Node as they are; Node strips the types);
  `npm run check` runs them all and the build. `.github/workflows/ci.yml` runs the same on every push and keeps
  `dist/` as the run's artifact.

# Wormlab: prototype

First playable prototype of the educational worm / AI-worm game described in [DESIGN.md](DESIGN.md).
Working title "Wormlab" is a placeholder.

## Run

`npm install` once, then:

Node 22.18 or later (it runs the TypeScript scripts and tests as they are). `npm install` once, then:

- `npm run dev`: the game at http://localhost:8000, bundled from the TypeScript sources on every reload.
- `npm run build`: `dist/`, one bundled, tree-shaken, minified script with the page and the styles. Open `dist/index.html` from the file system, or put `dist/` on any static host. `dist/wormlab.html` is the same game in one file (styles and script inside), to pass around and open anywhere.
- `npm run check`: lint, typecheck, tests and the build, what the pipeline (`.github/workflows/ci.yml`) runs on every push. Each also runs on its own: `npm run lint` (ESLint with type information), `npm run typecheck` (strict TypeScript), `npm test`.

How the code is organised (classes, the parts of a level, TypeScript, the pipeline): [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

The game is played in **landscape** only (phones held sideways, or any window wider than it is tall); in portrait a *Turn your device* screen covers it.
For now, progress is kept in memory only: reloading the page starts from scratch (anything an older version saved in `localStorage` is wiped on load). *Menu → Reset progress* starts over without a reload.

## Files

| File | Content |
|---|---|
| `src/main.ts` | Entry point: builds the app (`App`: screens, launcher, tutorial) and the console handle `window.WG` |
| `src/types.ts` | Shared types (parts, commands and events, recordings, the view) |
| `src/data.ts` | Catalog (software, node types, vulnerabilities, skills), tunables (§11), scenarios and the six levels |
| `src/sim.js` | Simulation engine (`Sim`, §7, §8), no DOM: also runs in Node, e.g. for balancing. The one JavaScript file; its types are declared in `src/sim.d.ts` |
| `src/graph.ts` | Network graph (`Graph`): machine kinds and shapes, edges (each machine to its segment's router), force layout fitted to the screen's shape, label placement. No DOM |
| `src/dom.ts` | Builds the page in code: `h` (an HTML element), `svgEl` (an SVG element), with attributes and children; text is always text. No HTML strings anywhere (see *Building the page* in `docs/ARCHITECTURE.md`) |
| `src/icons.ts` | The icons, kept as data and built as SVG elements (`icon`, `skIcon`, `shapeIcon`, …) |
| `src/kit.ts` | Shared helpers for every screen: DOM lookups and writes, easing, tweens, the action button |
| `src/charge.ts` | The INFECT button (`ChargeDrag`: hold to fill, drag the glow), used by the level start and the tutorial |
| `src/ui/` | Screens outside a level (`Ui`: start, levels, skills, debrief, drawers), progress (`Progress`), the style picker |
| `src/game/`, `src/game/tracks/` | A level: the launcher (`Games`), the game screen, one part per file, and its animation tracks (see *Game screen* below) |
| `src/tutorial.ts` | The staged first tutorial level (`Tutorial`): a scripted scene with speech bubbles, no simulation. Its map, effects, swipe glow, holes and action button are the game's own (`MapSurface`, `MapFx`, `GlowView`, `kit.actionButton`) |
| `tests/` | `npm test`: the rules without a screen (determinism, recordings and their replay, container, bus) |
| `scripts/` | `build.ts` (the bundle in `dist/`), `serve.ts` (the development server), `bundle.ts` (the esbuild options of both) |
| `css/style.css` | Dark "malicious" palette (§3), landscape layout |
| `css/styles/plan-*.css` | The three colour plans of `concepts/colors.html` (B loads A first). **Plan B is the default** (`index.html` loads it). The palette button at the bottom right of every screen switches between the plans and the original style; the choice lasts until the page reloads |

### Game screen

The game screen is a set of small **parts** that do not call each other's insides. A part names the parts it needs and gets only those (dependency injection); parts talk through one **bus**:

- **Commands** (`bus.post(name, data)`): a wish to change the game ("select this copy", "go inside", "run this skill"). They wait in a queue and are carried out between two engine steps, in order. Each command has exactly one handler. Handlers check that a command makes sense for the game, not whether the player may give it now: the modes keep input away, and a replay gives the same commands without any input.
- **Events** (`bus.emit(name, data)`, `bus.on(name, fn)`): something has happened ("a copy was selected", "the zoom started", "the engine captured a machine"). Any part may listen; whoever emits does not know who listens.

Each part is a class with a `static key` (the name it is built under) and `static needs`; its constructor gets the parts it needs as one object. `core/container.ts` (`Container`) builds the parts for one level from the classes in `parts.ts` (all of them, or only some and what they need: `WG.game.compose(provided, { only })`), refuses cycles, unknown or doubled names, and takes them apart again with `dispose()`. Besides the parts, a part may need values the launcher provides: `level`, `opts`, `bus`, `config`, `fingerprint`, `tracks`, `ui`, `charge`, `buzz`. A listener, a handler or a part of the frame that throws is reported (`core/report.ts`: thrown again on its own, once per place and message, afresh for each level) and the rest go on. An error inside an engine step is different: the engine may be half-stepped, so the clock stops for the rest of the level (`clock:broken`); the screen still draws and the player can still leave. A flush that runs more than 5000 commands (handlers posting each other) stops and is reported.

| File | Part (class) | Needs | What it does |
|---|---|---|---|
| `games.ts` | | | The launcher (`Games`, `WG.game`): starts a level, ends it, replays and verifies recordings; `WG.game.config` |
| `core/` | | | The container (`Container`), the bus (`Bus`), error reports (`ErrorReporter`), the rules' fingerprint |
| `parts.ts` | | | The part classes in build order, and the rules in the fingerprint |
| `state.ts` | `state` (`GameState`) | level, opts | The running level (`WG.game.session`): the engine and its seed, the **modes** (a stack), the **view** (selected copy, defenders' panel, strand shown; read only from the modes: opening, inside, menu, teach), the attack **orders**, what the map still holds back (**pending**) and the gesture in progress. Queries every part asks (`state.q`: captured, known, cluster, what a cluster is doing, attackable, joinable; `allows`, `escape`, `clickable` for the modes). Nothing here draws or listens. |
| `modes.ts` | `modes` (`Modes`) | state, bus | The modes and their settings (`WG.game.MODES`), and entering and leaving them; ends a zoom the zoom track never ended |
| `skills.ts` | `skills` (`Skills`) | state, bus | The skills a copy has, grouped into classes, and running one (`skill:ran`) |
| `map.ts` | `map` (`MapView`) | state, bus | Layout and geometry of the map, the SVG, paths between machines (`map:mounted`, `map:resized`). `MapView` extends `MapSurface`, which draws any laid-out network and answers its geometry (the tutorial draws its own with it) |
| `input.ts` | `input` (`Input`) | map | Pointer and key events on the map, turned into `down / move / up / cancel / activate`, each with the machine under it |
| `gesture.ts` | `gesture` (`Gesture`) | state, bus, rules | One gesture at a time: `press → hold (charging) → held`, `swipe` (the machines passed, the one under the finger), `drift`. Emits `gesture:*`; knows nothing of what they mean. A mode without gestures drops the gesture in progress, and its lift is no tap |
| `rules.ts` | `rules` (`Rules`) | state, config, skills | Which machine takes a hold or a swipe, how long a hold takes, when the map takes no gestures (the modes) |
| `controls.ts` | `controls` (`Controls`) | state, bus, config, gesture, skills | What a gesture means: listens to `gesture:*` and posts commands; Escape posts what the modes say. `WG.game.config.hold` picks what a hold does: `'zoom'` (default) or `'fan'` (the skill fan) |
| `actions.ts` | `actions` (`Actions`) | state, bus, skills, modes | Handles the commands that change the view, the modes or the engine; emits what happened. Never draws, animates or buzzes |
| `orders.ts` | `orders` (`Orders`) | state, bus, skills | The standing attack orders: the `order` command, and one step per engine tick when a cluster is ready |
| `clock.ts` | `clock` (`Clock`) | state, bus, orders, replay | One tick of game time, always in the same order: the commands due, the engine step, the orders. Stops for good on an error inside a step |
| `record.ts` | `record` (`Recorder`) | state, bus, level, opts, fingerprint | Every command with the tick it ran at, the seed and what the game started from (`log()`) |
| `replay.ts` | `replay` (`Replayer`) | state, bus, modes, opts, fingerprint | A recording plays itself, then hands over to the player; `WG.game.verify` checks one without the screen |
| `watch.ts` | `watch` (`Watch`) | state, bus | Compares the engine with the last frame and emits `engine:changed` (captured, discovered, marks) |
| `fx.ts` | `fx` (`Effects`) | state, bus, map | One-shot effects for what happened (captures, radar, probes, pops); the first copy lands on `opening:landed`, or on `begun` when a replay began the game. `Effects` extends `MapFx`, which draws the effects on any map with a clock it is given (the tutorial's can be hurried by a tap) |
| `traffic.ts` | `traffic` (`Traffic`) | state, bus, map | The packets on the links |
| `anim.ts` | `anim` (`Anim`) | state, bus, map, tracks | Runs the animation **tracks** (`tracks/*.ts`, each a class that extends `Track`; `tracks/index.ts` lists them in order), one step each per frame: `press` (a still finger sinks the machine), `select` (the ring builds, the copy grows; the bounce; letting go unwinds), `shake` (a held copy trembles), `zoom` (into a machine and back), `glow` (the gesture's halo, orb, tether and links) |
| `render.ts` | `render` (`Renderer`) | state, bus, map, traffic | The state, drawn every frame: HUD, machines and links, orders, bubbles, the strip or the panel, the inside of a machine. Worked out again each frame; the DOM is written only where it shows something else |
| `fan.ts` | `fan` (`Fan`) | state, bus, map, skills | The skill fan (view only): opens on `fan:open`, reports what is under the finger with `fan:aim` |
| `tree.ts` | `tree` (`MutateTree`) | state, bus, ui | The Mutate overlay |
| `dialogs.ts` | `dialogs` (`Dialogs`) | state, bus, ui, modes | Teaching cards (the teach mode) and the leave dialog |
| `opening.ts` | `opening` (`Opening`) | state, bus, map, charge | The INFECT opening, then posts `begin` (not in a replay: the recording begins the game) |
| `haptics.ts` | `haptics` (`Haptics`) | bus, buzz | Vibration, from events only |
| `loop.ts` | `loop` (`Loop`) | state, bus, clock, gesture, traffic, watch, dialogs, render, anim | The frame |
| `screen.ts` | | | The game screen (`GameScreen`): builds its elements, wires the buttons (each only posts a command), starts the loop and the opening; at `level:over` the launcher keeps the recording and shows the debrief |

**Modes.** What the screen is in is a stack: `play` at the bottom, then `opening`, `replay`, `teach`, `mutate`, `leave`, `inside`, `zoom` while they last. Each mode is a row of settings in `modes.ts`:

| Setting | Meaning | Over the stack |
|---|---|---|
| `clock` | the engine runs | on unless a mode on the stack turns it off |
| `gestures` | the map takes holds, swipes and taps | on unless a mode turns it off |
| `cards` | a teaching card may show | on unless a mode turns it off |
| `escape` | the command Escape posts | the topmost mode that names one; `null` turns Escape off while that mode is on the stack |
| `clicks` | what may be clicked in the game screen | every mode that names a selector must let the click by |

A new mode is a new row, entered and left where it starts and ends (`modes.enter(name, data)`, `modes.leave(name)`); nothing else has to learn about it. The table and the entries on the stack are frozen. The zoom mode ends with the zoom track's `zoom:end`; should that not come within 2 s of leaving the inside, `modes` takes it off and reports it, so that a broken animation cannot keep the game waiting.

**One writer per piece of state.** Every part may read the state; each piece has one part that writes it:

| State | Written by |
|---|---|
| `view` | `actions` |
| `modes` | `modes` (asked by `actions`, `dialogs`, `replay`, and by the zoom's events) |
| `orders` | `orders` |
| `pending` | `fx` |
| `input` | `gesture` (`input.intent`: `controls`) |
| `sim` | the engine, through commands and the clock |

**Commands** are checked against the engine, not the map (`q.hasCopy`, not `q.isCopy`: a copy the map does not show yet is still a copy), so that a command does the same live and replayed: `select`, `poke`, `closePanels`, `openDefense`, `toggleStrand`, `enter`, `exit`, `setCompute`, `link`, `run`, `lieLow`, `mutate`, `learn`, `askLeave`, `leave`, `closeMenu`, `begin` (actions); `order` (orders).

**Events:** `gesture:tap / holdStart / holdCancel / hold / heldMove / heldEnd / heldCancel / swipeStart / swipeEnter / swipeLeave / swipeEnd / swipeCancel`; `swipe:target`, `swipe:picked`, `fan:open`, `fan:close` (controls); `fan:opened`, `fan:aim` (fan); `selected`, `poked`, `entered`, `exited`, `linked`, `lowered`, `mutate:opened`, `menu:closed`, `leave:asked`, `begun` (actions); `mode:entered`, `mode:left` (modes); `order:given`, `order:stopped`; `skill:ran`; `select:landed`, `bounce:landed` (select track), `zoom:start`, `zoom:end` (zoom track); `engine:changed` (watch); `map:mounted`, `map:resized`; `opening:aim`, `opening:dropped`, `opening:landed`; `panel:touch`; `replay:done`; `clock:broken`; `level:over` (loop).

**Each frame** (`loop.ts`): carry out the queued commands; while the modes let the clock run and the tab is shown, game time passes: as many ticks as the frame holds (`clock.tick`: the commands due, the engine step, the orders), and the packets move; the gesture's clock; `watch` emits what the engine changed; teaching cards; carry out the commands posted meanwhile; draw; step the animation tracks. When the level is over: `level:over`.

**Recording and replay.** Every level is recorded: the seed, the options that shape the engine, a fingerprint of the rules and every command with the tick it ran at (a few kB for a level). The engine is deterministic for a seed, and every change to it goes through a command or the clock, so a recording plays out exactly:

- `WG.game.lastLog` is the last level's recording (`WG.game.current.record.log()` the running one's). Copy it into a bug report: `copy(JSON.stringify(WG.game.lastLog))`.
- `WG.game.replay(log, { speed: 20 })` plays it on the game screen. Only leaving takes input until the replay reaches where the recording ended; there it says whether the engine matches (`replay:done`) and the player takes over. A recording that stops the clock for good (3 s with nothing to start it again) ends the replay there (`error: 'stuck'`). Teaching cards wait while a replay runs and are dropped when it ends. A replay changes no progress.
- `WG.game.verify(log)` runs it without the screen (only the game's rules are built) in milliseconds: `{ match, sameCommands, tick, outcome, error }`; `error` is `'stalled'` when the clock stopped for good, or the engine's error.
- When the rules change (data, engine, or the parts that change the game; comments and blank space do not count), old recordings still play, with a warning (the fingerprint differs): in a prototype they are a hint, not a promise. For a test, record and verify in the same build. Helpers outside the `Sim` class in `sim.js` are not in the fingerprint (the classes in it are listed in `parts.ts`). The fingerprint of the sources differs from that of a minified build; the digest at the end still tells.

In the browser console: `WG.game.session` is the running level's state, `WG.game.current` all its parts (`WG.game.current.parts` lists what each needs, `WG.game.current.bus.trace` the last commands and events), and `WG.game.post('select', { id: 'pc-01' })` posts a command.

Headless example (Node 22.18 or later, from the repository's root; `node --input-type=module`):

```js
import { LEVELS } from './src/data.ts';
import { Sim } from './src/sim.js';
const sim = new Sim(LEVELS[0], { seed: 1, build: { aggression: 1 } });
while (!sim.outcome) sim.step();
console.log(sim.compute.earned, sim.goalReached, sim.lessons());
```

## What is in

- Start screen: two small panes, **Tutorial** and **AI-Worm** (picture and title only); Skills (brain icon) and the menu (modes, how to play, about, credits, reset) at the top.
- **Level start:** tapping a level opens the game right away; there is no mission card. The game waits with patient zero still clean. INFECT at the bottom starts empty: held down, it fills with red (let go early and it empties again); full, it turns into the red glow, which follows the finger, beating. Dropped on the marked machine (a still ring with a pulse behind it), the glow snaps on, sinks in, and the machine is hit; dropped anywhere else, it flies back into the button, which empties. On a keyboard, holding Enter or Space fills the button and the glow goes to the machine by itself. As in the tutorial's first infection. For an AI-worm the machines it can see appear around it after the hit. Then the level runs.
- **First tutorial level (staged, in progress):** the first tap on Tutorial starts it right away. A Welcome card (four short pages), then one laptop with speech bubbles: targets, the vulnerability bar, INFECT (held until full, its glow dragged onto the laptop, as at a level's start), three unknown "?" machines, *Discover new hosts* reveals a server, a router and a second laptop; *Scan hosts* finds the same vulnerability on the router and the server; a short note on each; the player infects the server with a swipe, as in the game: a ghost finger slides from the infected laptop to the server along a dotted line, again and again, until the player slides theirs (the glow follows the finger and snaps onto the server; lifted short, it fades and the ghost finger shows the way again; Enter or Space on the laptop does it from the keyboard); the worm passes through the router; the compute bar appears and both infected machines produce compute (a small "+4" or "+8" rises above each, as in the game); the goal is to steal compute resources from the network. A tap anywhere outside the speech bubble moves things along: it shows the rest of a text that is still typing, then works as Next; otherwise the next animation starts at once and running ones jump to their end. Buttons and the marked machine keep their own meaning. It stops there for now. Later taps open the level list.
- **Tutorial (worm):** 3 levels, all open, highlighted once played (compute goal reached). Each level starts with a fixed build (the one that wins it); the worm then spreads blindly on its own.
- **AI-worm (campaign):** 3 sequential levels, unlocked by compute goals; a **Skills** screen: one tab per class (attack, stealth, reconnaissance, coordination), each a tree of icons. Tap an icon for its title and description. Between levels the screen only shows what the worm has: skills are learned in a level, by *Mutate*. A skill can be learned once the skill above it is owned; the six start skills are the roots. The worm takes every owned skill into a level; compute does not carry over.
  Skills in four classes (attack, stealth, reconnaissance, coordination), each with a compute cost to run.
  **Clusters** (DESIGN.md §7.9.6): the player links copies to a message board with a swipe (see the controls below); they form a cluster with it. A board linked to another board joins its network (they share the cluster's board heat equally). A link carries while the board does not lie low and the firewall lets the two talk; a copy without one is a cluster of one.
  Each cluster has one compute setting (Low/Medium/High), pooled compute and one LLM prompt: the player picks any skill the worm has,
  which takes effect at once; then the cluster recharges (gathers the skill's cost from its pool) before its next prompt. Every skill needs a minimum cluster capacity (compute of its members).
  *Lie low* works per machine, at any time: for 4 days it gives no compute and cools down; a board that lies low breaks its cluster up. *Mutate* opens the skill tree: the whole cluster splits into two new strands (half of its copies each), and the whole worm learns the picked skill at once; the cluster's recharge grows with the skill. Tap a strand's countdown to see its copies. Owning more than the six start skills makes the worm louder and less reliable at copying itself.
  Board traffic is drawn on the map (red packets, more with more compute). Two days after the alert reaches *Malicious behaviour detected*, strict firewall rules block board traffic between segments
  (blue packets stop at the router, routers show a shield); the attack skill *Exploit firewall* opens a hole for 6 days.
  reconnaissance in two steps: *Discover hosts* (fog of war), then *Discover vulnerabilities* (holes on known machines nearby; exploits need it).
  **Attacks are orders:** a swipe from a copy onto a machine its cluster can reach. From then on the cluster works on it whenever it is ready, until the machine is taken: *Discover vulnerabilities* while it is not scanned, *Exploit* (or *Trick AI assistant*) with a hole it can reach, again after a miss, and *Research vulnerability* in its software when no hole is known (once the worm has learned Research). The copy the swipe came from attacks if it can. The first attack in a level never fails.
  Every other skill happens at once, at the machine that is held (e.g. *Discover vulnerabilities*, *Lie low*) or for the whole cluster (*Mutate*, *Research*).
  Message boards (knowledge sharing + compute bonus + board risk), autonomous spreading, tricking AI assistants via mail,
  decoy, ticket flood, mail to spam, become admin and fake logs, encrypted board traffic, stolen passwords, *Mutate* (two new strands for a cluster), research of new zero-days.
- **Suspicion** per machine that runs the worm (called heat in the code and DESIGN.md): compute (intensity of the setting, machine size), network activity (exploits, recon, mail, board traffic)
  and how closely it is watched (machine type, alert stage, a watched segment) fill it. Only the *Lie low* action lowers it. A full bar takes the machine
  offline for inspection: the copy is lost, and the defenders start to analyse its **strand**. When that countdown runs out, every copy of the
  strand is deleted. *Mutate* splits a cluster into two new strands before that, so one analysis only catches half of it. Worm levels have one strand and their own, gentler suspicion scale.
- An **alert value** only rises (heat, machines taken offline, worms found, strands analysed) and sets five stages: Normal activity,
  Suspicion raised, Malicious behaviour detected (CVE timers start, firewall), Alert (non-essential hops, mail server offline, password reset,
  faster patches), Ultima ratio (segments where the worm was found shut down). CVE timers per vulnerability with patch rollout by cadence; n-days.
  The round ends when no copy is left or the player leaves.
- Teaching cards (shown once), debrief with timeline chart and "What would have stopped this?".

## Game screen

- The network is a graph. Four kinds of machines, from least to most compute, each with its own icon (drawn in `src/graph.ts`, slightly bigger the more compute it has): **printer** (body, paper going in on top, paper coming out of the slot; 1 CU), **router** (flat body with two antennas and status lights; 2 CU), **laptop / PC** (screen over a keyboard base; 4 CU), **server** (rounded boxes stacked on top of each other, a status light in each; every extra box doubles the compute: 2 boxes = 8 CU for mail, web, VPN, git, management and directory servers, 3 boxes = 16 CU for the backend data and compute servers, 4 boxes = 32 CU for the GPU server; more boxes make it taller). The old database cylinder is kept in `src/graph.ts` as the `database` icon, unused for now. There is no machine-type legend.
- **Network segments** are dashed rounded boxes with their name on the top border; routers between segments sit outside the boxes.
- **Holes:** every vulnerability the worm knows has its own colour (orange, teal, periwinkle, …; not red, yellow, blue or purple, which already mean something). A clean machine shows a small dot on its ring for each hole the worm could use there, hollow once that machine is patched. The top legend lists the known vulnerabilities with the number of visible machines still open; an entry is struck through once all are patched. The same dots mark vulnerability names in the defenders' panel. In AI-Worm mode dots only show once a copy has run *Discover vulnerabilities* there, and each cluster uses only what it knows itself (shared at once inside a cluster).
- Grey machines are clean. Machines running the worm are red in both modes. Isolated machines turn blue inside a dashed blue ring; unknown machines (AI fog of war) are a dashed "?".
- The red **fill** of a machine is its heat: it rises from empty to full as a detection gets more likely (on the map only; the tutorial still fills with compute).
- The **ring** shows only around the selected copy (the one tapped last): its compute setting in three segments: Low lights one, Medium two, High all three (all dark while it lies low; a classic worm is always at High). Copies in a watched segment wear a small eye badge (4 days after a machine there was taken offline). Machines taken offline are drawn in blue with a dashed ring.
- Top left: **⚡ compute** connected right now (CU per day) and progress towards the goal. Top right: the number of copies running, and a countdown per strand under analysis (name, time left, copies of that strand). Bottom: the defenders' **alert stage** by name and colour (blue, yellow, orange, red, black), and the alert value as one continuous bar with a vertical marker at each stage. Tap it for details (stage, countermeasures, vulnerability stages).
- No log: small icons rise from machines and fade (infected, taken offline, cleaned, patched, message board, mutated, learned an exploit, cooled down).
- Compute notifications ("+12"): each machine collects its share of the earned compute and shows it on its own random clock, every 3–6 in-game days, so they never pop all at once.
- **Controls** (made for touch; a mouse works the same way):
  - **Tap** a machine the worm runs on: it sinks under the finger; then its compute ring builds itself in about a quarter of a second (the three segments sweep round from the top) while the machine grows with it, and when the ring closes the machine squashes and a red wave goes out. Tapping it again replays it. Letting go plays it backwards: the ring unwinds to the top, last segment first, while the machine shrinks back (when another machine is picked, both happen at once). A slim **strip** takes the place of the defenders' bar at the bottom: icon, name and type with the cluster (*copies · capacity · strand*), this machine's **compute power** (bar: share of its capacity in use) with the cluster's selector (Low / Medium / High), and its **suspicion**. Worm mode: the selector is locked at High, because a classic worm cannot throttle itself. Any other machine shows nothing: it plays the same grow and squash, then settles back. A tap elsewhere (or Escape) closes the strip; it never opens on its own.
  - **Hold** a copy (both modes): it glows red and starts to tremble, more the longer it is held. After about three quarters of a second the map **zooms into it**: the copy glides to the middle and grows, everything else fades, and the inside of the machine opens from within its ring until it fills the screen. For now the inside is a blank screen with a back button (Escape works too); going back plays the zoom in reverse. The game waits while the player is inside. Letting go before the zoom is a tap.
  - The **skill fan** is still there behind a switch, for testing: `WG.game.config.hold = 'fan'` in the browser console makes a hold open it again (AI-Worm). Hold on for about half a second: the rest of the map darkens and the skill classes fan out above the copy (below or beside it when there is no room): **Stealth** and **Recon**, and **Attack** once the worm has an attack that needs no target (*Spread on its own*, *Steal passwords*, *Exploit firewall*). A class is purple while its cluster can run one of its skills now. Swipe onto a class: its skills fan out beyond it (dashed when not possible here and now). The skill under the finger is named at the top of the map: what it does here, or why it cannot, with its cost and the estimated recharge. Let go on a skill to run it; let go anywhere else and nothing happens. *Mutate* opens the skill tree. Machines that lie low wear a moon badge. With the zoom (the default) skills other than the attack orders cannot be run from the map.
  - **Swipe** from a copy towards a machine its cluster can reach: a red glow follows the finger, beating once a second (a fast swell, a slow release), and snaps onto the machine (where it holds still). Let go there and the cluster attacks it from then on (see *Attacks are orders* above). A dotted red line with a turning ring marks the order, grey while the cluster can do nothing about it. One order per copy; the same swipe again stops it.
  - **Swipe** from a copy onto another copy: from then on only copies count (the other machines fade) and every copy the finger passes is picked, with a red line from the first one. Let go and they all relay to the first copy, which becomes a message board (its cluster recharges the board's cost): one cluster.
  - **Hold and drag INFECT** at a level's start: see *Level start* above.
- AI-Worm prompts: a cluster that starts waiting for a prompt shows a small purple bubble at its board (a lone copy: at the copy) that slowly fades away after a moment; then a small brain badge next to the eye badge marks it as waiting. Tapping the bubble selects its machine; the skills are in the fan of any member (hold it, with the fan switched on). The skill happens right away (a grey ✕ marks a failed attempt; a light bulb marks a researched hole). While the cluster recharges there is no bubble, no badge and no clock; a new bubble appears when it is ready.
- No speed controls: the game runs at one fixed pace (Worm levels a bit faster than AI-Worm levels) and only pauses while a teaching card or the leave dialog is open, while the player is inside a machine, or the tab is hidden.

## Not yet / simplified

- Compute links between edge devices (§7.9.4) are not implemented.
- Worm target strategy is always `random`; patient zero is fixed per level.
- Level content is a first draft; the worm levels will be redesigned (DESIGN.md §12).
- Balance values are first guesses, tuned only with headless runs.
- On a phone the biggest network (Example Corp, 25 machines) is drawn small; zoom and pan are not implemented yet.

# Wormlab: prototype

First playable prototype of the educational worm / AI-worm game described in [DESIGN.md](DESIGN.md).
Working title "Wormlab" is a placeholder.

## Run

Open `index.html` in a browser; no build step and no server needed. The game is played in **landscape** only (phones held sideways, or any window wider than it is tall); in portrait a *Turn your device* screen covers it.
For now, progress is kept in memory only: reloading the page starts from scratch (anything an older version saved in `localStorage` is wiped on load). *Menu → Reset progress* starts over without a reload.

## Files

| File | Content |
|---|---|
| `js/data.js` | Catalog (software, node types, vulnerabilities, skills), tunables (§11), scenarios and the six levels |
| `js/sim.js` | Simulation engine (§7, §8), no DOM: also runs in Node, e.g. for balancing |
| `js/graph.js` | Network graph: machine kinds and shapes, edges (each machine to its segment's router), force layout fitted to the screen's shape, label placement. No DOM |
| `js/kit.js` | Shared helpers for every screen: DOM, easing, tweens, icons |
| `js/charge.js` | The INFECT button (hold to fill, drag the glow), used by the level start and the tutorial |
| `js/ui.js` | Screens outside a level (start, levels, skills, debrief, drawers), progress, the style picker |
| `js/game/*.js` | The game screen, one system per file (see *Game screen* below) |
| `js/tutorial.js` | The staged first tutorial level: a scripted scene with speech bubbles, no simulation |
| `css/style.css` | Dark "malicious" palette (§3), landscape layout |
| `css/styles/plan-*.css` | The three colour plans of `concepts/colors.html` (B loads A first). **Plan B is the default** (`index.html` loads it). The palette button at the bottom right of every screen switches between the plans and the original style; the choice lasts until the page reloads |

### Game screen

The game screen keeps apart what is true, what the player does, and what moves:

| File | System | What it does |
|---|---|---|
| `state.js` | State | The running level (`WG.game.session`): the engine, the **view** (selected copy, defenders' panel, strand shown, the machine the player is inside, opening, dialogs), the attack **orders**, what the map still holds back (**pending**) and the gesture in progress. Queries every system asks (`game.q`: captured, known, cluster, what a cluster is doing, attackable, joinable). Nothing here draws or listens. |
| `input.js` | User input | Pointer and key events on the map, turned into `down / move / up / cancel / activate`, each with the machine under it. |
| `gesture.js` | User input state | One gesture at a time: `press → hold (charging) → held`, `swipe` (the machines passed, the one under the finger), `drift`. Its clock runs with the frame. It knows nothing of the game. |
| `controls.js` | Controls | What a gesture means: which machines take a hold or a swipe, and which action each step calls. `WG.game.controls.hold` picks what a hold does: `'zoom'` (default) or `'fan'` (the skill fan). |
| `actions.js` | Actions | Everything the player can make happen: select, open the panel, show a strand, go inside a machine and out, set compute, give an order, link copies, run a skill, lie low, Mutate. They change the state and start effects; they never draw. |
| `orders.js` | Actions | Carries out the standing attack orders when a cluster is ready. |
| `render.js` | Drawing | The state, drawn every frame: HUD, machines and links, orders, bubbles, the strip or the panel, the inside of a machine. |
| `anim.js` | Animation state | What moves over time: press, the selected copy's ring and growth, the bounce, the hold's shake, the gesture's glow, and the zoom into a machine and back. |
| `fx.js` | Effects | One-shot effects for what the engine decided (captures, radar, probes, pops). |
| `map.js`, `traffic.js`, `fan.js` | | The map's layout and geometry, the packets on the links, the skill fan. |
| `screen.js` | | Starts a level, wires the DOM to the systems, runs the frame, the opening, teaching cards, leaving. |

Each frame: the engine ticks (unless the game waits), the gesture's clock, the view follows the engine, effects notice changes, the state is drawn, the animations step.

Headless example:

```js
require('./js/data.js'); const WG = require('./js/sim.js');
const sim = new WG.Sim(WG.LEVELS[0], { seed: 1, build: { aggression: 1 } });
while (!sim.outcome) sim.step();
console.log(sim.compute.earned, sim.goalReached, sim.lessons());
```

## What is in

- Start screen: two small panes, **Tutorial** and **AI-Worm** (picture and title only); Skills (brain icon) and the menu (modes, how to play, about, credits, reset) at the top.
- **Level start:** tapping a level opens the game right away; there is no mission card. The game waits with patient zero still clean. INFECT at the bottom starts empty: held down, it fills with red (let go early and it empties again); full, it turns into the red glow, which follows the finger. Dropped on the marked machine (a still ring with a pulse behind it), the glow snaps on, sinks in, and the machine is hit; dropped anywhere else, it flies back into the button, which empties. On a keyboard, holding Enter or Space fills the button and the glow goes to the machine by itself. As in the tutorial's first infection. For an AI-worm the machines it can see appear around it after the hit. Then the level runs.
- **First tutorial level (staged, in progress):** the first tap on Tutorial starts it right away. A Welcome card (four short pages), then one laptop with speech bubbles: targets, the vulnerability bar, INFECT (held until full, its glow dragged onto the laptop, as at a level's start), three unknown "?" machines, *Discover new hosts* reveals a server, a router and a second laptop; *Scan hosts* finds the same vulnerability on the router and the server; a short note on each; the player infects the server (hold INFECT until full, drag its glow onto the server; the worm passes through the router); the compute bar appears and both infected machines produce compute (a small "+4" or "+8" rises above each, as in the game); the goal is to steal compute resources from the network. A tap anywhere outside the speech bubble moves things along: it shows the rest of a text that is still typing, then works as Next; otherwise the next animation starts at once and running ones jump to their end. Buttons and the marked machine keep their own meaning. It stops there for now. Later taps open the level list.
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

- The network is a graph. Four kinds of machines, from least to most compute, each with its own icon (drawn in `js/graph.js`, slightly bigger the more compute it has): **printer** (body, paper going in on top, paper coming out of the slot; 1 CU), **router** (flat body with two antennas and status lights; 2 CU), **laptop / PC** (screen over a keyboard base; 4 CU), **server** (rounded boxes stacked on top of each other, a status light in each; every extra box doubles the compute: 2 boxes = 8 CU for mail, web, VPN, git, management and directory servers, 3 boxes = 16 CU for the backend data and compute servers, 4 boxes = 32 CU for the GPU server; more boxes make it taller). The old database cylinder is kept in `js/graph.js` as the `database` icon, unused for now. There is no machine-type legend.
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
  - The **skill fan** is still there behind a switch, for testing: `WG.game.controls.hold = 'fan'` in the browser console makes a hold open it again (AI-Worm). Hold on for about half a second: the rest of the map darkens and the skill classes fan out above the copy (below or beside it when there is no room): **Stealth** and **Recon**, and **Attack** once the worm has an attack that needs no target (*Spread on its own*, *Steal passwords*, *Exploit firewall*). A class is purple while its cluster can run one of its skills now. Swipe onto a class: its skills fan out beyond it (dashed when not possible here and now). The skill under the finger is named at the top of the map: what it does here, or why it cannot, with its cost and the estimated recharge. Let go on a skill to run it; let go anywhere else and nothing happens. *Mutate* opens the skill tree. Machines that lie low wear a moon badge. With the zoom (the default) skills other than the attack orders cannot be run from the map.
  - **Swipe** from a copy towards a machine its cluster can reach: a red glow follows the finger and snaps onto the machine. Let go there and the cluster attacks it from then on (see *Attacks are orders* above). A dotted red line with a turning ring marks the order, grey while the cluster can do nothing about it. One order per copy; the same swipe again stops it.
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

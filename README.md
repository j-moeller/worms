# Wormlab: prototype

First playable prototype of the educational worm / AI-worm game described in [DESIGN.md](DESIGN.md).
Working title "Wormlab" is a placeholder.

## Run

Open `index.html` in a browser; no build step and no server needed. It is built for phones (portrait), but works on desktop too.
Progress is stored in `localStorage` (key `wormlab.progress.v1`); *Menu → Reset progress* clears it.

## Files

| File | Content |
|---|---|
| `js/data.js` | Catalog (software, node types, vulnerabilities, skills), tunables (§11), scenarios and the six levels |
| `js/sim.js` | Simulation engine (§7, §8), no DOM: also runs in Node, e.g. for balancing |
| `js/ui.js` | Screens, map, game loop, progress |
| `css/style.css` | Dark "malicious" palette (§3) |

Headless example:

```js
require('./js/data.js'); const WG = require('./js/sim.js');
const sim = new WG.Sim(WG.LEVELS[0], { seed: 1, build: { aggression: 1 } });
while (!sim.outcome) sim.step();
console.log(sim.compute.earned, sim.goalReached, sim.lessons());
```

## What is in

- Start screen with the two panes, menu (modes, how to play, about, credits, reset).
- **Worm (tutorial):** 3 levels, all open, highlighted once played (compute goal reached). Build screen with budget: extra exploits, aggression, stealth, persistence, credential module. The worm then spreads blindly on its own.
- **AI-worm (campaign):** 3 sequential levels, unlocked by compute goals; wallet and skills shop.
  Per-node compute setting (Off/Low/Med/High), decision events with three options and a 30 s timer (random pick on timeout),
  recon / fog of war, message boards (knowledge sharing + compute bonus + board risk), autonomous spreading, self-replicating prompt via mail,
  decoy, ticket flood, mail to spam, stolen credentials, re-code (variants vs. signatures), research of new zero-days.
- Per-node suspicion, investigation meter → *Found* → Contained bar; incident states with countermeasures
  (non-essential hops shut down, mail server offline, password reset); CVE timers per vulnerability with patch rollout by cadence; n-days.
- Teaching cards (shown once), event ticker, debrief with timeline chart and "What would have stopped this?".

## Not yet / simplified

- Compute links between edge devices (§7.9.4) are not implemented.
- Worm target strategy is always `random`; patient zero is fixed per level.
- Level content is a first draft; the worm levels will be redesigned (DESIGN.md §12).
- Balance values are first guesses, tuned only with headless runs.
- Touch targets on the map are about 34 px (below the 44 px guideline) on small phones.

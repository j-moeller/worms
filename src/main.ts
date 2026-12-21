/* The entry point: builds the app (the screens, the launcher, the tutorial), connects them and shows the start
 * screen. It also makes the one global, window.WG: a handle for the console and the browser tests.
 *   WG.game      the launcher (Games): start, current, session, post, lastLog, replay, verify, config, tracks
 *   WG.ui        the screens outside a level (Ui): progress, play, show, …
 *   WG.tutorial  the staged first level
 *   WG.Sim, WG.Bus, WG.Graph, and the data tables (WG.LEVELS, WG.TUN, …) */
import * as data from './data.ts';
import { Sim } from './sim.js';
import { Graph } from './graph.ts';
import { buzz } from './kit.ts';
import { charge } from './charge.ts';
import { Bus } from './game/core/bus.ts';
import { Games } from './game/games.ts';
import { Tutorial } from './tutorial.ts';
import { Ui } from './ui/ui.ts';
import type { Charge } from './types.ts';

/** The console's handle on the app (window.WG). */
export type ConsoleHandle = typeof data & {
  game: Games;
  ui: Ui;
  tutorial: Tutorial;
  charge: Charge;
  Sim: typeof Sim;
  Bus: typeof Bus;
  Graph: typeof Graph;
};

declare global {
  interface Window { WG: ConsoleHandle }
}

export class App {
  readonly ui: Ui;
  readonly games: Games;
  readonly tutorial: Tutorial;

  constructor() {
    this.ui = new Ui();
    this.games = new Games({ ui: this.ui, charge, buzz });
    this.tutorial = new Tutorial({ ui: this.ui, charge });
    this.ui.connect({
      startLevel: (level, opts) => this.games.start(level, opts),
      startTutorial: () => this.tutorial.start(),
    });
  }

  /** the start screen */
  start(): void { this.ui.mount(); }

  /** the console's handle on the app */
  console(): ConsoleHandle {
    return Object.assign({ game: this.games, ui: this.ui, tutorial: this.tutorial, charge, Sim, Bus, Graph }, data);
  }
}

const app = new App();
window.WG = app.console();
app.start();

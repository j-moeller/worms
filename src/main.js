/* The entry point: builds the app (the screens, the launcher, the tutorial), connects them and shows the start
 * screen. It also makes the one global, window.WG: a handle for the console and the browser tests.
 *   WG.game      the launcher (Games): start, current, session, post, lastLog, replay, verify, config, tracks
 *   WG.ui        the screens outside a level (Ui): progress, play, show, …
 *   WG.tutorial  the staged first level
 *   WG.Sim, WG.Bus, WG.Graph, and the data tables (WG.LEVELS, WG.TUN, …) */
import * as data from './data.js';
import { Sim } from './sim.js';
import { Graph } from './graph.js';
import { buzz } from './kit.js';
import { charge } from './charge.js';
import { Bus } from './game/core/bus.js';
import { Games } from './game/games.js';
import { Tutorial } from './tutorial.js';
import { Ui } from './ui/ui.js';

export class App {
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
  start() { this.ui.mount(); }

  /** the console's handle on the app */
  console() {
    return Object.assign({ game: this.games, ui: this.ui, tutorial: this.tutorial, charge, Sim, Bus, Graph }, data);
  }
}

const app = new App();
/** @type {any} */ (window).WG = app.console();
app.start();

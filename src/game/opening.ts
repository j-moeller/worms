/* The opening, as in the tutorial: hold INFECT, drag its glow onto the first machine. The engine has placed
 * patient zero already; until the glow lands the map shows it clean and the game waits. It says what happens
 * (opening:aim when the glow is out, opening:dropped, opening:landed) and posts 'begin' when the game may run.
 * The INFECT widget itself is charge.ts. */
import { $, reduceMotion, I, SPRING, later } from '../kit.ts';
import { shapeOf } from '../graph.ts';
import type { Bus } from './core/bus.ts';
import type { GameState } from './state.ts';
import type { MapView } from './map.ts';
import type { Charge, Parts } from '../types.ts';

export class Opening {
  static readonly key = 'opening';
  static readonly needs = ['state', 'bus', 'map', 'charge'] as const;

  readonly state: GameState;
  readonly bus: Bus;
  readonly map: MapView;
  readonly charge: Charge;
  /** false once the level has ended */
  alive: boolean;

  constructor({ state, bus, map, charge }: Pick<Parts, 'state' | 'bus' | 'map' | 'charge'>) {
    this.state = state;
    this.bus = bus;
    this.map = map;
    this.charge = charge;
    this.alive = true;
  }

  async start(): Promise<void> {
    const { state, bus, map } = this;
    const id = state.view.opening && state.view.opening.id;
    if (!id) return;
    await later(450);
    if (!this.alive) return;
    // the button rises from the bottom, empty
    const btn = document.createElement('button');
    btn.className = 'tact';
    btn.id = 'infect';
    btn.innerHTML = `${I.infect}<span>INFECT</span>`;
    $('.stage').appendChild(btn);
    btn.animate([{ transform: 'translate(-50%, 140%) scale(.8)', opacity: 0 }, { transform: 'translate(-50%, 0) scale(1)', opacity: 1 }], { duration: reduceMotion ? 1 : 560, easing: SPRING });
    setTimeout(() => btn.classList.add('ready'), reduceMotion ? 0 : 380);
    // held until full, it becomes the glow; dropped on the first machine, the worm is in
    let aimed = false;
    const glow = await this.charge.drag(btn, {
      box: $('.stage'),
      target: () => {
        const gn = this.alive && map.byId(id), st = $('.stage');
        if (!gn || !st) return null;
        const p = map.stagePt(gn.x, gn.y), r = st.getBoundingClientRect();
        return { x: r.left + p.x, y: r.top + p.y, r: (shapeOf(gn.icon).r + 12) * p.k };
      },
      onGlow: () => { if (!aimed && this.alive) { aimed = true; bus.emit('opening:aim', { id }); } },
    });
    if (!this.alive) return;
    btn.remove();
    bus.emit('opening:dropped', { id });
    await glow.sink();
    if (!this.alive) return;
    bus.emit('opening:landed', { id });
    await later(600);
    if (this.alive) bus.post('begin');
  }

  dispose(): void { this.alive = false; }
}

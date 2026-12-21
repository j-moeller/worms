/* Actions: the commands that change the view and the engine. Each handler checks the command still makes sense,
 * changes the state, and says what happened (an event). Animations, effects, sounds and dialogs listen to those
 * events; nothing here draws, animates or reads the pointer. Attack orders are orders.ts.
 *   command                      changes                         event
 *   select { id }                view.selected                   selected { id, again }
 *   poke { id }                  (closes the strip / panel)      poked { id }
 *   closePanels                  view.selected, view.defense
 *   openDefense                  view.defense
 *   toggleStrand { name }        view.strand
 *   enter { id } · exit          the inside mode                 entered { id } · exited { id }
 *   setCompute { id, setting }   the cluster's setting (engine)
 *   link { board, ids }          the cluster (engine)            linked { board, ids }
 *   run { cid, o }               the engine (skills.ts)          skill:ran (skills.ts)
 *   lieLow { id }                the engine                      lowered { id }
 *   mutate { cid, o }            the mutate mode                 mutate:opened { cid, o }
 *   learn { cid, o, gain }       the mode, the engine            menu:closed, skill:ran
 *   askLeave · leave             the leave mode · the end        leave:asked · menu:closed
 *   closeMenu                    the menu's mode                 menu:closed
 *   begin                        the opening mode (it ends)      begun
 * Handlers check that a command still makes sense for the game (a copy is a copy, one menu at a time), against
 * the engine, not the map (q.hasCopy, not q.isCopy: a copy still on its way is the map's business), and not
 * whether the player may give it now: the modes keep input away (modes.ts), and a replayed game gives the
 * same commands without any input. The view also follows the engine: a selected copy that is gone, or a strand
 * whose analysis is over, lets go. */
import type { Sim } from '../sim.js';
import type { Bus } from './core/bus.ts';
import type { GameState, Queries } from './state.ts';
import type { Modes } from './modes.ts';
import type { Skills } from './skills.ts';
import type { Commands, Parts, View } from '../types.ts';

export class Actions {
  static readonly key = 'actions';
  static readonly needs = ['state', 'bus', 'skills', 'modes'] as const;

  readonly state: GameState;
  readonly bus: Bus;
  readonly skills: Skills;
  readonly modes: Modes;
  readonly view: View;
  readonly sim: Sim;
  readonly q: Queries;

  constructor({ state, bus, skills, modes }: Pick<Parts, 'state' | 'bus' | 'skills' | 'modes'>) {
    this.state = state;
    this.bus = bus;
    this.skills = skills;
    this.modes = modes;
    this.view = state.view;
    this.sim = state.sim;
    this.q = state.q;
    bus.handle('select', (d) => this.select(d));
    bus.handle('poke', (d) => this.poke(d));
    bus.handle('closePanels', () => this.closePanels());
    bus.handle('openDefense', () => this.openDefense());
    bus.handle('toggleStrand', (d) => this.toggleStrand(d));
    bus.handle('enter', (d) => this.enter(d));
    bus.handle('exit', () => this.exit());
    bus.handle('setCompute', (d) => this.setCompute(d));
    bus.handle('link', (d) => this.link(d));
    bus.handle('run', (d) => this.run(d));
    bus.handle('lieLow', (d) => this.lieLow(d));
    bus.handle('mutate', (d) => this.mutate(d));
    bus.handle('learn', (d) => this.learn(d));
    bus.handle('askLeave', () => this.askLeave());
    bus.handle('leave', () => this.leave());
    bus.handle('closeMenu', () => this.closeMenu());
    bus.handle('begin', () => this.begin());
    // the view follows the engine
    bus.on('engine:changed', () => this.follow());
  }

  /* ---------- the view ---------- */
  select({ id }: Commands['select']): void {
    const v = this.view;
    if (!this.q.hasCopy(id)) return;
    const again = v.selected === id;
    v.selected = id; v.defense = false;
    this.bus.emit('selected', { id, again });
  }

  // a machine that is not a copy: nothing opens; like any tap outside the strip, it closes it
  poke({ id }: Commands['poke']): void { this.closePanels(); this.bus.emit('poked', { id }); }

  closePanels(): void { this.view.selected = null; this.view.defense = false; }

  openDefense(): void { this.view.defense = true; this.view.selected = null; }

  // a strand's countdown tapped: its copies stand out (again: they no longer do)
  toggleStrand({ name }: Commands['toggleStrand']): void {
    const v = this.view;
    v.strand = name && v.strand !== name ? name : null;
    if (v.strand) this.closePanels();
  }

  // into a copy (the map zooms in; the game waits) and back out
  enter({ id }: Commands['enter']): void {
    if (this.view.inside || !this.q.hasCopy(id)) return;
    this.modes.enter('inside', { id });
    this.bus.emit('entered', { id });
  }

  exit(): void {
    const m = this.modes.leave('inside');
    if (m) this.bus.emit('exited', { id: m.id! });
  }

  /* ---------- the game ---------- */
  // the cluster's compute setting (AI-Worm; a classic worm is fixed at High)
  setCompute({ id, setting }: Commands['setCompute']): void {
    const sim = this.sim, n = sim.nodes[id], c = this.state.isAI && n && sim.active(n) && sim.clusterFor(n);
    if (c) sim.setSetting(c.id, setting);
  }

  // copies linked to a board: one cluster
  link({ board, ids }: Commands['link']): void { if (this.sim.link(board, ids)) this.bus.emit('linked', { board, ids }); }

  run({ cid, o }: Commands['run']): void { this.skills.run(cid, o); }

  lieLow({ id }: Commands['lieLow']): void { if (this.sim.lieLow(this.sim.nodes[id])) this.bus.emit('lowered', { id }); }

  // Mutate: the skill tree opens (tree.ts); the game waits until it closes
  mutate({ cid, o }: Commands['mutate']): void {
    if (!o || o.why || this.view.menu) return;
    this.modes.enter('mutate', { cid });
    this.bus.emit('mutate:opened', { cid, o });
  }

  learn({ cid, o, gain }: Commands['learn']): void {
    this.closeMenu();
    this.skills.run(cid, Object.assign({}, o, { gain }));
  }

  askLeave(): void {
    if (this.view.menu) return;
    this.modes.enter('leave');
    this.bus.emit('leave:asked');
  }

  leave(): void {
    if (this.modes.leave('leave')) this.bus.emit('menu:closed');
    this.sim.end('left');
  }

  closeMenu(): void {
    if (!this.modes.leave('mutate') && !this.modes.leave('leave')) return;
    this.bus.emit('menu:closed');
  }

  // the first copy has landed: the game runs
  begin(): void { if (this.modes.leave('opening')) this.bus.emit('begun'); }

  /* the view follows the engine: a selected copy that is gone, or a strand whose analysis is over, lets go */
  follow(): void {
    const v = this.view;
    if (v.selected && !this.q.isCopy(v.selected)) v.selected = null;
    if (v.strand && !this.sim.def.analyses[v.strand]) v.strand = null;
  }
}

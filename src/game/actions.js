/* Actions: the commands that change the view and the engine. Each handler checks the command still makes sense,
 * changes the state, and says what happened (an event). Animations, effects, sounds and dialogs listen to those
 * events; nothing here draws, animates or reads the pointer. Attack orders are orders.js.
 *   command                      changes                         event
 *   select { id }                view.selected                   selected { id, again }
 *   poke { id }                  (closes the strip / panel)      poked { id }
 *   closePanels                  view.selected, view.defense
 *   openDefense                  view.defense
 *   toggleStrand { name }        view.strand
 *   enter { id } · exit          the inside mode                 entered { id } · exited { id }
 *   setCompute { id, setting }   the cluster's setting (engine)
 *   link { board, ids }          the cluster (engine)            linked { board, ids }
 *   run { cid, o }               the engine (skills.js)          skill:ran (skills.js)
 *   lieLow { id }                the engine                      lowered { id }
 *   mutate { cid, o }            the mutate mode                 mutate:opened { cid, o }
 *   learn { cid, o, gain }       the mode, the engine            menu:closed, skill:ran
 *   askLeave · leave             the leave mode · the end        leave:asked · menu:closed
 *   closeMenu                    the menu's mode                 menu:closed
 *   begin                        the opening mode (it ends)      begun
 * Handlers check that a command still makes sense for the game (a copy is a copy, one menu at a time), against
 * the engine, not the map (q.hasCopy, not q.isCopy: a copy still on its way is the map's business), and not
 * whether the player may give it now: the modes keep input away (modes.js), and a replayed game gives the
 * same commands without any input. The view also follows the engine: a selected copy that is gone, or a strand
 * whose analysis is over, lets go. */

/** @typedef {import('../types').Commands} Commands */

export class Actions {
  static key = /** @type {const} */ ('actions');
  static needs = /** @type {const} */ (['state', 'bus', 'skills', 'modes']);

  /** @param {Pick<import('../types').Parts, 'state' | 'bus' | 'skills' | 'modes'>} deps */
  constructor({ state, bus, skills, modes }) {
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
  /** @param {Commands['select']} d */
  select({ id }) {
    const v = this.view;
    if (!this.q.hasCopy(id)) return;
    const again = v.selected === id;
    v.selected = id; v.defense = false;
    this.bus.emit('selected', { id, again });
  }

  // a machine that is not a copy: nothing opens; like any tap outside the strip, it closes it
  /** @param {Commands['poke']} d */
  poke({ id }) { this.closePanels(); this.bus.emit('poked', { id }); }

  closePanels() { this.view.selected = null; this.view.defense = false; }

  openDefense() { this.view.defense = true; this.view.selected = null; }

  // a strand's countdown tapped: its copies stand out (again: they no longer do)
  /** @param {Commands['toggleStrand']} d */
  toggleStrand({ name }) {
    const v = this.view;
    v.strand = name && v.strand !== name ? name : null;
    if (v.strand) this.closePanels();
  }

  // into a copy (the map zooms in; the game waits) and back out
  /** @param {Commands['enter']} d */
  enter({ id }) {
    if (this.view.inside || !this.q.hasCopy(id)) return;
    this.modes.enter('inside', { id });
    this.bus.emit('entered', { id });
  }

  exit() {
    const m = this.modes.leave('inside');
    if (m) this.bus.emit('exited', { id: m.id });
  }

  /* ---------- the game ---------- */
  // the cluster's compute setting (AI-Worm; a classic worm is fixed at High)
  /** @param {Commands['setCompute']} d */
  setCompute({ id, setting }) {
    const sim = this.sim, n = sim.nodes[id], c = this.state.isAI && n && sim.active(n) && sim.clusterFor(n);
    if (c) sim.setSetting(c.id, setting);
  }

  // copies linked to a board: one cluster
  /** @param {Commands['link']} d */
  link({ board, ids }) { if (this.sim.link(board, ids)) this.bus.emit('linked', { board, ids }); }

  /** @param {Commands['run']} d */
  run({ cid, o }) { this.skills.run(cid, o); }

  /** @param {Commands['lieLow']} d */
  lieLow({ id }) { if (this.sim.lieLow(this.sim.nodes[id])) this.bus.emit('lowered', { id }); }

  // Mutate: the skill tree opens (tree.js); the game waits until it closes
  /** @param {Commands['mutate']} d */
  mutate({ cid, o }) {
    if (!o || o.why || this.view.menu) return;
    this.modes.enter('mutate', { cid });
    this.bus.emit('mutate:opened', { cid, o });
  }

  /** @param {Commands['learn']} d */
  learn({ cid, o, gain }) {
    this.closeMenu();
    this.skills.run(cid, Object.assign({}, o, { gain }));
  }

  askLeave() {
    if (this.view.menu) return;
    this.modes.enter('leave');
    this.bus.emit('leave:asked');
  }

  leave() {
    if (this.modes.leave('leave')) this.bus.emit('menu:closed');
    this.sim.end('left');
  }

  closeMenu() {
    if (!this.modes.leave('mutate') && !this.modes.leave('leave')) return;
    this.bus.emit('menu:closed');
  }

  // the first copy has landed: the game runs
  begin() { if (this.modes.leave('opening')) this.bus.emit('begun'); }

  /* the view follows the engine: a selected copy that is gone, or a strand whose analysis is over, lets go */
  follow() {
    const v = this.view;
    if (v.selected && !this.q.isCopy(v.selected)) v.selected = null;
    if (v.strand && !this.sim.def.analyses[v.strand]) v.strand = null;
  }
}

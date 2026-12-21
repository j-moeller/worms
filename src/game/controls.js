/* Controls: what each gesture means in the game. They listen to the gesture's events, note what a gesture means
 * on it (gs.intent), post commands for the actions, and say what the player is pointing at (events) for those
 * who give feedback. To try another control, change a binding (config.hold):
 *   'zoom'                   hold a copy: it glows and shakes, then the map zooms into it (the inside view)
 *   'fan'                    hold a copy (AI-Worm): the skill classes fan out around it; point at a skill
 * Taps and swipes:
 *   tap a copy               it is selected (its strip shows); any other machine only bounces
 *   swipe a copy → machine   AI-Worm: a machine its cluster can attack → an attack order
 *   swipe a copy → copy      AI-Worm: from then on every copy passed is picked; letting go links them to the
 *                            first copy, which becomes their message board (one cluster)
 * Escape: a gesture in progress is dropped; otherwise the modes say what it does (modes.js): it closes the
 * Mutate tree, goes out of a machine, or closes the strip or the panel.
 * Commands: select · poke · enter · exit · order · link · run · lieLow · mutate · closeMenu · closePanels
 * Events:   swipe:target · swipe:picked · fan:open · fan:close (the fan answers with fan:aim) */

/** @typedef {import('../types').Events['gesture:tap']} GestureEvent */
/** @typedef {import('./state.js').GestureState} GestureState */

export class Controls {
  static key = /** @type {const} */ ('controls');
  static needs = /** @type {const} */ (['state', 'bus', 'config', 'gesture', 'skills']);

  /** @param {Pick<import('../types').Parts, 'state' | 'bus' | 'config' | 'gesture' | 'skills'>} deps */
  constructor({ state, bus, config, gesture, skills }) {
    this.state = state;
    this.bus = bus;
    this.config = config;
    this.gesture = gesture;
    this.skills = skills;
    this.q = state.q;
    this.sim = state.sim;
    bus.on('gesture:tap', (e) => this.tap(e));
    bus.on('gesture:hold', (e) => this.hold(e));
    bus.on('gesture:heldEnd', ({ gs }) => this.release(gs, true));
    bus.on('gesture:heldCancel', ({ gs }) => this.release(gs, false));
    bus.on('gesture:swipeStart', (e) => this.swipeStart(e));
    bus.on('gesture:swipeEnter', (e) => this.swipeEnter(e));
    bus.on('gesture:swipeLeave', (e) => this.swipeLeave(e));
    bus.on('gesture:swipeEnd', (e) => this.swipeEnd(e));
    // the fan says what the finger points at
    bus.on('fan:aim', ({ cls, item }) => {
      const it = state.input && state.input.intent;
      if (it && it.kind === 'skill') { it.cls = cls; it.item = /** @type {string | null} */ (item); }
    });
  }

  /** @param {GestureEvent} e */
  tap({ id }) { this.bus.post(this.q.isCopy(id) ? 'select' : 'poke', { id }); }

  /** @param {GestureEvent} e */
  hold({ gs }) {
    if (this.config.hold !== 'fan') { this.bus.post('enter', { id: gs.id }); return; }
    gs.intent = { kind: 'skill', cls: null, item: null };
    this.bus.emit('fan:open', { id: gs.id });
  }

  // a swipe starts as an attack; over another copy it turns into picking copies to link
  /** @param {GestureEvent} e */
  swipeStart({ gs }) { gs.intent = { kind: 'attack', target: null }; }

  /** @param {GestureEvent} e */
  swipeEnter({ gs, id }) {
    const q = this.q, bus = this.bus;
    const a = this.sim.nodes[gs.id], n = this.sim.nodes[id], it = gs.intent;
    if (it.kind === 'link') { // picking copies: other machines no longer count
      if (q.isCopy(id) && !it.picked.includes(id) && q.joinable(a, n)) { it.picked.push(id); bus.emit('swipe:picked', { id }); }
      return;
    }
    if (q.isCopy(id)) {
      it.target = null;
      if (q.joinable(a, n)) { gs.intent = { kind: 'link', picked: [id] }; bus.emit('swipe:picked', { id }); }
      return;
    }
    const t = q.attackable(a, n) ? id : null;
    if (t !== it.target) { it.target = t; if (t) bus.emit('swipe:target', { id: t }); }
  }

  /** @param {GestureEvent} e */
  swipeLeave({ gs, id }) { if (gs.intent.kind === 'attack' && gs.intent.target === id) gs.intent.target = null; }

  /** @param {GestureEvent} e */
  swipeEnd({ gs }) {
    const it = gs.intent;
    if (it.kind === 'link') this.bus.post('link', { board: gs.id, ids: it.picked });
    else if (it.target) this.bus.post('order', { src: gs.id, target: it.target });
  }

  /**
   * the finger lifts from the fan: the skill pointed at runs, if it still can; the fan closes either way
   * @param {GestureState} gs @param {boolean} commit
   */
  release(gs, commit) {
    const it = gs.intent, bus = this.bus, sim = this.sim;
    if (!it || it.kind !== 'skill') return;
    bus.emit('fan:close', { id: gs.id });
    if (!commit || !it.item) return;
    if (it.item === 'lieLow') { bus.post('lieLow', { id: gs.id }); return; }
    const now = this.skills.item(gs.id, it.item); // the cluster may have moved on meanwhile
    if (!now || now.why || !now.o) return;
    const c = sim.clusterFor(sim.nodes[gs.id]);
    bus.post(it.item === 'mutate' ? 'mutate' : 'run', { cid: c.id, o: now.o });
  }

  /** Escape: a gesture in progress is dropped; otherwise the modes say which command it posts */
  escape() {
    const cmd = this.state.escape();
    if (!cmd) return; // a dialog takes its own keys
    if (this.state.input) this.gesture.cancel();
    else this.bus.post(cmd);
  }
}

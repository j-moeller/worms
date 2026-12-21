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
 * Escape: a gesture in progress is dropped; otherwise the modes say what it does (modes.ts): it closes the
 * Mutate tree, goes out of a machine, or closes the strip or the panel.
 * Commands: select · poke · enter · exit · order · link · run · lieLow · mutate · closeMenu · closePanels
 * Events:   swipe:target · swipe:picked · fan:open · fan:close (the fan answers with fan:aim) */
import type { Sim } from '../sim.js';
import type { Bus } from './core/bus.ts';
import type { GameState, Queries } from './state.ts';
import type { Gesture } from './gesture.ts';
import type { Skills } from './skills.ts';
import type { Events, GameConfig, GestureEvent, GestureState, Intent, Parts } from '../types.ts';

/** what a swipe means: it starts as an attack (swipeStart) and may turn into picking copies to link */
type SwipeIntent = Extract<Intent, { kind: 'attack' | 'link' }>;

export class Controls {
  static readonly key = 'controls';
  static readonly needs = ['state', 'bus', 'config', 'gesture', 'skills'] as const;

  readonly state: GameState;
  readonly bus: Bus;
  readonly config: GameConfig;
  readonly gesture: Gesture;
  readonly skills: Skills;
  readonly q: Queries;
  readonly sim: Sim;

  constructor({ state, bus, config, gesture, skills }: Pick<Parts, 'state' | 'bus' | 'config' | 'gesture' | 'skills'>) {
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
      if (it && it.kind === 'skill') { it.cls = cls; it.item = item; }
    });
  }

  tap({ id }: Events['gesture:tap']): void { this.bus.post(this.q.isCopy(id) ? 'select' : 'poke', { id }); }

  hold({ gs }: GestureEvent): void {
    if (this.config.hold !== 'fan') { this.bus.post('enter', { id: gs.id }); return; }
    gs.intent = { kind: 'skill', cls: null, item: null };
    this.bus.emit('fan:open', { id: gs.id });
  }

  // a swipe starts as an attack; over another copy it turns into picking copies to link
  swipeStart({ gs }: GestureEvent): void { gs.intent = { kind: 'attack', target: null }; }

  swipeEnter({ gs, id }: GestureEvent): void {
    const q = this.q, bus = this.bus;
    const a = this.sim.nodes[gs.id], n = this.sim.nodes[id], it = gs.intent as SwipeIntent;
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

  swipeLeave({ gs, id }: GestureEvent): void { const it = gs.intent as SwipeIntent; if (it.kind === 'attack' && it.target === id) it.target = null; }

  swipeEnd({ gs }: GestureEvent): void {
    const it = gs.intent as SwipeIntent;
    if (it.kind === 'link') this.bus.post('link', { board: gs.id, ids: it.picked });
    else if (it.target) this.bus.post('order', { src: gs.id, target: it.target });
  }

  /** the finger lifts from the fan: the skill pointed at runs, if it still can; the fan closes either way */
  release(gs: GestureState, commit: boolean): void {
    const it = gs.intent, bus = this.bus, sim = this.sim;
    if (!it || it.kind !== 'skill') return;
    bus.emit('fan:close', { id: gs.id });
    if (!commit || !it.item) return;
    if (it.item === 'lieLow') { bus.post('lieLow', { id: gs.id }); return; }
    const now = this.skills.item(gs.id, it.item); // the cluster may have moved on meanwhile
    if (!now || now.why || !now.o) return;
    const c = sim.clusterFor(sim.nodes[gs.id])!;
    bus.post(it.item === 'mutate' ? 'mutate' : 'run', { cid: c.id, o: now.o });
  }

  /** Escape: a gesture in progress is dropped; otherwise the modes say which command it posts */
  escape(): void {
    const cmd = this.state.escape();
    if (!cmd) return; // a dialog takes its own keys
    if (this.state.input) this.gesture.cancel();
    else this.bus.post(cmd);
  }
}

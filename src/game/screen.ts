/* The game screen: puts up a level's markup, wires the DOM to its parts and starts the frame. Every button only
 * posts a command; keys go to the controls; the map's pointer events go through input to the gesture machine.
 * Nothing here knows how the parts work. The parts themselves are built by Games (games.ts). */
import { STAGE_NAMES, TUN as T } from '../data.ts';
import { $, on } from '../kit.ts';
import { h } from '../dom.ts';
import { icon } from '../icons.ts';
import type { Sim } from '../sim.js';
import type { Ui } from '../ui/ui.ts';
import type { Built, Commands, Timer } from '../types.ts';
import type { PayloadArgs } from './core/bus.ts';

/** What the game screen tells the launcher. end: the screen goes (the level's parts go with it); over: the level
 * is over (the debrief is due). */
export interface ScreenHooks { ui: Ui; end: () => void; over: (sim: Sim, save: boolean) => void }

export class GameScreen {
  /** how long a resize settles before the map is laid out again (ms) */
  static readonly RESIZE_MS = 150;

  /** the level's parts */
  readonly parts: Built;
  readonly ui: Ui;
  readonly end: () => void;
  readonly over: (sim: Sim, save: boolean) => void;
  /** cleanups of the listeners on window and document */
  readonly off: Array<() => void>;
  /** the resize that is settling */
  resizeAt: Timer | undefined;

  constructor(parts: Built, { ui, end, over }: ScreenHooks) {
    this.parts = parts;
    this.ui = ui;
    this.end = end;
    this.over = over;
    this.off = [];
    this.resizeAt = undefined;
  }

  /** the screen, through the Ui (which runs the cleanup when the screen goes) */
  show(): void {
    this.ui.show(this.markup(this.parts.state.isAI), () => this.wire());
  }

  markup(isAI: boolean): HTMLElement {
    return h('div', { class: `game ${isAI ? 'ai' : 'worm'}`, id: 'game' },
      h('header', { class: 'hud' },
        h('div', { class: 'compute', title: 'Compute connected right now (CU per day)' },
          h('span', { class: 'ico poison' }, icon('bolt')), h('b', { id: 'rate' }, '0'),
          h('div', { class: 'goal', id: 'goal' }, h('div', { class: 'track' }, h('i', { id: 'goal-fill' })), h('span', { id: 'goal-txt' }))),
        h('div', { class: 'legend' }, h('span', { class: 'cve-legend', id: 'cves', 'aria-label': 'Holes the worm knows: machines still open' })),
        h('div', { class: 'ctrl' },
          h('span', { class: 'worms', id: 'worms', title: 'Copies running now' }, icon('worm'), h('b', { id: 'wcount' }, '1')),
          h('span', { class: 'day', id: 'day' }, 'Day 1'),
          h('button', { class: 'icon-btn', id: 'leave', 'aria-label': 'Leave level' }, icon('exit')))),
      h('main', { class: 'stage' },
        h('div', { class: 'graph-wrap', id: 'graph-wrap' }),
        h('div', { class: 'strands', id: 'strands' }),
        h('aside', { class: 'panel', id: 'panel', 'aria-live': 'polite', hidden: true })),
      h('footer', { class: 'detect', id: 'detect', role: 'button', tabindex: 0, 'aria-label': 'Defenders: details' },
        h('span', { class: 'lbl' }, 'Defenders'),
        h('span', { class: 'state-chip s0', id: 'det-state' }, STAGE_NAMES[0]),
        h('div', { class: 'abar' }, h('i', { id: 'det-fill' }), T.alertAt.slice(1).map((v) => h('b', { style: `left:${v}%` })))),
      h('div', { class: 'strip', id: 'strip', 'aria-live': 'polite', hidden: true }));
  }

  listen<E extends keyof (WindowEventMap & DocumentEventMap)>(el: Window | Document, ev: E, fn: (e: (WindowEventMap & DocumentEventMap)[E]) => void): void {
    el.addEventListener(ev, fn as EventListener);
    this.off.push(() => el.removeEventListener(ev, fn as EventListener));
  }

  /** the DOM, wired to the parts; returns the cleanup that show() runs when the screen goes */
  wire(): () => void {
    const { state, bus, map, input, gesture, controls, loop, opening, replay } = this.parts;
    /** a click that posts a command */
    const post = <K extends keyof Commands>(name: K, ...data: PayloadArgs<Commands[K]>) => () => bus.post(name, ...data);
    const gm = $('#game');

    map.mount();
    this.off.push(input.attach($('#graph-wrap'), (e) => gesture.feed(e)));
    $('#leave').onclick = post('askLeave');
    const det = $('#detect');
    det.onclick = post('openDefense');
    det.onkeydown = (e) => { if (state.clickable(det) && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); bus.post('openDefense'); } };
    const panel = $('#panel'), strip = $('#strip');
    on(panel, '[data-pclose]', 'click', post('closePanels'));
    on(strip, '[data-set]', 'click', (b) => bus.post('setCompute', { id: b.dataset.for!, setting: b.dataset.set! }));
    // never swap the strip's buttons under a finger
    for (const el of [panel, strip]) el.addEventListener('pointerdown', () => bus.emit('panel:touch', { down: true }));
    this.listen(window, 'pointerup', () => setTimeout(() => bus.emit('panel:touch', { down: false }), 0));
    on(gm, '[data-exit]', 'click', post('exit'));
    // a mode may let only some clicks by (the opening: INFECT and leaving)
    gm.addEventListener('click', (e) => { if (!state.clickable(e.target as Element)) e.stopImmediatePropagation(); }, true);
    // strands, and a tap outside the strip or the panel
    gm.addEventListener('click', (e) => {
      const t = e.target as Element;
      const st = t.closest<HTMLElement>('[data-strand]');
      if (st) { bus.post('toggleStrand', { name: st.dataset.strand! }); return; }
      if (state.view.strand && !t.closest('#panel')) bus.post('toggleStrand', { name: null });
      if (t.closest('#panel, #strip, [data-node], [data-bubble], #detect, #inside, button')) return;
      bus.post('closePanels');
    });
    gm.addEventListener('keydown', (e) => {
      const t = e.target as Element;
      const st = t.closest && t.closest<HTMLElement>('[data-strand]');
      if (st && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); st.click(); }
    });
    this.listen(document, 'keydown', (e) => { if (e.key === 'Escape' && !this.ui.drawerOpen) controls.escape(); });
    this.listen(document, 'visibilitychange', () => loop.resync());
    this.listen(window, 'resize', () => { clearTimeout(this.resizeAt); this.resizeAt = setTimeout(() => map.mount(), GameScreen.RESIZE_MS); });
    // the end: the map stays a moment, then the debrief (a replay changes no progress)
    bus.on('level:over', ({ sim }) => this.over(sim, !replay.active));
    // a recording that never began the game: the player begins it
    bus.on('replay:done', () => { if (state.view.opening) void opening.start(); });

    loop.start();
    if (!replay.active) void opening.start(); // a replay begins the game itself (the recorded begin)
    return () => {
      clearTimeout(this.resizeAt);
      for (const f of this.off) f();
      this.off.length = 0;
      this.end();
    };
  }
}

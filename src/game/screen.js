/* The game screen: puts up a level's markup, wires the DOM to its parts and starts the frame. Every button only
 * posts a command; keys go to the controls; the map's pointer events go through input to the gesture machine.
 * Nothing here knows how the parts work. The parts themselves are built by Games (games.js). */
import { STAGE_NAMES, TUN as T } from '../data.js';
import { $, esc, on, I } from '../kit.js';

/** @typedef {import('../types').Built} Built */

export class GameScreen {
  /** how long a resize settles before the map is laid out again (ms) */
  static RESIZE_MS = 150;

  /**
   * @param {Built} parts  the level's parts
   * @param {{ ui: import('../ui/ui.js').Ui, end: () => void, over: (sim: import('../sim.js').Sim, save: boolean) => void }} hooks
   *   end: the screen goes (the level's parts go with it); over: the level is over (the debrief is due)
   */
  constructor(parts, { ui, end, over }) {
    this.parts = parts;
    this.ui = ui;
    this.end = end;
    this.over = over;
    /** cleanups of the listeners on window and document @type {Array<() => void>} */
    this.off = [];
    /** the resize that is settling @type {import('../types').Timer | undefined} */
    this.resizeAt = undefined;
  }

  /** the screen, through the Ui (which runs the cleanup when the screen goes) */
  show() {
    this.ui.show(this.markup(this.parts.state.isAI), () => this.wire());
  }

  /** @param {boolean} isAI */
  markup(isAI) {
    return `
      <div class="game ${isAI ? 'ai' : 'worm'}" id="game">
        <header class="hud">
          <div class="compute" title="Compute connected right now (CU per day)">
            <span class="ico poison">${I.bolt}</span><b id="rate">0</b>
            <div class="goal" id="goal"><div class="track"><i id="goal-fill"></i></div><span id="goal-txt"></span></div>
          </div>
          <div class="legend"><span class="cve-legend" id="cves" aria-label="Holes the worm knows: machines still open"></span></div>
          <div class="ctrl">
            <span class="worms" id="worms" title="Copies running now">${I.worm}<b id="wcount">1</b></span>
            <span class="day" id="day">Day 1</span>
            <button class="icon-btn" id="leave" aria-label="Leave level">${I.exit}</button>
          </div>
        </header>
        <main class="stage">
          <div class="graph-wrap" id="graph-wrap"></div>
          <div class="strands" id="strands"></div>
          <aside class="panel" id="panel" aria-live="polite" hidden></aside>
        </main>
        <footer class="detect" id="detect" role="button" tabindex="0" aria-label="Defenders: details">
          <span class="lbl">Defenders</span>
          <span class="state-chip s0" id="det-state">${esc(STAGE_NAMES[0])}</span>
          <div class="abar"><i id="det-fill"></i>${T.alertAt.slice(1).map((v) => `<b style="left:${v}%"></b>`).join('')}</div>
        </footer>
        <div class="strip" id="strip" aria-live="polite" hidden></div>
      </div>`;
  }

  /**
   * @template {keyof (WindowEventMap & DocumentEventMap)} E
   * @param {Window | Document} el @param {E} ev @param {(e: (WindowEventMap & DocumentEventMap)[E]) => void} fn
   */
  listen(el, ev, fn) {
    el.addEventListener(ev, /** @type {EventListener} */ (fn));
    this.off.push(() => el.removeEventListener(ev, /** @type {EventListener} */ (fn)));
  }

  /** the DOM, wired to the parts; returns the cleanup that show() runs when the screen goes */
  wire() {
    const { state, bus, map, input, gesture, controls, loop, opening, replay } = this.parts;
    /** a click that posts a command @param {keyof import('../types').Commands} name @param {any} [data] */
    const post = (name, data) => () => bus.post(name, data);
    const gm = $('#game');

    map.mount();
    this.off.push(input.attach($('#graph-wrap'), (e) => gesture.feed(e)));
    $('#leave').onclick = post('askLeave');
    const det = $('#detect');
    det.onclick = post('openDefense');
    det.onkeydown = (e) => { if (state.clickable(det) && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); bus.post('openDefense'); } };
    const panel = $('#panel'), strip = $('#strip');
    on(panel, '[data-pclose]', 'click', post('closePanels'));
    on(strip, '[data-set]', 'click', (b) => bus.post('setCompute', { id: b.dataset.for, setting: b.dataset.set }));
    // never swap the strip's buttons under a finger
    for (const el of [panel, strip]) el.addEventListener('pointerdown', () => bus.emit('panel:touch', { down: true }));
    this.listen(window, 'pointerup', () => setTimeout(() => bus.emit('panel:touch', { down: false }), 0));
    on(gm, '[data-exit]', 'click', post('exit'));
    // a mode may let only some clicks by (the opening: INFECT and leaving)
    gm.addEventListener('click', (e) => { if (!state.clickable(/** @type {Element} */ (e.target))) e.stopImmediatePropagation(); }, true);
    // strands, and a tap outside the strip or the panel
    gm.addEventListener('click', (e) => {
      const t = /** @type {Element} */ (e.target);
      const st = /** @type {HTMLElement | null} */ (t.closest('[data-strand]'));
      if (st) { bus.post('toggleStrand', { name: st.dataset.strand }); return; }
      if (state.view.strand && !t.closest('#panel')) bus.post('toggleStrand', { name: null });
      if (t.closest('#panel, #strip, [data-node], [data-bubble], #detect, #inside, button')) return;
      bus.post('closePanels');
    });
    gm.addEventListener('keydown', (e) => {
      const t = /** @type {Element} */ (e.target);
      const st = /** @type {HTMLElement | null} */ (t.closest && t.closest('[data-strand]'));
      if (st && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); st.click(); }
    });
    this.listen(document, 'keydown', (e) => { if (e.key === 'Escape' && !this.ui.drawerOpen) controls.escape(); });
    this.listen(document, 'visibilitychange', () => loop.resync());
    this.listen(window, 'resize', () => { clearTimeout(this.resizeAt); this.resizeAt = setTimeout(() => map.mount(), GameScreen.RESIZE_MS); });
    // the end: the map stays a moment, then the debrief (a replay changes no progress)
    bus.on('level:over', ({ sim }) => this.over(sim, !replay.active));
    // a recording that never began the game: the player begins it
    bus.on('replay:done', () => { if (state.view.opening) opening.start(); });

    loop.start();
    if (!replay.active) opening.start(); // a replay begins the game itself (the recorded begin)
    return () => {
      clearTimeout(this.resizeAt);
      for (const f of this.off) f();
      this.off.length = 0;
      this.end();
    };
  }
}
